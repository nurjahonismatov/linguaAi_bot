"""Translation history viewing, search, individual deletion, and full clear."""

from __future__ import annotations

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import CallbackQuery, Message

from database.queries import (
    clear_user_history,
    delete_history_entry,
    get_or_create_user,
    list_history,
)
from keyboards.inline import history_footer_keyboard, history_item_keyboard
from services.languages import get_language
from utils.helpers import all_menu_labels, escape_html, t

router = Router()


@router.message(Command("history"))
@router.message(F.text.in_(all_menu_labels("menu_history")))
async def cmd_history(message: Message) -> None:
    if not message.from_user:
        return
    user, settings = await get_or_create_user(message.from_user.id)

    # Support optional search query: /history hello
    query = None
    if message.text and message.text.startswith("/history "):
        query = message.text.split(" ", 1)[1].strip() or None

    items = await list_history(user.id, limit=8, query=query)
    if not items:
        await message.answer(t(settings.interface_lang, "history_empty"))
        return

    await message.answer(t(settings.interface_lang, "history_title", count=len(items)))
    for rec in items:
        src = get_language(rec.source_lang)
        tgt = get_language(rec.target_lang)
        body = (
            f"[{rec.translation_type}] {src.flag} {src.name} → {tgt.flag} {tgt.name}\n"
            f"<i>{escape_html(rec.original_text[:120])}</i>\n"
            f"<b>{escape_html(rec.translated_text[:160])}</b>"
        )
        await message.answer(body, reply_markup=history_item_keyboard(rec.id, settings.interface_lang))

    await message.answer("—", reply_markup=history_footer_keyboard(settings.interface_lang))


@router.callback_query(F.data.startswith("delhist:"))
async def cb_delete_history(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    user, settings = await get_or_create_user(callback.from_user.id)
    history_id = int((callback.data or "delhist:0").split(":")[1])
    deleted = await delete_history_entry(history_id, user.id)
    if deleted:
        await callback.message.delete()
        await callback.answer(t(settings.interface_lang, "history_deleted"))
    else:
        await callback.answer("Entry not found.", show_alert=True)


@router.callback_query(F.data == "clear_history")
async def cb_clear_history(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    user, settings = await get_or_create_user(callback.from_user.id)
    await clear_user_history(user.id)
    await callback.message.answer(t(settings.interface_lang, "history_cleared"))
    await callback.answer()
