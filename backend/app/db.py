from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from passlib.context import CryptContext
from supabase import Client, create_client

from .config import get_settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def get_supabase() -> Client:
    settings = get_settings()
    return create_client(settings.supabase_url, settings.supabase_service_role_key)


def _one(result: Any) -> dict[str, Any] | None:
    data = getattr(result, "data", None)
    if not data:
        return None
    return data[0] if isinstance(data, list) else data


def estimate_tokens(text: str) -> int:
    return max(1, len(text.split()) * 4 // 3) if text.strip() else 0


def user_to_api(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "email": row["email"],
        "name": row.get("name") or row["email"].split("@")[0],
        "role": row.get("role") or "user",
    }


def session_to_api(row: dict[str, Any], message_count: int = 0) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row.get("title") or "New Chat",
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "messageCount": message_count,
    }


def message_to_api(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "sessionId": row["session_id"],
        "role": row["role"],
        "content": row["content"],
        "createdAt": row["created_at"],
        "tokens": row.get("total_tokens") or row.get("input_tokens") or row.get("output_tokens") or 0,
    }


def _frontend_status(row: dict[str, Any]) -> str:
    if row.get("is_loaded"):
        return "ready"
    status = row.get("status") or "uploaded"
    return {
        "uploaded": "pending",
        "processed": "ready",
        "loaded": "ready",
    }.get(status, status)


def file_to_api(row: dict[str, Any], usage_count: int = 0, is_selected: bool | None = None) -> dict[str, Any]:
    payload = {
        "id": row["id"],
        "name": row.get("original_filename") or row.get("stored_filename") or "Untitled",
        "type": row.get("file_type") or "txt",
        "status": _frontend_status(row),
        "tokenCount": row.get("token_count") or 0,
        "usageCount": usage_count,
        "isGloballyLoaded": bool(row.get("is_loaded")),
        "lastUpdated": row.get("updated_at") or row.get("created_at"),
        "size": row.get("size_bytes") or 0,
    }
    if is_selected is not None:
        payload["isSelected"] = is_selected
    return payload


def authenticate_user(email: str, password: str) -> dict[str, Any]:
    supabase = get_supabase()
    row = _one(supabase.table("users").select("*").eq("email", email.lower()).eq("is_active", True).execute())
    if not row or not pwd_context.verify(password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return row


def create_user(email: str, password: str, name: str | None) -> dict[str, Any]:
    supabase = get_supabase()
    existing = _one(supabase.table("users").select("id").eq("email", email.lower()).execute())
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered")
    result = supabase.table("users").insert({
        "email": email.lower(),
        "name": name or email.split("@")[0],
        "password_hash": pwd_context.hash(password),
    }).execute()
    return _one(result) or {}


def get_user(user_id: str) -> dict[str, Any]:
    row = _one(get_supabase().table("users").select("*").eq("id", user_id).eq("is_active", True).execute())
    if not row:
        raise HTTPException(status_code=404, detail="User not found")
    return row


def touch_session(session_id: str, input_tokens: int = 0, output_tokens: int = 0) -> None:
    now = datetime.now(timezone.utc).isoformat()
    get_supabase().table("chat_sessions").update({
        "updated_at": now,
        "last_active_at": now,
        "total_input_tokens": input_tokens,
        "total_output_tokens": output_tokens,
    }).eq("id", session_id).execute()

