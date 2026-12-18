"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")
load_dotenv(Path(__file__).resolve().parent / ".env")


def _is_configured(val: str, placeholder_tokens: tuple[str, ...] = ("your-", "optional-")) -> bool:
    if not val:
        return False
    lower = val.strip().lower()
    return bool(lower) and not any(tok in lower for tok in placeholder_tokens)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    supabase_url: str = ""
    next_public_supabase_url: str = ""
    supabase_service_role_key: str = ""
    next_public_supabase_anon_key: str = ""

    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""

    gemini_api_key: str = ""
    frontend_origin: str = "http://localhost:3000"

    @property
    def resolved_supabase_url(self) -> str:
        return self.supabase_url or self.next_public_supabase_url

    @property
    def has_supabase_admin(self) -> bool:
        return _is_configured(self.resolved_supabase_url) and _is_configured(self.supabase_service_role_key)

    @property
    def has_livekit(self) -> bool:
        return (
            _is_configured(self.livekit_url)
            and _is_configured(self.livekit_api_key)
            and _is_configured(self.livekit_api_secret)
        )

    @property
    def has_gemini(self) -> bool:
        return _is_configured(self.gemini_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
