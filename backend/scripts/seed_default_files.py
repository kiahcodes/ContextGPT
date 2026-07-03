from supabase import create_client

from app.config import get_settings
from app.db import estimate_tokens
from app.storage_files import ensure_storage_bucket, upload_to_storage

settings = get_settings()
supabase = create_client(settings.supabase_url, settings.supabase_service_role_key)

DEFAULT_FILES = [
    (
        "HR_Leave_Policy.md",
        "md",
        """# HR Leave Policy

Employees can request casual leave, sick leave, and earned leave from the HR portal.
Leave requests should be submitted at least three working days before planned absence.
Sick leave can be submitted after returning to work if a medical situation was urgent.
Managers approve or reject leave based on team availability and policy limits.
""",
    ),
    (
        "Company_IT_SOP.md",
        "md",
        """# Company IT SOP

Use company-approved devices for internal systems.
Do not share passwords, API keys, database credentials, or customer data in public tools.
Report suspicious emails and device loss to IT immediately.
Production access requires manager approval and activity logging.
""",
    ),
    (
        "ContextGPT_Project_FAQ.txt",
        "txt",
        """ContextGPT is an internal company assistant.
It lets users chat with a long-context LLM while selecting shared company files.
The backend stores sessions, messages, file metadata, extracted text, and per-session file selections.
vLLM serves the Qwen2.5-7B-Instruct model through an OpenAI-compatible API.
""",
    ),
]


def main() -> None:
    ensure_storage_bucket()
    created = 0
    for filename, file_type, content in DEFAULT_FILES:
        existing = supabase.table("company_files").select("id").eq("original_filename", filename).execute().data
        if existing:
            print(f"Already exists: {filename}")
            continue

        storage_path = f"defaults/{filename}"
        encoded = content.encode("utf-8")
        try:
            upload_to_storage(
                storage_path,
                encoded,
                "text/markdown" if file_type == "md" else "text/plain",
            )
        except Exception as exc:
            if "already exists" not in str(exc).lower() and "duplicate" not in str(exc).lower():
                raise
        supabase.table("company_files").insert({
            "original_filename": filename,
            "stored_filename": filename,
            "file_path": storage_path,
            "file_type": file_type,
            "mime_type": "text/markdown" if file_type == "md" else "text/plain",
            "size_bytes": len(encoded),
            "extracted_text": content,
            "status": "loaded",
            "is_loaded": True,
            "token_count": estimate_tokens(content),
            "character_count": len(content),
        }).execute()
        created += 1
        print(f"Seeded: {filename}")

    print(f"Done. Created {created} default file(s).")


if __name__ == "__main__":
    main()
