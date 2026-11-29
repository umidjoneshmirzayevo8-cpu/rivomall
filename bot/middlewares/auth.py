"""Middleware injecting APIClient and Telegram session context."""
from typing import Any, Awaitable, Callable, Dict

from aiogram import BaseMiddleware
from aiogram.types import TelegramObject, Update

from services.api_client import RivoMallAPIClient


def _extract_tg_user(event: TelegramObject):
    """Extract the User object from an Aiogram Update or concrete event."""
    if isinstance(event, Update):
        for payload in (
            event.message,
            event.edited_message,
            event.callback_query,
            event.my_chat_member,
        ):
            if payload and getattr(payload, "from_user", None):
                return payload.from_user
        return None
    return getattr(event, "from_user", None)


class APIClientMiddleware(BaseMiddleware):
    """Provide shared RivoMallAPIClient and config to every bot handler."""

    def __init__(self, api: RivoMallAPIClient, web_url: str) -> None:
        self.api = api
        self.web_url = web_url

    async def __call__(
        self,
        handler: Callable[[TelegramObject, Dict[str, Any]], Awaitable[Any]],
        event: TelegramObject,
        data: Dict[str, Any],
    ) -> Any:
        data["api"] = self.api
        data["web_url"] = self.web_url
        tg_user = _extract_tg_user(event)
        if tg_user and not tg_user.is_bot:
            full_name = f"{tg_user.first_name or ''} {tg_user.last_name or ''}".strip()
            await self.api.record_contact(tg_user.id, tg_user.username or "", full_name)
        return await handler(event, data)
