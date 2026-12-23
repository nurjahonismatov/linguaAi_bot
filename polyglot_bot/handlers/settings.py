"""User settings handler (target language, UI language uz/en/ru, auto-TTS toggle)."""

from __future__ import annotations

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import CallbackQuery, Message

from database.queries import get_or_create_user, get_today_usage, update_user_settings
from keyboards.inline import settings_keyboard
from keyboards.main_menu import main_menu_keyboard
from services.languages import get_language
from utils.helpers import all_menu_labels, t

router = Router()


async def _render_settings(telegram_id: int) -> tuple[str, object]:
    user, settings = await get_or_create_user(telegram_id)
    used, limit = await get_today_usage(user.id)
    target = get_language(settings.target_lang)
    text = t(
        settings.interface_lang,
        "settings_title",
        flag=target.flag,
        lang=target.name,
        ui=settings.interface_lang.upper(),
        tts="ON" if settings.auto_tts else "OFF",
        used=used,
        limit=limit,
    )
    return text, settings_keyboard(settings.interface_lang, settings.auto_tts)


@router.message(Command("settings"))
@router.message(F.text.in_(all_menu_labels("menu_settings")))
async def cmd_settings(message: Message) -> None:
    if not message.from_user:
        return
    text, markup = await _render_settings(message.from_user.id)
    await message.answer(text, reply_markup=markup)


@router.callback_query(F.data.startswith("setui:"))
async def cb_set_ui(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    next_ui = (callback.data or "setui:en").split(":")[1]
    if next_ui not in ("en", "uz", "ru"):
        await callback.answer()
        return
    await update_user_settings(callback.from_user.id, interface_lang=next_ui)
    await callback.message.answer(
        t(next_ui, "ui_lang_updated"),
        reply_markup=main_menu_keyboard(next_ui),
    )
    text, markup = await _render_settings(callback.from_user.id)
    await callback.message.answer(text, reply_markup=markup)
    await callback.answer()


@router.callback_query(F.data == "toggle_tts")
async def cb_toggle_tts(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    _, settings = await get_or_create_user(callback.from_user.id)
    await update_user_settings(callback.from_user.id, auto_tts=not settings.auto_tts)
    text, markup = await _render_settings(callback.from_user.id)
    await callback.message.edit_text(text, reply_markup=markup)
    await callback.answer("Updated.")
