from __future__ import annotations

import hashlib
import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .config import get_settings
from .db import (
    authenticate_user,
    create_password_reset_token,
    create_user,
    estimate_tokens,
    file_to_api,
    get_supabase,
    get_user,
    message_to_api,
    reset_user_password,
    session_to_api,
    update_user_profile,
    user_to_api,
)
from .file_extract import detect_file_type, extract_text
from .schemas import (
    AuthRequest,
    AuthResponse,
    ChatRequest,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    ResetPasswordRequest,
    SessionCreate,
    UserProfileUpdate,
)
from .security import create_access_token, get_current_user_id
from .storage_files import download_to_temp_file, ensure_storage_bucket, list_storage_objects, remove_from_storage, upload_to_storage
from .vllm_client import check_vllm_health, now_ms, stream_vllm_chat
from .vllm_metrics import fetch_vllm_metrics

app = FastAPI(title="ContextGPT Backend", version="1.0.0")
logger = logging.getLogger(__name__)
_last_vllm_metrics: dict[str, Any] | None = None


@app.on_event("startup")
async def startup() -> None:
    ensure_storage_bucket()


settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {"ok": True, "vllm": await check_vllm_health()}


@app.post("/api/auth/signup", response_model=AuthResponse)
async def signup(payload: AuthRequest) -> dict[str, Any]:
    user = create_user(payload.email, payload.password, payload.name)
    return {"user": user_to_api(user), "access_token": create_access_token(user["id"])}


@app.post("/api/auth/login", response_model=AuthResponse)
async def login(payload: AuthRequest) -> dict[str, Any]:
    user = authenticate_user(payload.email, payload.password)
    return {"user": user_to_api(user), "access_token": create_access_token(user["id"])}


@app.post("/api/auth/forgot-password", response_model=ForgotPasswordResponse)
async def forgot_password(payload: ForgotPasswordRequest) -> dict[str, Any]:
    token = create_password_reset_token(payload.email)
    response: dict[str, Any] = {
        "message": "If an account exists for that email, a password reset link has been generated.",
    }
    if token:
        reset_url = f"{settings.frontend_origin.rstrip('/')}/reset-password?token={token}"
        response.update({"resetToken": token, "resetUrl": reset_url})
    return response


