"""Entrypoint for RivoMall Aiogram 3 Telegram Bot."""
import asyncio
import logging

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.types import BotCommand

from config import load_config
from handlers import get_root_router
from middlewares.auth import APIClientMiddleware
from services.api_client import RivoMallAPIClient

logging.basicConfig(
    level=logging.INFO,
    format="[%(asctime)s] %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


async def main() -> None:
    cfg = load_config()
    if not cfg.bot_token:
        raise RuntimeError(
            "TELEGRAM_BOT_TOKEN .env faylida ko‘rsatilmagan!"
        )

    bot = Bot(
        token=cfg.bot_token,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML),
    )
    dp = Dispatcher()

    api_client = RivoMallAPIClient(
        base_url=cfg.backend_api_url,
        bot_secret=cfg.bot_api_secret,
    )
    dp.update.middleware(APIClientMiddleware(api=api_client, web_url=cfg.web_store_url))
    dp.include_router(get_root_router())

    await bot.set_my_commands(
        [
            BotCommand(command="start", description="Botni boshlash / Ro‘yxatdan o‘tish"),
            BotCommand(command="catalog", description="Katalog va mahsulotlar"),
            BotCommand(command="cart", description="Savatni ko‘rish"),
            BotCommand(command="orders", description="Buyurtmalarim"),
            BotCommand(command="profile", description="Profilim"),
            BotCommand(command="support", description="Aloqa va qo‘llab-quvvatlash"),
        ]
    )

    logger.info("RivoMall Telegram Bot ishga tushmoqda...")
    try:
        await dp.start_polling(bot)
    finally:
        await api_client.close()
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
