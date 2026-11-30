from pathlib import Path
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent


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

    enable_local_rubert: bool = True
    rubert_onnx_path: str = str(BASE_DIR / "onnx_models" / "rubert-tiny2-toxic" / "model.onnx")
    enable_local_nsfw: bool = True
    nsfw_onnx_path: str = str(BASE_DIR / "onnx_models" / "nsfw" / "model.onnx")

    llm_base_url: str = "https://api.deepseek.com/v1"
    llm_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("DEEPSEEK_API_KEY", "LLM_API_KEY"),
    )
    llm_model: str = "deepseek-chat"
    llm_timeout_seconds: float = 5.0

    seed_demo_data: bool = True
    upload_dir: str = str(BASE_DIR / "uploads")
    seed_data_dir: str = str(BASE_DIR / "seed_data")
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"


settings = Settings()
