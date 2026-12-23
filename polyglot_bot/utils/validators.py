"""File, text, and language validation helpers."""

from __future__ import annotations

from pathlib import Path

from config import config

ALLOWED_DOCUMENT_EXTENSIONS = {".pdf", ".docx", ".txt"}
ALLOWED_AUDIO_EXTENSIONS = {".oga", ".ogg", ".mp3", ".wav", ".m4a", ".flac", ".webm", ".opus"}


def is_valid_document(file_name: str | None, file_size: int | None) -> tuple[bool, str]:
    if not file_name:
        return False, "Missing file name."
    ext = Path(file_name).suffix.lower()
    if ext not in ALLOWED_DOCUMENT_EXTENSIONS:
        return False, f"Unsupported extension '{ext}'. Allowed: PDF, DOCX, TXT."
    if file_size and file_size > config.max_file_size_bytes:
        return False, f"File exceeds {config.max_file_size_mb} MB limit."
    return True, ""


def is_valid_audio(file_name: str | None, file_size: int | None) -> tuple[bool, str]:
    if file_size and file_size > config.max_file_size_bytes:
        return False, f"Audio exceeds {config.max_file_size_mb} MB limit."
    if file_name:
        ext = Path(file_name).suffix.lower()
        if ext and ext not in ALLOWED_AUDIO_EXTENSIONS:
            return False, f"Unsupported audio format '{ext}'."
    return True, ""


def is_admin(telegram_id: int) -> bool:
    return telegram_id in config.admin_ids


def sanitize_filename(name: str) -> str:
    safe = "".join(ch if ch.isalnum() or ch in "._-" else "_" for ch in Path(name).name)
    return safe[:120] or "document"
