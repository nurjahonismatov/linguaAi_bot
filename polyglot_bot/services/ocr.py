"""Image OCR service supporting Gemini Vision, Tesseract (offline/free), and OCR.space."""

from __future__ import annotations

import asyncio
from pathlib import Path

import aiohttp
from PIL import Image

from config import config
from utils.logger import setup_logger

logger = setup_logger("polyglot.ocr")


class OCRService:
    async def extract_text(self, image_path: Path) -> str:
        provider = config.ocr_provider
        if provider == "gemini" and config.gemini_api_key:
            return await self._extract_gemini(image_path)
        if provider == "ocr_space" and config.ocr_space_api_key:
            return await self._extract_ocr_space(image_path)
        return await self._extract_tesseract(image_path)

    async def _extract_gemini(self, image_path: Path) -> str:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=config.gemini_api_key)
        mime = "image/png" if image_path.suffix.lower() == ".png" else "image/jpeg"
        image_bytes = image_path.read_bytes()

        response = await asyncio.to_thread(
            client.models.generate_content,
            model="gemini-2.5-flash",
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type=mime),
                "Extract all readable text verbatim from this image (printed, screenshot, document photo, or clear handwriting). "
                "Do not translate or summarize. If there is no readable text, return an empty string.",
            ],
        )
        return (response.text or "").strip()

    async def _extract_tesseract(self, image_path: Path) -> str:
        import pytesseract

        if config.tesseract_cmd:
            pytesseract.pytesseract.tesseract_cmd = config.tesseract_cmd

        def _run() -> str:
            with Image.open(image_path) as img:
                return pytesseract.image_to_string(img)

        try:
            return (await asyncio.to_thread(_run)).strip()
        except Exception as exc:
            logger.error("Tesseract OCR failed: %s", exc)
            raise RuntimeError("OCR engine unavailable. Install Tesseract or configure GEMINI_API_KEY.") from exc

    async def _extract_ocr_space(self, image_path: Path) -> str:
        url = "https://api.ocr.space/parse/image"
        form = aiohttp.FormData()
        form.add_field("apikey", config.ocr_space_api_key)
        form.add_field("isOverlayRequired", "false")
        form.add_field("OCREngine", "2")
        form.add_field("file", image_path.read_bytes(), filename=image_path.name)

        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=45)) as session:
            async with session.post(url, data=form) as resp:
                data = await resp.json()
        parsed = data.get("ParsedResults") or []
        return "\n".join(str(item.get("ParsedText", "")) for item in parsed).strip()


ocr_service = OCRService()
