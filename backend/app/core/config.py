from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_name: str = "Document Intelligence API"
    database_url: str = "sqlite:///./document_intelligence.db"
    redis_url: str = "redis://localhost:6379/0"
    worker_mode: str = "inline"  # inline | celery
    storage_dir: str = "./storage"
    max_upload_mb: int = 100
    ocr_enabled: bool = True
    ocr_lang: str = "eng"
    llm_provider: str = "rule_based"  # rule_based | openai_compatible
    llm_base_url: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"
    llm_api_key: str = ""
    embedding_provider: str = "hashing"  # hashing | openai_compatible
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 384
    money_tolerance: str = "0.01"
    cors_origins: str = "http://localhost:3000"
    job_timeout_seconds: int = 1800

    @property
    def storage_path(self) -> Path:
        p = Path(self.storage_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
