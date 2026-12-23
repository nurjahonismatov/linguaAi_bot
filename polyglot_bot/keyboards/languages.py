"""Paginated and searchable inline keyboard for all 35 languages."""

from __future__ import annotations

import math

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup

from services.languages import SUPPORTED_LANGUAGES, Language
from utils.helpers import t

LANGUAGES_PER_PAGE = 8


def total_language_pages() -> int:
    return math.ceil(len(SUPPORTED_LANGUAGES) / LANGUAGES_PER_PAGE)


def build_language_keyboard(page: int, current_lang: str, ui_lang: str) -> InlineKeyboardMarkup:
    total = total_language_pages()
    safe_page = max(1, min(total, page))
    start = (safe_page - 1) * LANGUAGES_PER_PAGE
    chunk = SUPPORTED_LANGUAGES[start : start + LANGUAGES_PER_PAGE]

    rows: list[list[InlineKeyboardButton]] = []
    for i in range(0, len(chunk), 2):
        row = [
            InlineKeyboardButton(
                text=f"{'✅ ' if lang.code == current_lang else ''}{lang.flag} {lang.name}",
                callback_data=f"setlang:{lang.code}",
            )
            for lang in chunk[i : i + 2]
        ]
        rows.append(row)

    nav_row: list[InlineKeyboardButton] = []
    if safe_page > 1:
        nav_row.append(InlineKeyboardButton(text=t(ui_lang, "btn_prev"), callback_data=f"langpage:{safe_page - 1}"))
    nav_row.append(InlineKeyboardButton(text=t(ui_lang, "btn_search"), callback_data="langsearch"))
    if safe_page < total:
        nav_row.append(InlineKeyboardButton(text=t(ui_lang, "btn_next"), callback_data=f"langpage:{safe_page + 1}"))
    rows.append(nav_row)

    return InlineKeyboardMarkup(inline_keyboard=rows)


def build_language_search_results(matches: list[Language], current_lang: str) -> InlineKeyboardMarkup:
    rows = [
        [
            InlineKeyboardButton(
                text=f"{'✅ ' if lang.code == current_lang else ''}{lang.flag} {lang.name} ({lang.native_name})",
                callback_data=f"setlang:{lang.code}",
            )
        ]
        for lang in matches[:10]
    ]
    return InlineKeyboardMarkup(inline_keyboard=rows)
