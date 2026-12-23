"""Text translation handler with automatic source detection and inline action callbacks."""

from __future__ import annotations

import uuid

from aiogram import Bot, F, Router
from aiogram.enums import ChatAction
from aiogram.types import CallbackQuery, FSInputFile, Message

from config import config
from database.queries import (
    check_and_increment_usage,
    get_or_create_user,
    get_translation_by_id,
    save_translation,
)
from keyboards.inline import translation_actions_keyboard
from services.languages import get_language
from services.text_to_speech import tts_service
from services.translator import translator_service
from utils.helpers import escape_html, split_text_chunks, t
from utils.logger import setup_logger

router = Router()
logger = setup_logger("polyglot.handlers.text")


@router.callback_query(F.data.startswith("tts:"))
async def cb_listen_tts(callback: CallbackQuery, bot: Bot) -> None:
    if not callback.from_user or not callback.message:
        return
    user, settings = await get_or_create_user(callback.from_user.id)
    history_id = int((callback.data or "tts:0").split(":")[1])
    record = await get_translation_by_id(history_id, user.id)
    if not record:
        await callback.answer("Translation not found.", show_alert=True)
        return

    lang = get_language(record.target_lang)
    await callback.answer("Generating audio...")
    await bot.send_chat_action(callback.message.chat.id, ChatAction.RECORD_VOICE)

    out_path = config.temp_dir / f"tts_{uuid.uuid4().hex}.mp3"
    try:
        await tts_service.synthesize(record.translated_text, record.target_lang, out_path)
        await check_and_increment_usage(user.id, "tts")
        await callback.message.answer_audio(
            FSInputFile(out_path),
            caption=f"🔊 {lang.flag} {lang.name}",
        )
    except NotImplementedError:
        await callback.message.answer(t(settings.interface_lang, "tts_unsupported", lang=lang.name))
    except Exception as exc:
        logger.error("TTS failed: %s", exc)
        await callback.message.answer(t(settings.interface_lang, "tts_failed"))
    finally:
        out_path.unlink(missing_ok=True)


@router.callback_query(F.data.startswith("copy:"))
async def cb_copy_text(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    user, _ = await get_or_create_user(callback.from_user.id)
    history_id = int((callback.data or "copy:0").split(":")[1])
    record = await get_translation_by_id(history_id, user.id)
    if not record:
        await callback.answer("Translation not found.", show_alert=True)
        return
    await callback.message.answer(f"<code>{escape_html(record.translated_text[:3800])}</code>")
    await callback.answer("Tap text to copy.")


@router.callback_query(F.data.startswith("again:"))
async def cb_translate_again(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    user, settings = await get_or_create_user(callback.from_user.id)
    history_id = int((callback.data or "again:0").split(":")[1])
    record = await get_translation_by_id(history_id, user.id)
    if not record:
        await callback.answer("Translation not found.", show_alert=True)
        return

    try:
        res = await translator_service.translate(record.original_text, target_lang=settings.target_lang)
        saved = await save_translation(
            user_id=user.id,
            translation_type=record.translation_type,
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
        body = f"{header}\n\n<b>{escape_html(res.translated_text)}</b>"
        await callback.message.answer(body, reply_markup=translation_actions_keyboard(saved.id, settings.interface_lang))
        await callback.answer("Translated again.")
    except Exception as exc:
        logger.error("Retranslate failed: %s", exc)
        await callback.answer(t(settings.interface_lang, "error_generic"), show_alert=True)


@router.message(F.text & ~F.text.startswith("/"))
async def handle_text_message(message: Message, bot: Bot) -> None:
    if not message.from_user or not message.text:
        return
    user, settings = await get_or_create_user(
        message.from_user.id,
        message.from_user.username,
        message.from_user.first_name,
    )
    if user.is_blocked:
        await message.answer(t(settings.interface_lang, "blocked_msg"))
        return

    text = message.text.strip()
    if not text:
        return

    allowed, _, limit = await check_and_increment_usage(user.id, "text")
    if not allowed:
        await message.answer(t(settings.interface_lang, "daily_limit_reached", limit=limit))
        return

    await bot.send_chat_action(message.chat.id, ChatAction.TYPING)
    try:
        res = await translator_service.translate(text, target_lang=settings.target_lang)
        saved = await save_translation(
            user_id=user.id,
            translation_type="text",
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
        if res.is_uncertain:
            header += t(settings.interface_lang, "uncertain_note", conf=int(res.confidence * 100))

        full_reply = (
            f"{header}\n\n"
            f"Original text:\n{escape_html(res.original_text)}\n\n"
            f"Translation:\n<b>{escape_html(res.translated_text)}</b>"
        )
        chunks = split_text_chunks(full_reply, max_chars=3900)
        for i, chunk in enumerate(chunks):
            markup = translation_actions_keyboard(saved.id, settings.interface_lang) if i == len(chunks) - 1 else None
            await message.answer(chunk, reply_markup=markup)

        if settings.auto_tts:
            tts_path = config.temp_dir / f"tts_{uuid.uuid4().hex}.mp3"
            try:
                await tts_service.synthesize(res.translated_text, res.target_lang, tts_path)
                await message.answer_audio(FSInputFile(tts_path))
            except Exception:
                pass
            finally:
                tts_path.unlink(missing_ok=True)
    except Exception as exc:
        logger.error("Text translation failed: %s", exc)
        await message.answer(t(settings.interface_lang, "error_generic"))
