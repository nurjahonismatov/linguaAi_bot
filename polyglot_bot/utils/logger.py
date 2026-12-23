"""Structured logger that masks secrets before writing to console or file."""

from __future__ import annotations

import logging
import re
from logging.handlers import RotatingFileHandler

from config import config

_SECRET_RE = re.compile(r"\d{6,}:[A-Za-z0-9_-]{25,}")


class RedactingFilter(logging.Filter):
    """Ensure Telegram bot tokens never appear in log files."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = _SECRET_RE.sub("[REDACTED_TOKEN]", record.msg)
        return True


def setup_logger(name: str = "polyglot") -> logging.Logger:
    config.ensure_dirs()
    logger = logging.getLogger(name)
    if logger.handlers:
        return logger

    level = getattr(logging, config.log_level, logging.INFO)
    logger.setLevel(level)

    fmt = logging.Formatter("%(asctime)s | %(levelname)-8s | %(name)s | %(message)s")

    console = logging.StreamHandler()
    console.setFormatter(fmt)
    console.addFilter(RedactingFilter())

    log_file = config.logs_dir / "polyglot.log"
    file_handler = RotatingFileHandler(log_file, maxBytes=2_000_000, backupCount=3, encoding="utf-8")
    file_handler.setFormatter(fmt)
    file_handler.addFilter(RedactingFilter())

    logger.addHandler(console)
    logger.addHandler(file_handler)
    return logger


def read_recent_errors(lines: int = 20) -> list[str]:
    log_file = config.logs_dir / "polyglot.log"
    if not log_file.exists():
        return []
    with log_file.open("r", encoding="utf-8", errors="ignore") as f:
        err_lines = [line.strip() for line in f if "ERROR" in line or "WARNING" in line]
    return err_lines[-lines:]
