"""Reply keyboards for RivoMall Telegram Bot."""
from aiogram.types import KeyboardButton, ReplyKeyboardMarkup, WebAppInfo

BTN_CATALOG = "🛍 Katalog"
BTN_CART = "🛒 Savat"
BTN_ORDERS = "📦 Buyurtmalarim"
BTN_PROFILE = "👤 Profilim"
BTN_SUPPORT = "📞 Bog‘lanish"
BTN_WEBSITE = "🌐 Saytni ochish"
BTN_CANCEL = "❌ Bekor qilish"
BTN_SKIP = "⏭ O‘tkazib yuborish"


def main_menu_kb(web_url: str = "") -> ReplyKeyboardMarkup:
    rows = [
        [KeyboardButton(text=BTN_CATALOG), KeyboardButton(text=BTN_CART)],
        [KeyboardButton(text=BTN_ORDERS), KeyboardButton(text=BTN_PROFILE)],
        [KeyboardButton(text=BTN_SUPPORT), KeyboardButton(text=BTN_WEBSITE)],
    ]
    return ReplyKeyboardMarkup(keyboard=rows, resize_keyboard=True)


def contact_request_kb() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text="📱 Telefon raqamni ulashish", request_contact=True)],
            [KeyboardButton(text=BTN_CANCEL)],
        ],
        resize_keyboard=True,
        one_time_keyboard=True,
    )


def skip_or_cancel_kb() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_SKIP)],
            [KeyboardButton(text=BTN_CANCEL)],
        ],
        resize_keyboard=True,
        one_time_keyboard=True,
    )


def cancel_kb() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(text=BTN_CANCEL)]],
        resize_keyboard=True,
        one_time_keyboard=True,
    )
