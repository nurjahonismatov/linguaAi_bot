"""Parameterized asynchronous database queries for POLYGLOT."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import selectinload

from config import config
from database.database import AsyncSessionLocal
from database.models import (
    AdminSettings,
    Favorite,
    TranslationHistory,
    UsageStatistics,
    User,
    UserSettings,
)


def _today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


async def get_or_create_user(
    telegram_id: int,
    username: str | None = None,
    first_name: str | None = None,
) -> tuple[User, UserSettings]:
    async with AsyncSessionLocal() as session:
        stmt = (
            select(User)
            .options(selectinload(User.settings))
            .where(User.telegram_id == telegram_id)
        )
        result = await session.execute(stmt)
        user = result.scalar_one_or_none()

        if user is None:
            user = User(
                telegram_id=telegram_id,
                username=username,
                first_name=first_name,
            )
            session.add(user)
            await session.flush()

            settings = UserSettings(
                user_id=user.id,
                interface_lang="en",
                target_lang="en",
                auto_tts=False,
            )
            session.add(settings)
            await session.commit()
            return user, settings

        user.username = username or user.username
        user.first_name = first_name or user.first_name
        user.last_active_at = datetime.now(timezone.utc)
        if user.settings is None:
            settings = UserSettings(user_id=user.id, interface_lang="en", target_lang="en")
            session.add(settings)
            await session.commit()
            return user, settings

        await session.commit()
        return user, user.settings


async def update_user_settings(
    telegram_id: int,
    *,
    target_lang: str | None = None,
    interface_lang: str | None = None,
    auto_tts: bool | None = None,
) -> UserSettings:
    async with AsyncSessionLocal() as session:
        stmt = (
            select(UserSettings)
            .join(User)
            .where(User.telegram_id == telegram_id)
        )
        settings = (await session.execute(stmt)).scalar_one_or_none()
        if settings is None:
            _, settings = await get_or_create_user(telegram_id)
            return await update_user_settings(
                telegram_id,
                target_lang=target_lang,
                interface_lang=interface_lang,
                auto_tts=auto_tts,
            )

        if target_lang is not None:
            settings.target_lang = target_lang
        if interface_lang is not None:
            settings.interface_lang = interface_lang
        if auto_tts is not None:
            settings.auto_tts = auto_tts

        await session.commit()
        await session.refresh(settings)
        return settings


async def get_daily_limit() -> int:
    async with AsyncSessionLocal() as session:
        stmt = select(AdminSettings).where(AdminSettings.key == "daily_user_limit")
        row = (await session.execute(stmt)).scalar_one_or_none()
        if row and row.value.isdigit():
            return int(row.value)
        return config.daily_user_limit


async def set_admin_setting(key: str, value: str) -> None:
    async with AsyncSessionLocal() as session:
        stmt = select(AdminSettings).where(AdminSettings.key == key)
        row = (await session.execute(stmt)).scalar_one_or_none()
        if row is None:
            session.add(AdminSettings(key=key, value=value))
        else:
            row.value = value
        await session.commit()


async def check_and_increment_usage(user_id: int, kind: str) -> tuple[bool, int, int]:
    """Increment daily usage for kind in {text, voice, image, document, tts}."""
    today = _today_str()
    limit = await get_daily_limit()

    async with AsyncSessionLocal() as session:
        stmt = select(UsageStatistics).where(
            UsageStatistics.user_id == user_id,
            UsageStatistics.stat_date == today,
        )
        stat = (await session.execute(stmt)).scalar_one_or_none()
        if stat is None:
            stat = UsageStatistics(user_id=user_id, stat_date=today)
            session.add(stat)
            await session.flush()

        current_total = stat.total
        if kind != "tts" and current_total >= limit:
            return False, current_total, limit

        column_map = {
            "text": "text_count",
            "voice": "voice_count",
            "image": "image_count",
            "document": "document_count",
            "tts": "tts_count",
        }
        col = column_map.get(kind)
        if col:
            setattr(stat, col, getattr(stat, col) + 1)

        await session.commit()
        return True, stat.total, limit


async def get_today_usage(user_id: int) -> tuple[int, int]:
    today = _today_str()
    limit = await get_daily_limit()
    async with AsyncSessionLocal() as session:
        stmt = select(UsageStatistics).where(
            UsageStatistics.user_id == user_id,
            UsageStatistics.stat_date == today,
        )
        stat = (await session.execute(stmt)).scalar_one_or_none()
        return (stat.total if stat else 0), limit


async def save_translation(
    *,
    user_id: int,
    translation_type: str,
    source_lang: str,
    target_lang: str,
    original_text: str,
    translated_text: str,
    confidence: float = 1.0,
    file_name: str | None = None,
) -> TranslationHistory:
    async with AsyncSessionLocal() as session:
        record = TranslationHistory(
            user_id=user_id,
            translation_type=translation_type,
            source_lang=source_lang,
            target_lang=target_lang,
            confidence=confidence,
            original_text=original_text,
            translated_text=translated_text,
            file_name=file_name,
        )
        session.add(record)
        await session.commit()
        await session.refresh(record)
        return record


async def get_translation_by_id(history_id: int, user_id: int) -> TranslationHistory | None:
    async with AsyncSessionLocal() as session:
        stmt = select(TranslationHistory).where(
            TranslationHistory.id == history_id,
            TranslationHistory.user_id == user_id,
        )
        return (await session.execute(stmt)).scalar_one_or_none()


async def list_history(user_id: int, limit: int = 10, query: str | None = None) -> list[TranslationHistory]:
    async with AsyncSessionLocal() as session:
        stmt = (
            select(TranslationHistory)
            .where(TranslationHistory.user_id == user_id)
            .order_by(TranslationHistory.created_at.desc())
            .limit(limit)
        )
        if query:
            pattern = f"%{query.strip()}%"
            stmt = stmt.where(
                or_(
                    TranslationHistory.original_text.ilike(pattern),
                    TranslationHistory.translated_text.ilike(pattern),
                )
            )
        return list((await session.execute(stmt)).scalars().all())


async def delete_history_entry(history_id: int, user_id: int) -> bool:
    async with AsyncSessionLocal() as session:
        stmt = delete(TranslationHistory).where(
            TranslationHistory.id == history_id,
            TranslationHistory.user_id == user_id,
        )
        result = await session.execute(stmt)
        await session.commit()
        return (result.rowcount or 0) > 0


async def clear_user_history(user_id: int) -> int:
    async with AsyncSessionLocal() as session:
        stmt = delete(TranslationHistory).where(TranslationHistory.user_id == user_id)
        result = await session.execute(stmt)
        await session.commit()
        return result.rowcount or 0


async def toggle_favorite(user_id: int, history_id: int) -> bool:
    """Toggle favorite state for a user's own translation record. Returns True if now saved."""
    async with AsyncSessionLocal() as session:
        owns_stmt = select(TranslationHistory.id).where(
            TranslationHistory.id == history_id,
            TranslationHistory.user_id == user_id,
        )
        if (await session.execute(owns_stmt)).scalar_one_or_none() is None:
            return False

        stmt = select(Favorite).where(
            Favorite.user_id == user_id,
            Favorite.history_id == history_id,
        )
        fav = (await session.execute(stmt)).scalar_one_or_none()
        if fav is None:
            session.add(Favorite(user_id=user_id, history_id=history_id))
            await session.commit()
            return True

        await session.delete(fav)
        await session.commit()
        return False