@app.post("/api/auth/reset-password")
async def reset_password(payload: ResetPasswordRequest) -> dict[str, bool]:
    if len(payload.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    reset_user_password(payload.token, payload.password)
    return {"ok": True}


@app.get("/api/auth/me")
async def me(user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    return user_to_api(get_user(user_id))


@app.put("/api/auth/me")
async def update_me(payload: UserProfileUpdate, user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    return user_to_api(update_user_profile(user_id, payload.email, payload.name))


@app.post("/api/auth/logout")
async def logout() -> dict[str, bool]:
    return {"ok": True}


@app.get("/api/sessions")
async def list_sessions(user_id: str = Depends(get_current_user_id)) -> list[dict[str, Any]]:
    supabase = get_supabase()
    sessions = supabase.table("chat_sessions").select("*").eq("user_id", user_id).neq("status", "deleted").order("updated_at", desc=True).execute().data or []
    counts = supabase.table("chat_messages").select("session_id").execute().data or []
    by_session: dict[str, int] = {}
    for row in counts:
        by_session[row["session_id"]] = by_session.get(row["session_id"], 0) + 1
    return [session_to_api(row, by_session.get(row["id"], 0)) for row in sessions]


@app.post("/api/sessions")
async def create_session(payload: SessionCreate, user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    supabase = get_supabase()
    row = (supabase.table("chat_sessions").insert({"user_id": user_id, "title": payload.title or "New Chat"}).execute().data or [None])[0]
    return session_to_api(row, 0)


@app.get("/api/sessions/{session_id}")
async def get_session(session_id: str, user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    row = _owned_session(session_id, user_id)
    count = len(get_supabase().table("chat_messages").select("id").eq("session_id", session_id).execute().data or [])
    return session_to_api(row, count)


@app.delete("/api/sessions/{session_id}")
async def delete_session(session_id: str, user_id: str = Depends(get_current_user_id)) -> dict[str, bool]:
    _owned_session(session_id, user_id)
    get_supabase().table("chat_sessions").update({"status": "deleted", "updated_at": _now()}).eq("id", session_id).execute()
    return {"ok": True}


@app.get("/api/sessions/{session_id}/messages")
async def get_messages(session_id: str, user_id: str = Depends(get_current_user_id)) -> list[dict[str, Any]]:
    _owned_session(session_id, user_id)
    rows = get_supabase().table("chat_messages").select("*").eq("session_id", session_id).neq("role", "system").order("created_at").execute().data or []
    return [message_to_api(row) for row in rows]


@app.post("/api/chat")
async def chat(payload: ChatRequest, user_id: str = Depends(get_current_user_id)) -> StreamingResponse:
    _owned_session(payload.sessionId, user_id)
    if not payload.content.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    supabase = get_supabase()
    if payload.selectedFileIds is not None:
        _sync_request_context_files(payload.sessionId, payload.selectedFileIds)
    vllm_messages = _build_vllm_messages(payload.sessionId, payload.content)
    user_tokens = estimate_tokens(payload.content)
    user_message = supabase.table("chat_messages").insert({
        "session_id": payload.sessionId,
        "role": "user",
        "content": payload.content,
        "input_tokens": user_tokens,
        "total_tokens": user_tokens,
    }).execute().data[0]

    async def event_stream():
        start = time.perf_counter()
        assistant_text = ""
        try:
            async for chunk in stream_vllm_chat(vllm_messages):
                assistant_text += chunk
                yield f"data: {json.dumps({'content': chunk})}\n\n"
            output_tokens = estimate_tokens(assistant_text)
            saved = supabase.table("chat_messages").insert({
                "session_id": payload.sessionId,
                "role": "assistant",
                "content": assistant_text,
                "output_tokens": output_tokens,
                "total_tokens": output_tokens,
                "latency_ms": now_ms(start),
                "model_name": get_settings().vllm_model,
            }).execute().data[0]
            _touch_session_title(payload.sessionId, payload.content)
            yield f"data: {json.dumps({'done': True, 'message': message_to_api(saved), 'userMessage': message_to_api(user_message)})}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.get("/api/files")
async def list_files(_: str = Depends(get_current_user_id)) -> list[dict[str, Any]]:
    _sync_storage_objects_to_company_files()
    supabase = get_supabase()
    files = supabase.table("company_files").select("*").order("updated_at", desc=True).execute().data or []
    usage = _usage_counts()
    vllm_available = await check_vllm_health()
    return [file_to_api(row, usage.get(row["id"], 0), vllm_available=vllm_available) for row in files]


@app.post("/api/files/upload")
async def upload_file(file: UploadFile = File(...), user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    original_name = Path(file.filename or "upload.txt").name
    file_type = detect_file_type(original_name)
    stored_name = f"uploads/{uuid4()}-{original_name}"
    content = await file.read()
    checksum = hashlib.sha256(content).hexdigest()
    upload_to_storage(stored_name, content, file.content_type)
    row = get_supabase().table("company_files").insert({
        "original_filename": original_name,
        "stored_filename": stored_name,
        "file_path": stored_name,
        "file_type": file_type,
        "mime_type": file.content_type,
        "size_bytes": len(content),
        "uploaded_by": user_id,
        "status": "uploaded",
        "checksum": checksum,
    }).execute().data[0]
    return file_to_api(row)


@app.post("/api/files/{file_id}/process")
async def process_file(file_id: str, _: str = Depends(get_current_user_id)) -> dict[str, Any]:
    updated = _process_file(file_id)
    return file_to_api(updated, _usage_counts().get(file_id, 0))


@app.post("/api/files/{file_id}/load")
async def load_file(file_id: str, _: str = Depends(get_current_user_id)) -> dict[str, Any]:
    if not await check_vllm_health():
        raise HTTPException(status_code=503, detail="Server is not reachable.")
    row = _file(file_id)
    if not row.get("extracted_text"):
        row = _process_file(file_id)
    updated = get_supabase().table("company_files").update({"is_loaded": True, "status": "loaded", "updated_at": _now()}).eq("id", file_id).execute().data[0]
    return file_to_api(updated, _usage_counts().get(file_id, 0))


@app.post("/api/files/{file_id}/unload")
async def unload_file(file_id: str, _: str = Depends(get_current_user_id)) -> dict[str, Any]:
    _file(file_id)
    updated = get_supabase().table("company_files").update({"is_loaded": False, "status": "processed", "updated_at": _now()}).eq("id", file_id).execute().data[0]
    return file_to_api(updated, _usage_counts().get(file_id, 0))


@app.delete("/api/files/{file_id}")
async def delete_file(file_id: str, _: str = Depends(get_current_user_id)) -> dict[str, bool]:
    row = _file(file_id)
    try:
        remove_from_storage(row["file_path"])
    except Exception:
        pass
    get_supabase().table("company_files").delete().eq("id", file_id).execute()
    return {"ok": True}


@app.get("/api/files/{file_id}/preview")
async def preview_file(file_id: str, _: str = Depends(get_current_user_id)) -> dict[str, str]:
    row = _file(file_id)
    return {"content": (row.get("extracted_text") or "")[:8000]}


@app.get("/api/sessions/{session_id}/context-files")
async def get_context_files(session_id: str, user_id: str = Depends(get_current_user_id)) -> list[dict[str, Any]]:
    if session_id != "default":
        _owned_session(session_id, user_id)
    _sync_storage_objects_to_company_files()
    supabase = get_supabase()
    files = supabase.table("company_files").select("*").order("updated_at", desc=True).execute().data or []
    vllm_available = await check_vllm_health()
    selections = {}
    if session_id != "default":
        rows = supabase.table("session_context_files").select("*").eq("session_id", session_id).execute().data or []
        selections = {row["file_id"]: row["is_selected"] for row in rows}
    usage = _usage_counts()
    return [
        file_to_api(
            row,
            usage.get(row["id"], 0),
            selections.get(row["id"], bool(row.get("is_loaded"))),
            vllm_available=vllm_available,
        )
        for row in files
    ]


@app.post("/api/sessions/{session_id}/context-files/{file_id}/toggle")
async def toggle_context_file(session_id: str, file_id: str, user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    _owned_session(session_id, user_id)
    vllm_available = await check_vllm_health()
    if not vllm_available:
        raise HTTPException(status_code=503, detail="vLLM server is not reachable. Start vLLM before selecting files.")
    file_row = _file(file_id)
    if not file_row.get("is_loaded"):
        raise HTTPException(status_code=400, detail="File is not globally loaded")
    supabase = get_supabase()
    existing = supabase.table("session_context_files").select("*").eq("session_id", session_id).eq("file_id", file_id).execute().data or []
    next_selected = not existing[0]["is_selected"] if existing else True
    if existing:
        supabase.table("session_context_files").update({"is_selected": next_selected, "updated_at": _now()}).eq("id", existing[0]["id"]).execute()
    else:
        supabase.table("session_context_files").insert({"session_id": session_id, "file_id": file_id, "is_selected": next_selected}).execute()
    return file_to_api(file_row, _usage_counts().get(file_id, 0), next_selected, vllm_available=vllm_available)


@app.get("/api/metrics/current")
async def current_metrics(_: str = Depends(get_current_user_id)) -> dict[str, Any]:
    global _last_vllm_metrics
    try:
        metrics = await fetch_vllm_metrics()
    except Exception as exc:
        if _last_vllm_metrics:
            logger.warning("Failed to fetch vLLM metrics; returning cached sample: %s", exc)
            return {
                **_last_vllm_metrics,
                "isStale": True,
                "staleReason": "vLLM metrics are temporarily unreachable",
                "lastSuccessfulTimestamp": _last_vllm_metrics.get("timestamp"),
            }
        logger.exception("Failed to fetch vLLM metrics")
        raise HTTPException(status_code=503, detail="vLLM metrics are not reachable") from exc
    metrics = _metrics_with_compatibility_aliases(metrics)
    _last_vllm_metrics = metrics.copy()
    _record_system_metrics(metrics)
    return metrics


@app.get("/api/metrics/history")
async def metrics_history(_: str = Depends(get_current_user_id)) -> list[dict[str, Any]]:
    rows = get_supabase().table("system_metrics").select("*").order("created_at", desc=True).limit(60).execute().data or []
    if not rows:
        return [await current_metrics(_)]
    return [_system_metric_to_api(row) for row in reversed(rows)]


def _owned_session(session_id: str, user_id: str) -> dict[str, Any]:
    rows = get_supabase().table("chat_sessions").select("*").eq("id", session_id).eq("user_id", user_id).neq("status", "deleted").execute().data or []
    if not rows:
        raise HTTPException(status_code=404, detail="Session not found")
    return rows[0]


def _file(file_id: str) -> dict[str, Any]:
    rows = get_supabase().table("company_files").select("*").eq("id", file_id).execute().data or []
    if not rows:
        raise HTTPException(status_code=404, detail="File not found")
    return rows[0]


def _process_file(file_id: str) -> dict[str, Any]:
    supabase = get_supabase()
    row = _file(file_id)
    supabase.table("company_files").update({"status": "processing", "updated_at": _now()}).eq("id", file_id).execute()
    temp_path: Path | None = None
    try:
        temp_path = download_to_temp_file(row["file_path"], f".{row['file_type']}")
        extracted = extract_text(temp_path, row["file_type"])
        tokens = estimate_tokens(extracted)
        return supabase.table("company_files").update({
            "extracted_text": extracted,
            "status": "processed",
            "token_count": tokens,
            "character_count": len(extracted),
            "updated_at": _now(),
        }).eq("id", file_id).execute().data[0]
    except Exception as exc:
        supabase.table("company_files").update({"status": "error", "updated_at": _now()}).eq("id", file_id).execute()
        raise HTTPException(status_code=422, detail=f"Could not load file: {exc}") from exc
    finally:
        if temp_path:
            temp_path.unlink(missing_ok=True)


def _usage_counts() -> dict[str, int]:
    supabase = get_supabase()
    rows = supabase.table("session_context_files").select("file_id,session_id").eq("is_selected", True).execute().data or []
    session_ids = list({row["session_id"] for row in rows if row.get("session_id")})
    if not session_ids:
        return {}

    sessions = supabase.table("chat_sessions").select("id,user_id").in_("id", session_ids).neq("status", "deleted").execute().data or []
    session_users = {row["id"]: row["user_id"] for row in sessions if row.get("user_id")}
    users_by_file: dict[str, set[str]] = {}

    for row in rows:
        user_id = session_users.get(row["session_id"])
        if user_id:
            users_by_file.setdefault(row["file_id"], set()).add(user_id)

    return {file_id: len(user_ids) for file_id, user_ids in users_by_file.items()}


def _sync_request_context_files(session_id: str, selected_file_ids: list[str]) -> None:
    supabase = get_supabase()
    selected_ids = list(dict.fromkeys(file_id for file_id in selected_file_ids if file_id))
    valid_selected_ids: set[str] = set()

    if selected_ids:
        files = supabase.table("company_files").select("id,is_loaded").in_("id", selected_ids).execute().data or []
        valid_selected_ids = {row["id"] for row in files if row.get("is_loaded")}

    existing = supabase.table("session_context_files").select("id,file_id,is_selected").eq("session_id", session_id).execute().data or []
    existing_by_file = {row["file_id"]: row for row in existing}

    for row in existing:
        should_select = row["file_id"] in valid_selected_ids
        if row.get("is_selected") != should_select:
            supabase.table("session_context_files").update({
                "is_selected": should_select,
                "updated_at": _now(),
            }).eq("id", row["id"]).execute()

    missing_ids = valid_selected_ids - set(existing_by_file)
    for file_id in missing_ids:
        supabase.table("session_context_files").insert({
            "session_id": session_id,
            "file_id": file_id,
            "is_selected": True,
        }).execute()


def _sync_storage_objects_to_company_files() -> None:
    supabase = get_supabase()
    existing_rows = supabase.table("company_files").select("file_path").execute().data or []
    existing_paths = {row["file_path"] for row in existing_rows if row.get("file_path")}
    new_rows: list[dict[str, Any]] = []
    for obj in list_storage_objects():
        path = obj["path"]
        if path in existing_paths:
            continue
        name = obj["name"]
        file_type = detect_file_type(name)
        new_rows.append({
            "original_filename": name,
            "stored_filename": path,
            "file_path": path,
            "file_type": file_type,
            "mime_type": obj.get("mime_type"),
            "size_bytes": obj.get("size") or 0,
            "status": "uploaded",
            "is_loaded": False,
        })
    if new_rows:
        supabase.table("company_files").insert(new_rows).execute()


def _build_vllm_messages(session_id: str, user_content: str) -> list[dict[str, str]]:
    supabase = get_supabase()
    settings = get_settings()
    selections = supabase.table("session_context_files").select("file_id,is_selected").eq("session_id", session_id).execute().data or []
    selected_ids = [row["file_id"] for row in selections if row["is_selected"]]
    context_parts: list[str] = []
    if not selections:
        loaded = supabase.table("company_files").select("id").eq("is_loaded", True).execute().data or []
        selected_ids = [row["id"] for row in loaded]
    if selected_ids:
        files = supabase.table("company_files").select("original_filename,extracted_text,is_loaded").in_("id", selected_ids).execute().data or []
        for file_row in files:
            if file_row.get("is_loaded") and file_row.get("extracted_text"):
                context_parts.append(f"### {file_row['original_filename']}\n{file_row['extracted_text']}")
    context = "\n\n".join(context_parts)[: settings.max_file_context_chars]
    history = supabase.table("chat_messages").select("role,content").eq("session_id", session_id).neq("role", "system").order("created_at").limit(20).execute().data or []
    messages = [{
        "role": "system",
        "content": (
            "You are ContextGPT, a company internal assistant. Answer using the selected company context when relevant. "
            "If the context is insufficient, say what is missing and answer carefully from general knowledge.\n\n"
            f"Selected company context:\n{context or 'No company context files selected.'}"
        ),
    }]
    for row in history:
        messages.append({"role": row["role"], "content": row["content"]})
    messages.append({"role": "user", "content": user_content})
    return messages


def _touch_session_title(session_id: str, first_message: str) -> None:
    supabase = get_supabase()
    session = (supabase.table("chat_sessions").select("title").eq("id", session_id).execute().data or [{}])[0]
    title = session.get("title") or "New Chat"
    updates = {"updated_at": _now(), "last_active_at": _now()}
    if title == "New Chat":
        updates["title"] = first_message.strip()[:60] or "New Chat"
    supabase.table("chat_sessions").update(updates).eq("id", session_id).execute()


def _record_system_metrics(metrics: dict[str, Any]) -> None:
    try:
        get_supabase().table("system_metrics").insert({
            "gpu_name": metrics["gpuName"],
            "total_vram_gb": metrics["totalVRAM"] / 1024**3,
            "used_vram_gb": metrics["usedVRAM"] / 1024**3,
            "free_vram_gb": metrics["freeVRAM"] / 1024**3,
            "model_memory_gb": metrics["modelMemory"] / 1024**3,
            "kv_cache_memory_gb": metrics["kvCacheMemory"] / 1024**3,
            "active_sessions": metrics["activeRequests"],
            "loaded_files_count": 0,
            "loaded_context_tokens": metrics["promptTokensTotal"],
            "max_context_tokens": get_settings().max_context_tokens,
            "prefix_cache_hit_rate": metrics["prefixCacheHitRate"],
            "tokens_per_second": metrics["tokensPerSecond"],
            "average_latency_ms": int(metrics["averageLatency"]),
            "created_at": metrics["timestamp"],
        }).execute()
    except Exception:
        pass


def _metrics_with_compatibility_aliases(metrics: dict[str, Any]) -> dict[str, Any]:
    metrics["activeSessions"] = metrics["activeRequests"]
    metrics["loadedContextTokens"] = metrics["promptTokensTotal"]
    return metrics


def _system_metric_to_api(row: dict[str, Any]) -> dict[str, Any]:
    total_vram = int(float(row.get("total_vram_gb") or 0) * 1024**3)
    used_vram = int(float(row.get("used_vram_gb") or 0) * 1024**3)
    free_vram = int(float(row.get("free_vram_gb") or 0) * 1024**3)
    return {
        "gpuName": row.get("gpu_name") or "vLLM metrics",
        "totalVRAM": total_vram,
        "usedVRAM": used_vram,
        "freeVRAM": free_vram,
        "modelMemory": int(float(row.get("model_memory_gb") or 0) * 1024**3),
        "kvCacheMemory": int(float(row.get("kv_cache_memory_gb") or 0) * 1024**3),
        "runningRequests": row.get("active_sessions") or 0,
        "waitingRequests": 0,
        "activeRequests": row.get("active_sessions") or 0,
        "activeSessions": row.get("active_sessions") or 0,
        "promptTokensTotal": row.get("loaded_context_tokens") or 0,
        "generationTokensTotal": 0,
        "loadedContextTokens": row.get("loaded_context_tokens") or 0,
        "prefixCacheHitRate": float(row.get("prefix_cache_hit_rate") or 0),
        "tokensPerSecond": float(row.get("tokens_per_second") or 0),
        "averageLatency": row.get("average_latency_ms") or 0,
        "timestamp": row.get("created_at") or _now(),
    }


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()
