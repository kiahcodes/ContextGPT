from passlib.context import CryptContext
from supabase import create_client

from app.config import get_settings

settings = get_settings()
supabase = create_client(settings.supabase_url, settings.supabase_service_role_key)
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")

email = "kiahmandaliya14@gmail.com"
existing = supabase.table("users").select("id").eq("email", email).execute().data
if existing:
    print("Demo user already exists")
else:
    supabase.table("users").insert({
        "email": email,
        "name": "Kiah",
        "password_hash": pwd.hash("kiah@123"),
        "role": "admin",
    }).execute()
    print("Created demo user")