async def list_favorites(user_id: int, limit: int = 15) -> list[TranslationHistory]:
    async with AsyncSessionLocal() as session:
        stmt = (
            select(TranslationHistory)
            .join(Favorite, Favorite.history_id == TranslationHistory.id)
            .where(Favorite.user_id == user_id)
            .order_by(Favorite.created_at.desc())
            .limit(limit)
        )
        return list((await session.execute(stmt)).scalars().all())


async def get_admin_stats() -> dict[str, int]:
    today = _today_str()
    async with AsyncSessionLocal() as session:
        total_users = (await session.execute(select(func.count(User.id)))).scalar_one()
        active_users = (await session.execute(select(func.count(User.id)).where(User.is_blocked.is_(False)))).scalar_one()
        daily_users = (
            await session.execute(select(func.count(func.distinct(UsageStatistics.user_id))).where(UsageStatistics.stat_date == today))
        ).scalar_one()
        total_translations = (await session.execute(select(func.count(TranslationHistory.id)))).scalar_one()
        voice_count = (
            await session.execute(select(func.count(TranslationHistory.id)).where(TranslationHistory.translation_type == "voice"))
        ).scalar_one()
        image_count = (
            await session.execute(select(func.count(TranslationHistory.id)).where(TranslationHistory.translation_type == "image"))
        ).scalar_one()
        doc_count = (
            await session.execute(select(func.count(TranslationHistory.id)).where(TranslationHistory.translation_type == "document"))
        ).scalar_one()
        text_count = (
            await session.execute(select(func.count(TranslationHistory.id)).where(TranslationHistory.translation_type == "text"))
        ).scalar_one()

        return {
            "total_users": int(total_users or 0),
            "active_users": int(active_users or 0),
            "daily_users": int(daily_users or 0),
            "total_translations": int(total_translations or 0),
            "text_count": int(text_count or 0),
            "voice_count": int(voice_count or 0),
            "image_count": int(image_count or 0),
            "doc_count": int(doc_count or 0),
        }


async def search_users(query: str) -> list[User]:
    pattern = f"%{query.strip()}%"
    async with AsyncSessionLocal() as session:
        stmt = select(User).where(
            or_(
                User.username.ilike(pattern),
                User.first_name.ilike(pattern),
                User.telegram_id == (int(query.strip()) if query.strip().isdigit() else -1),
            )
        ).limit(20)
        return list((await session.execute(stmt)).scalars().all())


async def set_user_blocked(telegram_id: int, blocked: bool) -> bool:
    async with AsyncSessionLocal() as session:
        stmt = select(User).where(User.telegram_id == telegram_id)
        user = (await session.execute(stmt)).scalar_one_or_none()
        if user is None:
            return False
        user.is_blocked = blocked
        await session.commit()
        return True


async def list_all_user_telegram_ids() -> list[int]:
    async with AsyncSessionLocal() as session:
        stmt = select(User.telegram_id).where(User.is_blocked.is_(False))
        return [int(row) for row in (await session.execute(stmt)).scalars().all()]
