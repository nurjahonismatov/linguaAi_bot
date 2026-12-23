"""Document extraction and translated document reconstruction for PDF, DOCX, and TXT."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from pathlib import Path

from services.ocr import ocr_service
from services.translator import TranslationOutput, translator_service
from utils.helpers import split_text_chunks
from utils.logger import setup_logger

logger = setup_logger("polyglot.document")


@dataclass(frozen=True)
class DocumentTranslationOutput:
    output_path: Path
    translation: TranslationOutput
    chunks_count: int


async def _extract_pdf_text(pdf_path: Path, temp_dir: Path) -> str:
    import fitz  # PyMuPDF

    def _read_pages() -> tuple[str, list[Path]]:
        doc = fitz.open(str(pdf_path))
        texts: list[str] = []
        scanned_images: list[Path] = []
        for idx, page in enumerate(doc):
            txt = page.get_text("text").strip()
            if txt:
                texts.append(txt)
            else:
                pix = page.get_pixmap(dpi=180)
                img_path = temp_dir / f"{pdf_path.stem}_p{idx + 1}.png"
                pix.save(str(img_path))
                scanned_images.append(img_path)
        doc.close()
        return "\n\n".join(texts), scanned_images

    direct_text, scanned_pages = await asyncio.to_thread(_read_pages)
    if scanned_pages:
        ocr_parts: list[str] = []
        for img_path in scanned_pages:
            try:
                part = await ocr_service.extract_text(img_path)
                if part:
                    ocr_parts.append(part)
            finally:
                img_path.unlink(missing_ok=True)
        combined = "\n\n".join(filter(None, [direct_text, "\n\n".join(ocr_parts)]))
        return combined.strip()
    return direct_text.strip()


async def _extract_docx_text(docx_path: Path) -> str:
    from docx import Document

    def _read() -> str:
        doc = Document(str(docx_path))
        blocks = [p.text for p in doc.paragraphs if p.text.strip()]
        return "\n\n".join(blocks).strip()

    return await asyncio.to_thread(_read)


async def _write_docx(output_path: Path, text: str) -> None:
    from docx import Document

    def _save() -> None:
        doc = Document()
        for para in text.split("\n\n"):
            if para.strip():
                if para.startswith("# "):
                    doc.add_heading(para[2:].strip(), level=1)
                elif para.startswith("## "):
                    doc.add_heading(para[3:].strip(), level=2)
                else:
                    doc.add_paragraph(para)
        doc.save(str(output_path))

    await asyncio.to_thread(_save)


async def process_document(input_path: Path, target_lang: str, temp_dir: Path) -> DocumentTranslationOutput:
    ext = input_path.suffix.lower()
    if ext == ".txt":
        raw_text = input_path.read_text(encoding="utf-8", errors="replace").strip()
    elif ext == ".docx":
        raw_text = await _extract_docx_text(input_path)
    elif ext == ".pdf":
        raw_text = await _extract_pdf_text(input_path, temp_dir)
    else:
        raise ValueError(f"Unsupported document extension: {ext}")

    if not raw_text:
        raise ValueError("No readable text could be extracted from this document.")

    chunks = split_text_chunks(raw_text, max_chars=3600)
    translated_chunks: list[str] = []
    first_result: TranslationOutput | None = None

    for chunk in chunks:
        res = await translator_service.translate(chunk, target_lang=target_lang)
        if first_result is None:
            first_result = res
        translated_chunks.append(res.translated_text)

    assert first_result is not None
    full_translated = "\n\n".join(translated_chunks)

    if ext == ".txt":
        out_path = temp_dir / f"{input_path.stem}_{target_lang}.txt"
        out_path.write_text(full_translated, encoding="utf-8")
    else:
        out_path = temp_dir / f"{input_path.stem}_{target_lang}.docx"
        await _write_docx(out_path, full_translated)

    final_translation = TranslationOutput(
        source_lang=first_result.source_lang,
        target_lang=first_result.target_lang,
        original_text=raw_text,
        translated_text=full_translated,
        confidence=first_result.confidence,
        is_uncertain=first_result.is_uncertain,
        provider=first_result.provider,
    )
    return DocumentTranslationOutput(out_path, final_translation, len(chunks))
