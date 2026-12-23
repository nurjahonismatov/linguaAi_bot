"""Per-user rate limiting middleware for aiogram 3.x."""

from __future__ import annotations

import time
from typing import Any, Awaitable, Callable, Dict

from aiogram import BaseMiddleware
from aiogram.types import CallbackQuery, Message, TelegramObject


class ThrottlingMiddleware(BaseMiddleware):
    """Prevents rapid-fire duplicate requests from overwhelming external APIs."""

    def __init__(self, rate_limit_seconds: float = 1.2) -> None:
        self.rate_limit_seconds = max(0.3, rate_limit_seconds)
        self._last_seen: Dict[int, float] = {}

    async def __call__(
        self,
        handler: Callable[[TelegramObject, Dict[str, Any]], Awaitable[Any]],
        event: TelegramObject,
        data: Dict[str, Any],
    ) -> Any:
        user = data.get("event_from_user")
        if user is None:
            return await handler(event, data)

        # Allow slash commands immediately
        if isinstance(event, Message) and event.text and event.text.startswith("/"):
            return await handler(event, data)

        now = time.monotonic()
        last = self._last_seen.get(user.id, 0.0)
        if now - last < self.rate_limit_seconds:
            if isinstance(event, CallbackQuery):
                await event.answer("Please wait a moment...", show_alert=False)
                return None
            if isinstance(event, Message):
                await event.answer("Please wait a moment before sending another request.")
                return None

        self._last_seen[user.id] = now
        return await handler(event, data)
