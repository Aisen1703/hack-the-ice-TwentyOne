from pathlib import Path
from typing import Any

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
DEFAULT_CORS_ORIGINS = (
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost,https://87-239-110-171.sslip.io"
)


def resolve_cors_settings(raw: str) -> tuple[list[str], bool]:
    origins = [o.strip() for o in (raw or "").split(",") if o.strip()]
    if not origins:
        origins = [o.strip() for o in DEFAULT_CORS_ORIGINS.split(",")]
    # Never pair wildcard "*" with allow_credentials=True (browsers reject & insecure reflection)
    if "*" in origins:
        return ["*"], False
    return origins, True


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(BASE_DIR / ".env"), str(REPO_ROOT / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = f"sqlite+aiosqlite:///{(BASE_DIR / 'golos.db').as_posix()}"
    redis_url: str = ""
    jwt_secret: str = "yakutsk-golos-dev-secret-change-in-prod"
    moderator_username: str = "admin"
    moderator_password: str = "yakutsk2026"

    rate_limit_ip_per_min: int = 30
    rate_limit_vote_user_per_min: int = 5
    rate_limit_idea_user_per_10min: int = 3
    rate_limit_comment_user_per_min: int = 5

    enable_local_rubert: bool = True
    rubert_onnx_path: str = str(BASE_DIR / "onnx_models" / "rubert-tiny2-toxic" / "model.onnx")
    enable_local_nsfw: bool = True
    nsfw_onnx_path: str = str(BASE_DIR / "onnx_models" / "nsfw" / "model.onnx")

    llm_base_url: str = Field(
        default="https://api.deepseek.com/v1",
        validation_alias=AliasChoices("DEEPSEEK_BASE_URL", "LLM_BASE_URL"),
    )
    llm_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("DEEPSEEK_API_KEY", "LLM_API_KEY"),
    )
    llm_model: str = Field(
        default="deepseek-chat",
        validation_alias=AliasChoices("DEEPSEEK_MODEL", "LLM_MODEL"),
    )
    llm_timeout_seconds: float = Field(
        default=5.0,
        validation_alias=AliasChoices("DEEPSEEK_TIMEOUT", "LLM_TIMEOUT_SECONDS"),
    )

    @field_validator("llm_base_url", mode="before")
    @classmethod
    def _empty_base_url_default(cls, v: Any) -> str:
        return v.strip() if isinstance(v, str) and v.strip() else "https://api.deepseek.com/v1"

    @field_validator("llm_model", mode="before")
    @classmethod
    def _empty_model_default(cls, v: Any) -> str:
        return v.strip() if isinstance(v, str) and v.strip() else "deepseek-chat"

    @field_validator("llm_timeout_seconds", mode="before")
    @classmethod
    def _empty_timeout_default(cls, v: Any) -> Any:
        return 5.0 if v is None or (isinstance(v, str) and not v.strip()) else v

    seed_demo_data: bool = True
    upload_dir: str = str(BASE_DIR / "uploads")
    seed_data_dir: str = str(BASE_DIR / "seed_data")
    cors_origins: str = Field(
        default=DEFAULT_CORS_ORIGINS,
        validation_alias=AliasChoices("CORS_ORIGINS", "ALLOWED_ORIGINS"),
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _empty_cors_default(cls, v: Any) -> str:
        return v.strip() if isinstance(v, str) and v.strip() else DEFAULT_CORS_ORIGINS


settings = Settings()
