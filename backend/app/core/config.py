"""Application settings, loaded from environment variables (``.env`` supported)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_ROOT.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Surgflow AI API"
    version: str = "1.0.0"
    environment: str = "development"
    log_level: str = "INFO"

    data_dir: Path = Field(default=BACKEND_ROOT / "data")
    model_checkpoint: Path = Field(default=PROJECT_ROOT / "ml" / "checkpoints" / "phase_net.pt")
    model_device: str = "cpu"

    max_upload_mb: int = 200
    allowed_extensions: tuple[str, ...] = (".mp4", ".avi", ".mov", ".mkv")
    sample_interval_s: float = 2.0
    max_sampled_frames: int = 180
    inference_batch_size: int = 16
    smoothing_window: int = 5
    min_segment_frames: int = 2
    use_viterbi: bool = True

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    # Optional regex for extra origins, e.g. Vercel previews: https://.*\.vercel\.app
    cors_origin_regex: str = ""

    @property
    def uploads_dir(self) -> Path:
        return self.data_dir / "uploads"

    @property
    def analyses_dir(self) -> Path:
        return self.data_dir / "analyses"

    @property
    def database_path(self) -> Path:
        return self.data_dir / "app.db"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def ensure_directories(self) -> None:
        for directory in (self.data_dir, self.uploads_dir, self.analyses_dir):
            directory.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
