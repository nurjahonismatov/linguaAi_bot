"""Centralized configuration loaded strictly from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import FrozenSet

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _parse_admin_ids(raw: str) -> FrozenSet[int]:
    ids: set[int] = set()
    for part in raw.split(","):
        part = part.strip()
        if part.isdigit():
            ids.add(int(part))
    return frozenset(ids)


@dataclass(frozen=True)
class Config:
    bot_token: str = field(default_factory=lambda: os.getenv("BOT_TOKEN", "").strip())
    admin_ids: FrozenSet[int] = field(default_factory=lambda: _parse_admin_ids(os.getenv("ADMIN_IDS", "")))
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", f"sqlite+aiosqlite:///{BASE_DIR / 'polyglot.db'}"))

    # Provider selection
    translation_provider: str = field(default_factory=lambda: os.getenv("TRANSLATION_PROVIDER", "auto").strip().lower())
    stt_provider: str = field(default_factory=lambda: os.getenv("STT_PROVIDER", "groq").strip().lower())
    ocr_provider: str = field(default_factory=lambda: os.getenv("OCR_PROVIDER", "gemini").strip().lower())
    tts_provider: str = field(default_factory=lambda: os.getenv("TTS_PROVIDER", "edge_tts").strip().lower())

    # Provider API keys (never hardcoded, never logged)
    gemini_api_key: str = field(default_factory=lambda: os.getenv("GEMINI_API_KEY", "").strip())
    groq_api_key: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", "").strip())
    openai_api_key: str = field(default_factory=lambda: os.getenv("OPENAI_API_KEY", "").strip())
    deepl_api_key: str = field(default_factory=lambda: os.getenv("DEEPL_API_KEY", "").strip())
    ocr_space_api_key: str = field(default_factory=lambda: os.getenv("OCR_SPACE_API_KEY", "").strip())

    whisper_model_size: str = field(default_factory=lambda: os.getenv("WHISPER_MODEL_SIZE", "small").strip())
    tesseract_cmd: str = field(default_factory=lambda: os.getenv("TESSERACT_CMD", "").strip())
    ffmpeg_path: str = field(default_factory=lambda: os.getenv("FFMPEG_PATH", "ffmpeg").strip() or "ffmpeg")

    # Limits
    max_file_size_mb: int = field(default_factory=lambda: int(os.getenv("MAX_FILE_SIZE_MB", "15")))
    daily_user_limit: int = field(default_factory=lambda: int(os.getenv("DAILY_USER_LIMIT", "200")))
    rate_limit_seconds: float = field(default_factory=lambda: float(os.getenv("RATE_LIMIT_SECONDS", "1.2")))
    log_level: str = field(default_factory=lambda: os.getenv("LOG_LEVEL", "INFO").upper())

    temp_dir: Path = BASE_DIR / "tmp"
    logs_dir: Path = BASE_DIR / "logs"
    locales_dir: Path = BASE_DIR / "locales"

    def ensure_dirs(self) -> None:
        self.temp_dir.mkdir(parents=True, exist_ok=True)
        self.logs_dir.mkdir(parents=True, exist_ok=True)

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024


config = Config()
