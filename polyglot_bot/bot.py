"""POLYGLOT — Production Multilingual Telegram Translator Bot (aiogram 3.x)."""

from __future__ import annotations

import asyncio
import sys

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.fsm.storage.memory import MemoryStorage

from config import config
from database.database import close_db, init_db
from handlers import (
    admin,
    document,
    favorites,
    history,
    image,
    languages,
    settings,
    start,
    text,
    voice,
)
from middlewares.throttling import ThrottlingMiddleware
from utils.logger import setup_logger

logger = setup_logger("polyglot")


async def on_startup() -> None:
    config.ensure_dirs()
    await init_db()
    logger.info("POLYGLOT database initialized.")
    logger.info(
        "Providers | translation=%s stt=%s ocr=%s tts=%s",
        config.translation_provider,
        config.stt_provider,
        config.ocr_provider,
        config.tts_provider,
    )


async def on_shutdown() -> None:
    await close_db()
    logger.info("POLYGLOT shutdown complete.")


def build_dispatcher() -> Dispatcher:
    dp = Dispatcher(storage=MemoryStorage())

    # Middlewares
    throttle = ThrottlingMiddleware(rate_limit_seconds=config.rate_limit_seconds)
    dp.message.middleware(throttle)
    dp.callback_query.middleware(throttle)

    # Routers (order matters: specific commands/media before catch-all text handler)
    dp.include_router(admin.router)
    dp.include_router(start.router)
    dp.include_router(languages.router)
    dp.include_router(history.router)
    dp.include_router(favorites.router)
    dp.include_router(settings.router)
    dp.include_router(voice.router)
    dp.include_router(image.router)
    dp.include_router(document.router)
    dp.include_router(text.router)

    dp.startup.register(on_startup)
    dp.shutdown.register(on_shutdown)
    return dp


async def main() -> None:
    if not config.bot_token or config.bot_token == "your_telegram_bot_token_here":
        logger.error("BOT_TOKEN is missing. Set BOT_TOKEN in .env (obtain from @BotFather).")
        sys.exit(1)

    bot = Bot(
        token=config.bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )
    dp = build_dispatcher()

    me = await bot.get_me()
    logger.info("Starting POLYGLOT as @%s (id=%s)", me.username, me.id)

    await bot.delete_webhook(drop_pending_updates=True)
    await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except (KeyboardInterrupt, SystemExit):
        logger.info("Bot stopped.")
