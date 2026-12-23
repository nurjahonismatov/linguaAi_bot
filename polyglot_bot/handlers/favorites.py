"""Saved favorites handler."""

from __future__ import annotations

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import CallbackQuery, Message

from database.queries import get_or_create_user, list_favorites, toggle_favorite
from services.languages import get_language
from utils.helpers import all_menu_labels, escape_html, t

router = Router()


@router.message(Command("favorites"))
@router.message(F.text.in_(all_menu_labels("menu_fav")))
async def cmd_favorites(message: Message) -> None:
    if not message.from_user:
        return
    user, settings = await get_or_create_user(message.from_user.id)
    items = await list_favorites(user.id, limit=15)
    if not items:
        await message.answer(t(settings.interface_lang, "fav_empty"))
        return

    lines = []
    for idx, rec in enumerate(items, start=1):
        src = get_language(rec.source_lang)
        tgt = get_language(rec.target_lang)
        lines.append(
            f"{idx}. {src.flag} → {tgt.flag}: <b>{escape_html(rec.translated_text[:140])}</b>\n"
            f"   <i>{escape_html(rec.original_text[:90])}</i>"
        )
    header = t(settings.interface_lang, "fav_title", count=len(items))
    await message.answer(f"{header}\n\n" + "\n\n".join(lines))


@router.callback_query(F.data.startswith("fav:"))
async def cb_toggle_favorite(callback: CallbackQuery) -> None:
    if not callback.from_user:
        return
    user, settings = await get_or_create_user(callback.from_user.id)
    history_id = int((callback.data or "fav:0").split(":")[1])
    is_now_saved = await toggle_favorite(user.id, history_id)
    key = "fav_added" if is_now_saved else "fav_removed"
    await callback.answer(t(settings.interface_lang, key))
