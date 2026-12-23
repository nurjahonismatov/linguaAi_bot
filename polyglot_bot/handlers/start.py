"""Start, help, and main menu button handlers."""

from __future__ import annotations

from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.types import Message

from config import config
from database.queries import get_or_create_user
from keyboards.main_menu import main_menu_keyboard
from services.languages import get_language
from utils.helpers import all_menu_labels, t

router = Router()


@router.message(CommandStart())
async def cmd_start(message: Message) -> None:
    if not message.from_user:
        return
    user, settings = await get_or_create_user(
        message.from_user.id,
        message.from_user.username,
        message.from_user.first_name,
    )
    if user.is_blocked:
        await message.answer(t(settings.interface_lang, "blocked_msg"))
        return

    target = get_language(settings.target_lang)
    await message.answer(
        t(settings.interface_lang, "welcome", flag=target.flag, lang=target.name),
        reply_markup=main_menu_keyboard(settings.interface_lang),
    )


@router.message(Command("help"))
@router.message(F.text.in_(all_menu_labels("menu_help")))
async def cmd_help(message: Message) -> None:
    if not message.from_user:
        return
    _, settings = await get_or_create_user(message.from_user.id)
    await message.answer(t(settings.interface_lang, "help_text"), reply_markup=main_menu_keyboard(settings.interface_lang))


@router.message(F.text.in_(all_menu_labels("menu_text")))
async def prompt_text(message: Message) -> None:
    if not message.from_user:
        return
    _, settings = await get_or_create_user(message.from_user.id)
    target = get_language(settings.target_lang)
    await message.answer(t(settings.interface_lang, "prompt_text", flag=target.flag, lang=target.name))


@router.message(F.text.in_(all_menu_labels("menu_voice")))
async def prompt_voice(message: Message) -> None:
    if not message.from_user:
        return
    _, settings = await get_or_create_user(message.from_user.id)
    target = get_language(settings.target_lang)
    await message.answer(t(settings.interface_lang, "prompt_voice", flag=target.flag, lang=target.name))


@router.message(F.text.in_(all_menu_labels("menu_image")))
async def prompt_image(message: Message) -> None:
    if not message.from_user:
        return
    _, settings = await get_or_create_user(message.from_user.id)
    target = get_language(settings.target_lang)
    await message.answer(t(settings.interface_lang, "prompt_image", flag=target.flag, lang=target.name))


@router.message(F.text.in_(all_menu_labels("menu_doc")))
async def prompt_doc(message: Message) -> None:
    if not message.from_user:
        return
    _, settings = await get_or_create_user(message.from_user.id)
    await message.answer(t(settings.interface_lang, "prompt_doc", max_mb=config.max_file_size_mb))
