"""Image OCR translation handler supporting screenshots, photos, and document captures."""

from __future__ import annotations

import uuid

from aiogram import Bot, F, Router
from aiogram.enums import ChatAction
from aiogram.types import Message

from config import config
from database.queries import (
    check_and_increment_usage,
    get_or_create_user,
    save_translation,
)
from keyboards.inline import translation_actions_keyboard
from services.languages import get_language
from services.ocr import ocr_service
from services.translator import translator_service
from utils.helpers import escape_html, t
from utils.logger import setup_logger

router = Router()
logger = setup_logger("polyglot.handlers.image")


@router.message(F.photo)
async def handle_image(message: Message, bot: Bot) -> None:
    if not message.from_user or not message.photo:
        return
    user, settings = await get_or_create_user(
        message.from_user.id,
        message.from_user.username,
        message.from_user.first_name,
    )
    if user.is_blocked:
        await message.answer(t(settings.interface_lang, "blocked_msg"))
        return

    allowed, _, limit = await check_and_increment_usage(user.id, "image")
    if not allowed:
        await message.answer(t(settings.interface_lang, "daily_limit_reached", limit=limit))
        return

    status_msg = await message.answer(t(settings.interface_lang, "processing_image"))
    await bot.send_chat_action(message.chat.id, ChatAction.TYPING)

    img_path = config.temp_dir / f"img_{uuid.uuid4().hex}.jpg"
    try:
        largest_photo = message.photo[-1]
        tg_file = await bot.get_file(largest_photo.file_id)
        if not tg_file.file_path:
            raise RuntimeError("Could not resolve image file path.")
        await bot.download_file(tg_file.file_path, destination=img_path)

        extracted = await ocr_service.extract_text(img_path)
        if not extracted.strip():
            await status_msg.edit_text(t(settings.interface_lang, "image_no_text"))
            return

        res = await translator_service.translate(extracted, target_lang=settings.target_lang)
        saved = await save_translation(
            user_id=user.id,
            translation_type="image",
            source_lang=res.source_lang,
            target_lang=res.target_lang,
            original_text=res.original_text,
            translated_text=res.translated_text,
            confidence=res.confidence,
        )

        src = get_language(res.source_lang)
        tgt = get_language(res.target_lang)
        header = t(
            settings.interface_lang,
            "detected_text_header",
            src_flag=src.flag,
            src_lang=src.name,
            tgt_flag=tgt.flag,
            tgt_lang=tgt.name,
        )
        reply = (
            f"{header}\n\n"
            f"{t(settings.interface_lang, 'extracted_text')}\n{escape_html(extracted[:1400])}\n\n"
            f"{t(settings.interface_lang, 'translation_label', tgt_lang=tgt.name)}\n<b>{escape_html(res.translated_text[:2000])}</b>"
        )
        await status_msg.edit_text(
            reply,
            reply_markup=translation_actions_keyboard(saved.id, settings.interface_lang),
        )
    except Exception as exc:
        logger.error("Image OCR translation failed: %s", exc)
        await status_msg.edit_text(t(settings.interface_lang, "error_generic"))
    finally:
        img_path.unlink(missing_ok=True)
