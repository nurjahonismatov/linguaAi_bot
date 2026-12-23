"""Main reply keyboard localized in Uzbek, English, and Russian."""

from __future__ import annotations

from aiogram.types import KeyboardButton, ReplyKeyboardMarkup

from utils.helpers import t


def main_menu_keyboard(ui_lang: str) -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=t(ui_lang, "menu_text")), KeyboardButton(text=t(ui_lang, "menu_voice"))],
            [KeyboardButton(text=t(ui_lang, "menu_image")), KeyboardButton(text=t(ui_lang, "menu_doc"))],
            [KeyboardButton(text=t(ui_lang, "menu_lang")), KeyboardButton(text=t(ui_lang, "menu_history"))],
            [KeyboardButton(text=t(ui_lang, "menu_fav")), KeyboardButton(text=t(ui_lang, "menu_settings"))],
            [KeyboardButton(text=t(ui_lang, "menu_help"))],
        ],
        resize_keyboard=True,
    )
