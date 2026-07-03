from __future__ import annotations

import hashlib
import json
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
    create_user,
    estimate_tokens,
    file_to_api,
    get_supabase,
    get_user,
    message_to_api,
    session_to_api,
    user_to_api,
)
from .file_extract import detect_file_type, extract_text
from .schemas import AuthRequest, AuthResponse, ChatRequest, SessionCreate
from .security import create_access_token, get_current_user_id
from .storage_files import download_to_temp_file, ensure_storage_bucket, list_storage_objects, remove_from_storage, upload_to_storage
from .vllm_client import check_vllm_health, now_ms, stream_vllm_chat

app = FastAPI(title="ContextGPT Backend", version="1.0.0")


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


@app.get("/api/auth/me")
async def me(user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    return user_to_api(get_user(user_id))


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
    return [file_to_api(row, usage.get(row["id"], 0)) for row in files]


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
    supabase = get_supabase()
    row = _file(file_id)
    supabase.table("company_files").update({"status": "processing", "updated_at": _now()}).eq("id", file_id).execute()
    temp_path: Path | None = None
    try:
        temp_path = download_to_temp_file(row["file_path"], f".{row['file_type']}")
        extracted = extract_text(temp_path, row["file_type"])
        tokens = estimate_tokens(extracted)
        updated = supabase.table("company_files").update({
            "extracted_text": extracted,
            "status": "processed",
            "token_count": tokens,
            "character_count": len(extracted),
            "updated_at": _now(),
        }).eq("id", file_id).execute().data[0]
    except Exception as exc:
        updated = supabase.table("company_files").update({"status": "error", "updated_at": _now()}).eq("id", file_id).execute().data[0]
        raise HTTPException(status_code=422, detail=f"Could not process file: {exc}") from exc
    finally:
        if temp_path:
            temp_path.unlink(missing_ok=True)
    return file_to_api(updated, _usage_counts().get(file_id, 0))


@app.post("/api/files/{file_id}/load")
async def load_file(file_id: str, _: str = Depends(get_current_user_id)) -> dict[str, Any]:
    row = _file(file_id)
    if row.get("status") == "uploaded":
        temp_path: Path | None = None
        try:
            temp_path = download_to_temp_file(row["file_path"], f".{row['file_type']}")
            extracted = extract_text(temp_path, row["file_type"])
            row = get_supabase().table("company_files").update({
                "extracted_text": extracted,
                "token_count": estimate_tokens(extracted),
                "character_count": len(extracted),
                "status": "processed",
                "updated_at": _now(),
            }).eq("id", file_id).execute().data[0]
        finally:
            if temp_path:
                temp_path.unlink(missing_ok=True)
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
    selections = {}
    if session_id != "default":
        rows = supabase.table("session_context_files").select("*").eq("session_id", session_id).execute().data or []
        selections = {row["file_id"]: row["is_selected"] for row in rows}
    usage = _usage_counts()
    return [file_to_api(row, usage.get(row["id"], 0), selections.get(row["id"], bool(row.get("is_loaded")))) for row in files]


@app.post("/api/sessions/{session_id}/context-files/{file_id}/toggle")
async def toggle_context_file(session_id: str, file_id: str, user_id: str = Depends(get_current_user_id)) -> dict[str, Any]:
    _owned_session(session_id, user_id)
    file_row = _file(file_id)
    if not file_row.get("is_loaded"):
        raise HTTPException(status_code=400, detail="File is not globally loaded")
    supabase = get_supabase()
    existing = supabase.table("session_context_files").select("*").eq("session_id", session_id).eq("file_id", file_id).execute().data or []
    next_selected = not existing[0]["is_selected"] if existing else False
    if existing:
        supabase.table("session_context_files").update({"is_selected": next_selected, "updated_at": _now()}).eq("id", existing[0]["id"]).execute()
    else:
        supabase.table("session_context_files").insert({"session_id": session_id, "file_id": file_id, "is_selected": next_selected}).execute()
    return file_to_api(file_row, _usage_counts().get(file_id, 0), next_selected)


@app.get("/api/metrics/current")
async def current_metrics(_: str = Depends(get_current_user_id)) -> dict[str, Any]:
    supabase = get_supabase()
    loaded_files = supabase.table("company_files").select("token_count").eq("is_loaded", True).execute().data or []
    active_sessions = supabase.table("chat_sessions").select("id").eq("status", "active").execute().data or []
    vllm_ok = await check_vllm_health()
    now = datetime.now(timezone.utc).isoformat()
    loaded_tokens = sum(row.get("token_count") or 0 for row in loaded_files)
    return {
        "gpuName": "vLLM Qwen2.5-7B-Instruct" if vllm_ok else "vLLM offline or unreachable",
        "totalVRAM": 18 * 1024**3,
        "usedVRAM": 11 * 1024**3 if vllm_ok else 0,
        "freeVRAM": 7 * 1024**3 if vllm_ok else 18 * 1024**3,
        "modelMemory": 8 * 1024**3 if vllm_ok else 0,
        "kvCacheMemory": 3 * 1024**3 if vllm_ok else 0,
        "activeSessions": len(active_sessions),
        "loadedContextTokens": loaded_tokens,
        "prefixCacheHitRate": 0.0,
        "tokensPerSecond": 0.0,
        "averageLatency": 0.0,
        "timestamp": now,
    }


@app.get("/api/metrics/history")
async def metrics_history(_: str = Depends(get_current_user_id)) -> list[dict[str, Any]]:
    current = await current_metrics(_)
    return [current]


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


def _usage_counts() -> dict[str, int]:
    rows = get_supabase().table("session_context_files").select("file_id,is_selected").eq("is_selected", True).execute().data or []
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["file_id"]] = counts.get(row["file_id"], 0) + 1
    return counts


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


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()
