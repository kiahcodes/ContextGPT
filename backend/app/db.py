from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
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


def file_to_api(
    row: dict[str, Any],
    usage_count: int = 0,
    is_selected: bool | None = None,
    vllm_available: bool = True,
) -> dict[str, Any]:
    is_loaded = bool(row.get("is_loaded")) and vllm_available
    payload = {
        "id": row["id"],
        "name": row.get("original_filename") or row.get("stored_filename") or "Untitled",
        "type": row.get("file_type") or "txt",
        "status": _frontend_status(row),
        "tokenCount": row.get("token_count") or 0,
        "usageCount": usage_count,
        "isGloballyLoaded": is_loaded,
        "lastUpdated": row.get("updated_at") or row.get("created_at"),
        "size": row.get("size_bytes") or 0,
    }
    if is_selected is not None:
        payload["isSelected"] = is_selected and is_loaded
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


def create_password_reset_token(email: str) -> str | None:
    supabase = get_supabase()
    row = _one(supabase.table("users").select("id").eq("email", email.lower()).eq("is_active", True).execute())
    if not row:
        return None

    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    expires = datetime.now(timezone.utc) + timedelta(minutes=get_settings().password_reset_token_minutes)
    supabase.table("password_reset_tokens").insert({
        "user_id": row["id"],
        "token_hash": token_hash,
        "expires_at": expires.isoformat(),
    }).execute()
    return token


def get_user(user_id: str) -> dict[str, Any]:
    row = _one(get_supabase().table("users").select("*").eq("id", user_id).eq("is_active", True).execute())
    if not row:
        raise HTTPException(status_code=404, detail="User not found")
    return row


def reset_user_password(token: str, password: str) -> None:
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    supabase = get_supabase()
    row = _one(
        supabase.table("password_reset_tokens")
        .select("*")
        .eq("token_hash", token_hash)
        .execute()
    )
    if not row or row.get("used_at"):
        raise HTTPException(status_code=400, detail="Invalid or expired reset link")

    expires_at = row.get("expires_at")
    if not expires_at:
        raise HTTPException(status_code=400, detail="Invalid or expired reset link")
    expires = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
    if expires <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Invalid or expired reset link")

    supabase.table("users").update({
        "password_hash": pwd_context.hash(password),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }).eq("id", row["user_id"]).eq("is_active", True).execute()
    supabase.table("password_reset_tokens").update({
        "used_at": datetime.now(timezone.utc).isoformat(),
    }).eq("id", row["id"]).execute()


def update_user_profile(user_id: str, email: str, name: str) -> dict[str, Any]:
    supabase = get_supabase()
    normalized_email = email.lower()
    existing = _one(supabase.table("users").select("id").eq("email", normalized_email).neq("id", user_id).execute())
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered")

    result = supabase.table("users").update({
        "email": normalized_email,
        "name": name.strip() or normalized_email.split("@")[0],
    }).eq("id", user_id).eq("is_active", True).execute()
    row = _one(result)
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
