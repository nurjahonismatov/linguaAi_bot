"""Protected administrator panel restricted exclusively to ADMIN_IDS."""

from __future__ import annotations

from aiogram import Bot, F, Router
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from config import config
from database.queries import (
    get_admin_stats,
    get_daily_limit,
    list_all_user_telegram_ids,
    search_users,
    set_admin_setting,
    set_user_blocked,
)
from keyboards.inline import admin_panel_keyboard
from utils.helpers import escape_html
from utils.logger import read_recent_errors
from utils.validators import is_admin

router = Router()


class AdminStates(StatesGroup):
    waiting_broadcast = State()


def _stats_text(stats: dict[str, int], limit: int) -> str:
    return (
        "<b>POLYGLOT Admin Panel</b>\n\n"
        f"Total users: <b>{stats['total_users']}</b>\n"
        f"Active users: <b>{stats['active_users']}</b>\n"
        f"Daily active users: <b>{stats['daily_users']}</b>\n"
        f"Total translations: <b>{stats['total_translations']}</b>\n"
        f"Text: {stats['text_count']} · Voice: {stats['voice_count']} · "
        f"Image: {stats['image_count']} · Doc: {stats['doc_count']}\n"
        f"Daily limit per user: <b>{limit}</b>\n\n"
        "<b>Admin Commands</b>\n"
        "/find_user &lt;query&gt;\n"
        "/block &lt;telegram_id&gt;\n"
        "/unblock &lt;telegram_id&gt;\n"
        "/set_limit &lt;number&gt;"
    )


@router.message(Command("admin"))
async def cmd_admin(message: Message) -> None:
    if not message.from_user or not is_admin(message.from_user.id):
        await message.answer("Access denied.")
        return
    stats = await get_admin_stats()
    limit = await get_daily_limit()
    await message.answer(_stats_text(stats, limit), reply_markup=admin_panel_keyboard())


@router.callback_query(F.data == "admin:stats")
async def cb_admin_stats(callback: CallbackQuery) -> None:
    if not callback.from_user or not is_admin(callback.from_user.id) or not callback.message:
        await callback.answer("Access denied.", show_alert=True)
        return
    stats = await get_admin_stats()
    limit = await get_daily_limit()
    await callback.message.answer(_stats_text(stats, limit), reply_markup=admin_panel_keyboard())
    await callback.answer()


@router.callback_query(F.data == "admin:providers")
async def cb_admin_providers(callback: CallbackQuery) -> None:
    if not callback.from_user or not is_admin(callback.from_user.id) or not callback.message:
        await callback.answer("Access denied.", show_alert=True)
        return
    status = (
        "<b>Provider Configuration</b>\n\n"
        f"Translation mode: <code>{config.translation_provider}</code>\n"
        f"STT mode: <code>{config.stt_provider}</code>\n"
        f"OCR mode: <code>{config.ocr_provider}</code>\n"
        f"TTS mode: <code>{config.tts_provider}</code>\n\n"
        f"GEMINI_API_KEY: {'Configured' if config.gemini_api_key else 'Not set'}\n"
        f"GROQ_API_KEY: {'Configured' if config.groq_api_key else 'Not set'}\n"
        f"OPENAI_API_KEY: {'Configured' if config.openai_api_key else 'Not set'}\n"
        f"DEEPL_API_KEY: {'Configured' if config.deepl_api_key else 'Not set'}\n"
        f"OCR_SPACE_API_KEY: {'Configured' if config.ocr_space_api_key else 'Not set'}"
    )
    await callback.message.answer(status)
    await callback.answer()


@router.callback_query(F.data == "admin:logs")
async def cb_admin_logs(callback: CallbackQuery) -> None:
    if not callback.from_user or not is_admin(callback.from_user.id) or not callback.message:
        await callback.answer("Access denied.", show_alert=True)
        return
    lines = read_recent_errors(15)
    if not lines:
        await callback.message.answer("No recent errors or warnings in logs.")
    else:
        await callback.message.answer(f"<b>Recent Errors</b>\n\n<code>{escape_html(chr(10).join(lines))[:3500]}</code>")
    await callback.answer()


@router.callback_query(F.data == "admin:broadcast")
async def cb_admin_broadcast(callback: CallbackQuery, state: FSMContext) -> None:
    if not callback.from_user or not is_admin(callback.from_user.id) or not callback.message:
        await callback.answer("Access denied.", show_alert=True)
        return
    await state.set_state(AdminStates.waiting_broadcast)
    await callback.message.answer("Send the broadcast message text now. Send /cancel to abort.")
    await callback.answer()


@router.message(AdminStates.waiting_broadcast)
async def handle_broadcast_message(message: Message, state: FSMContext, bot: Bot) -> None:
    if not message.from_user or not is_admin(message.from_user.id):
        await state.clear()
        return
    text = (message.text or "").strip()
    if text == "/cancel":
        await state.clear()
        await message.answer("Broadcast cancelled.")
        return

    await state.clear()
    user_ids = await list_all_user_telegram_ids()
    sent = 0
    for uid in user_ids:
        try:
            await bot.send_message(uid, escape_html(text))
            sent += 1
        except Exception:
            continue
    await message.answer(f"✅ Broadcast delivered to {sent}/{len(user_ids)} users.")


@router.message(Command("find_user"))
async def cmd_find_user(message: Message) -> None:
    if not message.from_user or not is_admin(message.from_user.id):
        await message.answer("Access denied.")
        return
    parts = (message.text or "").split(" ", 1)
    if len(parts) < 2 or not parts[1].strip():
        await message.answer("Usage: /find_user <username or telegram_id>")
        return
    users = await search_users(parts[1])
    if not users:
        await message.answer("No matching users found.")
        return
    lines = [
        f"• <code>{u.telegram_id}</code> | @{u.username or 'n/a'} | {u.first_name or ''} | {'BLOCKED' if u.is_blocked else 'Active'}"
        for u in users
    ]
    await message.answer("\n".join(lines))


@router.message(Command("block"))
async def cmd_block(message: Message) -> None:
    if not message.from_user or not is_admin(message.from_user.id):
        return
    parts = (message.text or "").split(" ", 1)
    if len(parts) < 2 or not parts[1].strip().isdigit():
        await message.answer("Usage: /block <telegram_id>")
        return
    ok = await set_user_blocked(int(parts[1].strip()), True)
    await message.answer("User blocked." if ok else "User not found.")


@router.message(Command("unblock"))
async def cmd_unblock(message: Message) -> None:
    if not message.from_user or not is_admin(message.from_user.id):
        return
    parts = (message.text or "").split(" ", 1)
    if len(parts) < 2 or not parts[1].strip().isdigit():
        await message.answer("Usage: /unblock <telegram_id>")
        return
    ok = await set_user_blocked(int(parts[1].strip()), False)
    await message.answer("User unblocked." if ok else "User not found.")


@router.message(Command("set_limit"))
async def cmd_set_limit(message: Message) -> None:
    if not message.from_user or not is_admin(message.from_user.id):
        return
    parts = (message.text or "").split(" ", 1)
    if len(parts) < 2 or not parts[1].strip().isdigit():
        await message.answer("Usage: /set_limit <number>")
        return
    val = max(1, min(10000, int(parts[1].strip())))
    await set_admin_setting("daily_user_limit", str(val))
    await message.answer(f"Daily translation limit updated to {val} per user.")
