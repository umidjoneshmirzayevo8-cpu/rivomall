"""Configuration loader for RivoMall Telegram Bot."""
from dataclasses import dataclass
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class BotConfig:
    bot_token: str
    backend_api_url: str
    bot_api_secret: str
    web_store_url: str


def load_config() -> BotConfig:
    return BotConfig(
        bot_token=os.getenv("TELEGRAM_BOT_TOKEN", "").strip(),
        backend_api_url=os.getenv(
            "BACKEND_API_URL", "http://127.0.0.1:8000/api/v1"
        ).rstrip("/"),
        bot_api_secret=os.getenv("BOT_API_SECRET", "").strip(),
        web_store_url=os.getenv("WEB_STORE_URL", "http://127.0.0.1:8000").rstrip("/"),
    )
