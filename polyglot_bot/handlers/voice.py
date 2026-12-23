"""Advanced voice and audio translation handler with automatic spoken language detection."""

from __future__ import annotations

import uuid
from pathlib import Path

from aiogram import Bot, F, Router
from aiogram.enums import ChatAction
from aiogram.types import FSInputFile, Message

from config import config
from database.queries import (
    check_and_increment_usage,
    get_or_create_user,
    save_translation,
)
from keyboards.inline import translation_actions_keyboard
from services.audio_processor import convert_to_wav_16k
from services.languages import get_language
from services.speech_recognition import stt_service
from services.text_to_speech import tts_service
from services.translator import translator_service
from utils.helpers import escape_html, t
from utils.logger import setup_logger
from utils.validators import is_valid_audio

router = Router()
logger = setup_logger("polyglot.handlers.voice")


@router.message(F.voice | F.audio)
async def handle_voice_or_audio(message: Message, bot: Bot) -> None:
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

    media = message.voice or message.audio
    assert media is not None
    file_name = getattr(media, "file_name", None) or "voice.oga"
    valid, reason = is_valid_audio(file_name, media.file_size)
    if not valid:
        await message.answer(reason)
        return

    allowed, _, limit = await check_and_increment_usage(user.id, "voice")
    if not allowed:
        await message.answer(t(settings.interface_lang, "daily_limit_reached", limit=limit))
        return

    status_msg = await message.answer(t(settings.interface_lang, "processing_voice"))
    await bot.send_chat_action(message.chat.id, ChatAction.TYPING)

    uid = uuid.uuid4().hex
    ext = Path(file_name).suffix.lower() or ".oga"
    raw_path = config.temp_dir / f"voice_{uid}{ext}"
    wav_path = config.temp_dir / f"voice_{uid}.wav"

    try:
        # STEP 1: Download audio from Telegram
        tg_file = await bot.get_file(media.file_id)
        if not tg_file.file_path:
            raise RuntimeError("Telegram returned an empty file path.")
        await bot.download_file(tg_file.file_path, destination=raw_path)

        # STEP 2: Convert to 16kHz mono WAV via FFmpeg
        try:
            audio_for_stt = await convert_to_wav_16k(raw_path, wav_path)
        except Exception:
            audio_for_stt = raw_path

        # STEP 3–5: Transcribe & automatically identify spoken language (never forced to target language)
        stt_result = await stt_service.transcribe(audio_for_stt)
        if not stt_result.text.strip():
            await status_msg.edit_text(t(settings.interface_lang, "voice_failed"))
            return

        # STEP 6: Translate recognized speech into the user's saved target language
        translation = await translator_service.translate(
            stt_result.text,
            target_lang=settings.target_lang,
            source_lang=stt_result.detected_lang,
        )

        saved = await save_translation(
            user_id=user.id,
            translation_type="voice",
            source_lang=stt_result.detected_lang,
            target_lang=translation.target_lang,
            original_text=stt_result.text,
            translated_text=translation.translated_text,
            confidence=stt_result.confidence,
            file_name=file_name,
        )

        src = get_language(stt_result.detected_lang)
        tgt = get_language(translation.target_lang)

        header = t(settings.interface_lang, "detected_voice_header", src_lang=src.name, src_flag=src.flag)
        if stt_result.is_uncertain:
            header += t(settings.interface_lang, "uncertain_note", conf=int(stt_result.confidence * 100))

        # STEP 7: Send structured result with Listen, Copy, Save, Translate Again, Change Language buttons
        reply = (
            f"{header}\n\n"
            f"{t(settings.interface_lang, 'recognized_speech')}\n"
            f"\"{escape_html(stt_result.text)}\"\n\n"
            f"{t(settings.interface_lang, 'translation_label', tgt_lang=tgt.name)}\n"
            f"<b>\"{escape_html(translation.translated_text)}\"</b>"
        )
        await status_msg.edit_text(
            reply,
            reply_markup=translation_actions_keyboard(saved.id, settings.interface_lang),
        )

        if settings.auto_tts:
            tts_path = config.temp_dir / f"vtts_{uid}.mp3"
            try:
                await tts_service.synthesize(translation.translated_text, translation.target_lang, tts_path)
                await message.answer_audio(FSInputFile(tts_path), caption=f"🔊 {tgt.flag} {tgt.name}")
            except Exception as tts_exc:
                logger.warning("Auto TTS skipped: %s", tts_exc)
            finally:
                tts_path.unlink(missing_ok=True)

    except Exception as exc:
        logger.error("Voice translation pipeline failed: %s", exc)
        await status_msg.edit_text(t(settings.interface_lang, "voice_failed"))
    finally:
        raw_path.unlink(missing_ok=True)
        wav_path.unlink(missing_ok=True)
