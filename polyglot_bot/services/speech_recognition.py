"""Automatic multilingual speech recognition with automatic spoken language detection."""

from __future__ import annotations

import asyncio
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path

import aiohttp

from config import config
from services.language_detector import detect_language
from services.languages import normalize_lang_code
from utils.logger import setup_logger

logger = setup_logger("polyglot.stt")


@dataclass(frozen=True)
class TranscriptionResult:
    text: str
    detected_lang: str
    confidence: float
    is_uncertain: bool
    provider: str


class BaseSTTProvider(ABC):
    name: str = "base"

    @abstractmethod
    async def transcribe(self, audio_path: Path) -> TranscriptionResult:
        raise NotImplementedError


class GroqWhisperProvider(BaseSTTProvider):
    """Fast Whisper large-v3 via Groq API (offers generous free tier)."""

    name = "groq"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def transcribe(self, audio_path: Path) -> TranscriptionResult:
        url = "https://api.groq.com/openai/v1/audio/transcriptions"
        headers = {"Authorization": f"Bearer {self.api_key}"}

        form = aiohttp.FormData()
        form.add_field("model", "whisper-large-v3")
        form.add_field("response_format", "verbose_json")
        # Intentionally omit 'language' so Whisper always auto-detects spoken language
        with audio_path.open("rb") as f:
            form.add_field("file", f.read(), filename=audio_path.name, content_type="audio/wav")

        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=60)) as session:
            async with session.post(url, data=form, headers=headers) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"Groq Whisper returned HTTP {resp.status}")
                data = await resp.json()

        transcript = str(data.get("text", "")).strip()
        raw_lang = str(data.get("language", ""))
        lang_code = normalize_lang_code(raw_lang) if raw_lang else detect_language(transcript).lang_code
        confidence = 0.9 if raw_lang else detect_language(transcript).confidence
        return TranscriptionResult(transcript, lang_code, confidence, confidence < 0.72, self.name)


class OpenAIWhisperProvider(BaseSTTProvider):
    name = "openai"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    async def transcribe(self, audio_path: Path) -> TranscriptionResult:
        from openai import AsyncOpenAI

        client = AsyncOpenAI(api_key=self.api_key)
        with audio_path.open("rb") as audio_file:
            res = await client.audio.transcriptions.create(
                model="whisper-1",
                file=audio_file,
                response_format="verbose_json",
            )
        transcript = (res.text or "").strip()
        raw_lang = getattr(res, "language", "") or ""
        lang_code = normalize_lang_code(raw_lang) if raw_lang else detect_language(transcript).lang_code
        conf = 0.9 if raw_lang else detect_language(transcript).confidence
        return TranscriptionResult(transcript, lang_code, conf, conf < 0.72, self.name)


class LocalFasterWhisperProvider(BaseSTTProvider):
    """Fully free offline speech recognition via faster-whisper."""

    name = "local_whisper"

    def __init__(self, model_size: str = "small") -> None:
        self.model_size = model_size
        self._model = None

    def _get_model(self):
        if self._model is None:
            from faster_whisper import WhisperModel

            self._model = WhisperModel(self.model_size, device="cpu", compute_type="int8")
        return self._model

    async def transcribe(self, audio_path: Path) -> TranscriptionResult:
        def _run() -> tuple[str, str, float]:
            model = self._get_model()
            segments, info = model.transcribe(str(audio_path), beam_size=5, language=None)
            text = " ".join(seg.text.strip() for seg in segments).strip()
            return text, info.language or "en", float(info.language_probability or 0.7)

        text, lang, prob = await asyncio.to_thread(_run)
        code = normalize_lang_code(lang)
        return TranscriptionResult(text, code, round(prob, 3), prob < 0.72, self.name)


class SpeechRecognitionService:
    def __init__(self) -> None:
        self._provider: BaseSTTProvider | None = None
        choice = config.stt_provider
        if choice == "groq" and config.groq_api_key:
            self._provider = GroqWhisperProvider(config.groq_api_key)
        elif choice == "openai" and config.openai_api_key:
            self._provider = OpenAIWhisperProvider(config.openai_api_key)
        elif choice == "local_whisper":
            self._provider = LocalFasterWhisperProvider(config.whisper_model_size)
        elif config.groq_api_key:
            self._provider = GroqWhisperProvider(config.groq_api_key)
        elif config.openai_api_key:
            self._provider = OpenAIWhisperProvider(config.openai_api_key)
        else:
            self._provider = LocalFasterWhisperProvider(config.whisper_model_size)

    async def transcribe(self, audio_path: Path) -> TranscriptionResult:
        if self._provider is None:
            raise RuntimeError("No speech recognition provider is configured.")
        result = await self._provider.transcribe(audio_path)
        if not result.text.strip():
            logger.warning("Empty transcription returned by %s", result.provider)
        return result


stt_service = SpeechRecognitionService()
