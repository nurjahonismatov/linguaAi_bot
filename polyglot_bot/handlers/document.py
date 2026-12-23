"""Document translation handler for PDF (including scanned OCR), DOCX, and TXT files."""

from __future__ import annotations

import uuid

from aiogram import Bot, F, Router
from aiogram.enums import ChatAction
from aiogram.types import FSInputFile, Message

from config import config
from database.queries import (
    check_and_increment_usage,
    get_or_create_user,
    save_translation,
)
from services.document_processor import process_document
from services.languages import get_language
from utils.helpers import t
from utils.logger import setup_logger
from utils.validators import is_valid_document, sanitize_filename

router = Router()
logger = setup_logger("polyglot.handlers.document")


@router.message(F.document)
async def handle_document(message: Message, bot: Bot) -> None:
    if not message.from_user or not message.document:
        return
    user, settings = await get_or_create_user(
        message.from_user.id,
        message.from_user.username,
        message.from_user.first_name,
    )
    if user.is_blocked:
        await message.answer(t(settings.interface_lang, "blocked_msg"))
        return

    doc = message.document
    valid, _ = is_valid_document(doc.file_name, doc.file_size)
    if not valid:
        await message.answer(t(settings.interface_lang, "doc_invalid", max_mb=config.max_file_size_mb))
        return

    allowed, _, limit = await check_and_increment_usage(user.id, "document")
    if not allowed:
        await message.answer(t(settings.interface_lang, "daily_limit_reached", limit=limit))
        return

    status_msg = await message.answer(t(settings.interface_lang, "processing_doc"))
    await bot.send_chat_action(message.chat.id, ChatAction.UPLOAD_DOCUMENT)

    safe_name = sanitize_filename(doc.file_name or "document.txt")
    input_path = config.temp_dir / f"{uuid.uuid4().hex}_{safe_name}"
    output_path = None

    try:
        tg_file = await bot.get_file(doc.file_id)
        if not tg_file.file_path:
            raise RuntimeError("Could not resolve Telegram document path.")
        await bot.download_file(tg_file.file_path, destination=input_path)

        result = await process_document(input_path, settings.target_lang, config.temp_dir)
        output_path = result.output_path

        await save_translation(
            user_id=user.id,
            translation_type="document",
            source_lang=result.translation.source_lang,
            target_lang=result.translation.target_lang,
            original_text=result.translation.original_text[:2500],
            translated_text=result.translation.translated_text[:2500],
            confidence=result.translation.confidence,
            file_name=safe_name,
        )

        src = get_language(result.translation.source_lang)
        tgt = get_language(result.translation.target_lang)
        caption = t(
            settings.interface_lang,
            "doc_done",
            src_flag=src.flag,
            src_lang=src.name,
            tgt_flag=tgt.flag,
            tgt_lang=tgt.name,
        )
        await message.answer_document(FSInputFile(output_path), caption=caption)
        await status_msg.delete()
    except Exception as exc:
        logger.error("Document translation failed: %s", exc)
        await status_msg.edit_text(t(settings.interface_lang, "error_generic"))
    finally:
        input_path.unlink(missing_ok=True)
        if output_path is not None:
            output_path.unlink(missing_ok=True)
