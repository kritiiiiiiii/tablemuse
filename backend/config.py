"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def _parse_csv_list(raw: str | None, default: tuple[str, ...]) -> tuple[str, ...]:
    if not raw:
        return default
    items = tuple(item.strip() for item in raw.split(",") if item.strip())
    return items or default


@dataclass(frozen=True)
class Settings:
    """Runtime settings for TableMuse backend."""

    app_env: str
    cors_origins: tuple[str, ...]
    storage_backend: str
    local_data_dir: Path


def get_settings() -> Settings:
    """Build settings from environment variables with safe local defaults."""
    raw_data_dir = os.environ.get("LOCAL_DATA_DIR", ".local_data")
    data_dir = Path(raw_data_dir)
    if not data_dir.is_absolute():
        data_dir = BASE_DIR / data_dir

    return Settings(
        app_env=os.environ.get("APP_ENV", "local"),
        cors_origins=_parse_csv_list(
            os.environ.get("CORS_ORIGINS"),
            ("http://localhost:5173", "http://127.0.0.1:5173"),
        ),
        storage_backend=os.environ.get("STORAGE_BACKEND", "local"),
        local_data_dir=data_dir,
    )
