"""Translation service with provider abstraction (Gemini, DeepL, Google free via deep-translator)."""

from __future__ import annotations

import asyncio
import json
from abc import ABC, abstractmethod
from dataclasses import dataclass

import aiohttp

from config import config
from services.language_detector import detect_language
from services.languages import SUPPORTED_LANGUAGES, get_language, normalize_lang_code
from utils.helpers import split_text_chunks
from utils.logger import setup_logger

logger = setup_logger("polyglot.translator")


@dataclass(frozen=True)
class TranslationOutput:
    source_lang: str
    target_lang: str
    original_text: str
    translated_text: str
    confidence: float
    is_uncertain: bool
    provider: str


class BaseTranslator(ABC):
    name: str = "base"

    @abstractmethod
    def supports_pair(self, source_lang: str, target_lang: str) -> bool:
        raise NotImplementedError

    @abstractmethod
    async def translate(self, text: str, target_lang: str, source_lang: str | None = None) -> TranslationOutput:
        raise NotImplementedError


class GeminiTranslator(BaseTranslator):
    name = "gemini"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key

    def supports_pair(self, source_lang: str, target_lang: str) -> bool:
        return bool(self.api_key)

    async def translate(self, text: str, target_lang: str, source_lang: str | None = None) -> TranslationOutput:
        from google import genai

        target = get_language(target_lang)
        codes_str = ", ".join(f"{l.code}={l.name}" for l in SUPPORTED_LANGUAGES)
        chunks = split_text_chunks(text, max_chars=3800)

        client = genai.Client(api_key=self.api_key)
        detected_code = normalize_lang_code(source_lang) if source_lang else "en"
        confidence = 0.9
        parts: list[str] = []

        for idx, chunk in enumerate(chunks):
            prompt = (
                f"You are POLYGLOT. Automatically detect the source language of the text below "
                f"(supported ISO codes: {codes_str}) and translate it faithfully into {target.name} ({target.code}). "
                f"Preserve paragraphs, formatting, punctuation, and meaning. "
                f"Return STRICT JSON only: {{\"source_lang\":\"<code>\",\"confidence\":0.95,\"translation\":\"<text>\"}}\n\n"
                f"TEXT:\n{chunk}"
            )
            response = await asyncio.to_thread(
                client.models.generate_content,
                model="gemini-2.5-flash",
                contents=prompt,
            )
            raw = (response.text or "").strip()
            raw = raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
            try:
                data = json.loads(raw)
                if idx == 0 and not source_lang:
                    detected_code = normalize_lang_code(str(data.get("source_lang", "en")))
                    confidence = max(0.0, min(1.0, float(data.get("confidence", 0.85))))
                parts.append(str(data.get("translation", raw)))
            except Exception:
                det = detect_language(chunk)
                if idx == 0 and not source_lang:
                    detected_code = det.lang_code
                    confidence = det.confidence
                parts.append(raw)

        return TranslationOutput(
            source_lang=detected_code,
            target_lang=target.code,
            original_text=text.strip(),
            translated_text="\n\n".join(parts),
            confidence=confidence,
            is_uncertain=confidence < 0.72,
            provider=self.name,
        )


class DeepLTranslator(BaseTranslator):
    name = "deepl"

    def __init__(self, api_key: str) -> None:
        self.api_key = api_key
        self.endpoint = (
            "https://api-free.deepl.com/v2/translate"
            if api_key.endswith(":fx")
            else "https://api.deepl.com/v2/translate"
        )

    def supports_pair(self, source_lang: str, target_lang: str) -> bool:
        tgt = get_language(target_lang)
        return bool(self.api_key and tgt.deepl_code is not None)

    async def translate(self, text: str, target_lang: str, source_lang: str | None = None) -> TranslationOutput:
        tgt = get_language(target_lang)
        if not tgt.deepl_code:
            raise ValueError(f"DeepL does not support target language: {tgt.name}")

        det = detect_language(text) if not source_lang else None
        src_code = normalize_lang_code(source_lang or (det.lang_code if det else "en"))
        confidence = det.confidence if det else 0.95

        payload = {"text": [text], "target_lang": tgt.deepl_code}
        headers = {"Authorization": f"DeepL-Auth-Key {self.api_key}"}

        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=30)) as session:
            async with session.post(self.endpoint, data=payload, headers=headers) as resp:
                if resp.status != 200:
                    raise RuntimeError(f"DeepL API returned HTTP {resp.status}")
                data = await resp.json()
                tr = data["translations"][0]
                detected = normalize_lang_code(tr.get("detected_source_language", src_code))
                return TranslationOutput(
                    source_lang=detected,
                    target_lang=tgt.code,
                    original_text=text.strip(),
                    translated_text=tr["text"],
                    confidence=max(confidence, 0.88),
                    is_uncertain=False,
                    provider=self.name,
                )


class GoogleFreeTranslator(BaseTranslator):
    """Free-tier fallback using deep-translator (Google Translate web endpoint)."""

    name = "google_free"

    def supports_pair(self, source_lang: str, target_lang: str) -> bool:
        return True

    async def translate(self, text: str, target_lang: str, source_lang: str | None = None) -> TranslationOutput:
        from deep_translator import GoogleTranslator

        tgt = get_language(target_lang)
        det = detect_language(text) if not source_lang else None
        src_code = normalize_lang_code(source_lang or (det.lang_code if det else "en"))
        confidence = det.confidence if det else 0.9

        chunks = split_text_chunks(text, max_chars=4000)

        def _run() -> list[str]:
            tr = GoogleTranslator(source="auto" if not source_lang else get_language(src_code).google_code, target=tgt.google_code)
            return [tr.translate(chunk) or "" for chunk in chunks]

        parts = await asyncio.to_thread(_run)
        return TranslationOutput(
            source_lang=src_code,
            target_lang=tgt.code,
            original_text=text.strip(),
            translated_text="\n\n".join(parts),
            confidence=confidence,
            is_uncertain=confidence < 0.72,
            provider=self.name,
        )


class TranslatorService:
    """Routes translation requests across configured providers with automatic fallback."""

    def __init__(self) -> None:
        self._providers: list[BaseTranslator] = []
        mode = config.translation_provider

        if mode in ("gemini", "auto") and config.gemini_api_key:
            self._providers.append(GeminiTranslator(config.gemini_api_key))
        if mode in ("deepl", "auto") and config.deepl_api_key:
            self._providers.append(DeepLTranslator(config.deepl_api_key))
        if mode in ("google_free", "auto") or not self._providers:
            self._providers.append(GoogleFreeTranslator())

    async def translate(self, text: str, target_lang: str, source_lang: str | None = None) -> TranslationOutput:
        if not text.strip():
            raise ValueError("Cannot translate empty text.")

        tgt = normalize_lang_code(target_lang)
        last_err: Exception | None = None

        for provider in self._providers:
            if not provider.supports_pair(source_lang or "auto", tgt):
                continue
            try:
                return await provider.translate(text, tgt, source_lang=source_lang)
            except Exception as exc:
                last_err = exc
                logger.warning("Translator provider '%s' failed: %s", provider.name, exc)

        raise RuntimeError(f"All translation providers failed: {last_err}")


translator_service = TranslatorService()
