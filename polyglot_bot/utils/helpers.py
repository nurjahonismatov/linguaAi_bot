"""Text chunking, HTML escaping, and safe Telegram message splitting."""

from __future__ import annotations

import html
import json
from functools import lru_cache

from config import config


def escape_html(text: str) -> str:
    return html.escape(text, quote=False)


def split_text_chunks(text: str, max_chars: int = 3500) -> list[str]:
    """Split long text on paragraph/sentence boundaries without silently truncating."""
    text = text.strip()
    if len(text) <= max_chars:
        return [text] if text else []

    paragraphs = text.split("\n\n")
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if not current:
            current = para
        elif len(current) + len(para) + 2 <= max_chars:
            current = f"{current}\n\n{para}"
        else:
            chunks.append(current)
            if len(para) <= max_chars:
                current = para
            else:
                remaining = para
                while len(remaining) > max_chars:
                    cut = remaining.rfind(". ", 0, max_chars)
                    if cut < int(max_chars * 0.5):
                        cut = remaining.rfind(" ", 0, max_chars)
                    if cut < int(max_chars * 0.5):
                        cut = max_chars
                    chunks.append(remaining[: cut + 1].strip())
                    remaining = remaining[cut + 1 :].strip()
                current = remaining

    if current.strip():
        chunks.append(current.strip())
    return chunks


@lru_cache(maxsize=4)
def _load_locale(lang_code: str) -> dict[str, str]:
    path = config.locales_dir / f"{lang_code}.json"
    if not path.exists():
        path = config.locales_dir / "en.json"
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def t(ui_lang: str, key: str, **kwargs: object) -> str:
    code = ui_lang if ui_lang in ("en", "uz", "ru") else "en"
    data = _load_locale(code)
    fallback = _load_locale("en")
    template = data.get(key) or fallback.get(key) or key
    if kwargs:
        return template.format(**kwargs)
    return template


def all_menu_labels(key: str) -> set[str]:
    """Return localized labels for a reply keyboard button across all UI languages."""
    return {t(code, key) for code in ("en", "uz", "ru")}
