"""Reusable inline keyboards for translation actions, settings, history, and admin panel."""

from __future__ import annotations

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup

from utils.helpers import t


def translation_actions_keyboard(history_id: int, ui_lang: str, is_favorite: bool = False) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text=t(ui_lang, "btn_listen"), callback_data=f"tts:{history_id}"),
                InlineKeyboardButton(text=t(ui_lang, "btn_copy"), callback_data=f"copy:{history_id}"),
            ],
            [
                InlineKeyboardButton(
                    text=t(ui_lang, "btn_saved") if is_favorite else t(ui_lang, "btn_save"),
                    callback_data=f"fav:{history_id}",
                ),
                InlineKeyboardButton(text=t(ui_lang, "btn_again"), callback_data=f"again:{history_id}"),
            ],
            [InlineKeyboardButton(text=t(ui_lang, "btn_change_lang"), callback_data="langpage:1")],
        ]
    )


def settings_keyboard(ui_lang: str, auto_tts: bool) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text=t(ui_lang, "btn_change_lang"), callback_data="langpage:1")],
            [
                InlineKeyboardButton(text=f"{'✅ ' if ui_lang == 'en' else ''}🇬🇧 English", callback_data="setui:en"),
                InlineKeyboardButton(text=f"{'✅ ' if ui_lang == 'uz' else ''}🇺🇿 O'zbek", callback_data="setui:uz"),
                InlineKeyboardButton(text=f"{'✅ ' if ui_lang == 'ru' else ''}🇷🇺 Русский", callback_data="setui:ru"),
            ],
            [
                InlineKeyboardButton(
                    text=f"🔊 Auto TTS: {'ON' if auto_tts else 'OFF'}",
                    callback_data="toggle_tts",
                )
            ],
        ]
    )


def history_item_keyboard(history_id: int, ui_lang: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text=t(ui_lang, "btn_save"), callback_data=f"fav:{history_id}"),
                InlineKeyboardButton(text=t(ui_lang, "btn_delete"), callback_data=f"delhist:{history_id}"),
            ]
        ]
    )


def history_footer_keyboard(ui_lang: str) -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text=t(ui_lang, "btn_clear_history"), callback_data="clear_history")],
        ]
    )


def admin_panel_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="📊 Statistics", callback_data="admin:stats"),
                InlineKeyboardButton(text="📋 Error Logs", callback_data="admin:logs"),
            ],
            [
                InlineKeyboardButton(text="📢 Broadcast", callback_data="admin:broadcast"),
                InlineKeyboardButton(text="🔌 Provider Status", callback_data="admin:providers"),
            ],
        ]
    )
