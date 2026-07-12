from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str
    jwt_secret: str = "change-me-for-local-dev"
    frontend_origin: str = "http://localhost:5173"
    password_reset_token_minutes: int = 30

    supabase_storage_bucket: str = "company-files"
    vllm_base_url: str = "http://localhost:8000/v1"
    vllm_metrics_url: str | None = None
    vllm_api_key: str = "EMPTY"
    vllm_model: str = "Qwen2.5-7B-Instruct"
    max_context_tokens: int = 131072
    max_file_context_chars: int = 90000

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
