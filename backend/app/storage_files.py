from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from .config import get_settings
from .db import get_supabase


def ensure_storage_bucket() -> None:
    settings = get_settings()
    storage = get_supabase().storage
    try:
        storage.get_bucket(settings.supabase_storage_bucket)
    except Exception:
        storage.create_bucket(settings.supabase_storage_bucket, options={"public": False})


def upload_to_storage(path: str, content: bytes, content_type: str | None) -> None:
    settings = get_settings()
    ensure_storage_bucket()
    get_supabase().storage.from_(settings.supabase_storage_bucket).upload(
        path,
        content,
        {
            "content-type": content_type or "application/octet-stream",
            "upsert": "false",
        },
    )


def download_to_temp_file(path: str, suffix: str) -> Path:
    settings = get_settings()
    content = get_supabase().storage.from_(settings.supabase_storage_bucket).download(path)
    temp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        temp.write(content)
        return Path(temp.name)
    finally:
        temp.close()


def remove_from_storage(path: str) -> None:
    settings = get_settings()
    get_supabase().storage.from_(settings.supabase_storage_bucket).remove([path])


def list_storage_objects(prefix: str = "") -> list[dict[str, Any]]:
    settings = get_settings()
    ensure_storage_bucket()
    bucket = get_supabase().storage.from_(settings.supabase_storage_bucket)
    return _list_storage_objects(bucket, prefix.strip("/"))


def _list_storage_objects(bucket: Any, prefix: str) -> list[dict[str, Any]]:
    rows = bucket.list(prefix or None, {"limit": 1000, "offset": 0})
    objects: list[dict[str, Any]] = []
    for row in rows:
        name = row.get("name")
        if not name or name == ".emptyFolderPlaceholder":
            continue
        path = f"{prefix}/{name}" if prefix else name
        metadata = row.get("metadata") or {}
        is_folder = row.get("id") is None and not metadata
        if is_folder:
            objects.extend(_list_storage_objects(bucket, path))
            continue
        objects.append({
            "path": path,
            "name": name,
            "size": metadata.get("size") or row.get("size") or 0,
            "mime_type": metadata.get("mimetype") or metadata.get("mime_type"),
        })
    return objects
