"""Asynchronous FFmpeg audio conversion helper for Telegram voice messages."""

from __future__ import annotations

import asyncio
from pathlib import Path

from config import config
from utils.logger import setup_logger

logger = setup_logger("polyglot.audio")


async def convert_to_wav_16k(input_path: Path, output_path: Path) -> Path:
    """Convert OGA/OGG/MP3/M4A voice files into 16kHz mono PCM WAV for Whisper."""
    cmd = [
        config.ffmpeg_path,
        "-y",
        "-i",
        str(input_path),
        "-ac",
        "1",
        "-ar",
        "16000",
        "-f",
        "wav",
        str(output_path),
    ]
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()
    if proc.returncode != 0:
        logger.warning("FFmpeg conversion failed (%s): %s", proc.returncode, stderr.decode(errors="ignore")[:300])
        raise RuntimeError("Audio conversion with FFmpeg failed.")
    return output_path
