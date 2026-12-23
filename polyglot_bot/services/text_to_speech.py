"""Multilingual Text-to-Speech service (edge-tts free default + OpenAI TTS fallback)."""

from __future__ import annotations

from pathlib import Path

from config import config
from services.languages import get_language
from utils.logger import setup_logger

logger = setup_logger("polyglot.tts")


class TextToSpeechService:
    async def synthesize(self, text: str, target_lang: str, output_path: Path) -> Path:
        lang = get_language(target_lang)
        clean_text = text.strip()[:2500]
        if not clean_text:
            raise ValueError("Cannot synthesize empty text.")

        if config.tts_provider == "openai" and config.openai_api_key:
            from openai import AsyncOpenAI

            client = AsyncOpenAI(api_key=config.openai_api_key)
            resp = await client.audio.speech.create(
                model="tts-1",
                voice="alloy",
                input=clean_text,
            )
            output_path.write_bytes(resp.content)
            return output_path

        # Free default: edge-tts neural voices (supports 34 of 35 languages)
        if not lang.edge_voice:
            raise NotImplementedError(f"TTS voice not available for {lang.name}")

        import edge_tts

        communicate = edge_tts.Communicate(clean_text, voice=lang.edge_voice)
        await communicate.save(str(output_path))
        return output_path


tts_service = TextToSpeechService()
