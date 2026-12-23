"""Language selection handler with pagination, search FSM, and DB persistence."""

from __future__ import annotations

from aiogram import F, Router
from aiogram.filters import Command
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import CallbackQuery, Message

from database.queries import get_or_create_user, update_user_settings
from keyboards.languages import (
    build_language_keyboard,
    build_language_search_results,
    total_language_pages,
)
from keyboards.main_menu import main_menu_keyboard
from services.languages import get_language, is_supported_code, search_languages
from utils.helpers import all_menu_labels, escape_html, t

router = Router()


class LanguageSearchState(StatesGroup):
    waiting_query = State()


@router.message(Command("lang"))
@router.message(F.text.in_(all_menu_labels("menu_lang")))
async def cmd_select_language(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    _, settings = await get_or_create_user(message.from_user.id)
    current = get_language(settings.target_lang)
    await message.answer(
        t(
            settings.interface_lang,
            "select_lang",
            page=1,
            total=total_language_pages(),
            flag=current.flag,
            lang=current.name,
        ),
        reply_markup=build_language_keyboard(1, settings.target_lang, settings.interface_lang),
    )


@router.callback_query(F.data.startswith("langpage:"))
async def cb_lang_page(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    page = int((callback.data or "langpage:1").split(":")[1])
    _, settings = await get_or_create_user(callback.from_user.id)
    current = get_language(settings.target_lang)
    await callback.message.edit_text(
        t(
            settings.interface_lang,
            "select_lang",
            page=page,
            total=total_language_pages(),
            flag=current.flag,
            lang=current.name,
        ),
        reply_markup=build_language_keyboard(page, settings.target_lang, settings.interface_lang),
    )
    await callback.answer()


@router.callback_query(F.data == "langsearch")
async def cb_lang_search(callback: CallbackQuery, state: FSMContext) -> None:
    if not callback.from_user or not callback.message:
        return
    _, settings = await get_or_create_user(callback.from_user.id)
    await state.set_state(LanguageSearchState.waiting_query)
    await callback.message.answer(t(settings.interface_lang, "search_lang_prompt"))
    await callback.answer()


@router.message(LanguageSearchState.waiting_query)
async def handle_lang_search_query(message: Message, state: FSMContext) -> None:
    if not message.from_user or not message.text:
        return
    _, settings = await get_or_create_user(message.from_user.id)
    query = message.text.strip()
    if query == "/cancel":
        await state.clear()
        await message.answer("Cancelled.", reply_markup=main_menu_keyboard(settings.interface_lang))
        return

    matches = search_languages(query)
    if not matches:
        await message.answer(t(settings.interface_lang, "search_lang_empty", query=escape_html(query)))
        return

    await state.clear()
    await message.answer(
        f"Found {len(matches)} language(s):",
        reply_markup=build_language_search_results(matches, settings.target_lang),
    )


@router.callback_query(F.data.startswith("setlang:"))
async def cb_set_language(callback: CallbackQuery, state: FSMContext) -> None:
    if not callback.from_user or not callback.message:
        return
    await state.clear()
    code = (callback.data or "").split(":", 1)[1]
    if not is_supported_code(code):
        await callback.answer("Unsupported language.", show_alert=True)
        return

    settings = await update_user_settings(callback.from_user.id, target_lang=code)
    lang = get_language(code)
    await callback.message.answer(
        t(settings.interface_lang, "lang_updated", flag=lang.flag, lang=lang.name),
        reply_markup=main_menu_keyboard(settings.interface_lang),
    )
    await callback.answer(f"{lang.flag} {lang.name}")
