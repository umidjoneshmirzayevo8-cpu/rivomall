"""Start, registration, profile, support, and website link handlers."""
from aiogram import F, Router
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.types import Message

from keyboards.default import (
    BTN_CANCEL,
    BTN_PROFILE,
    BTN_SUPPORT,
    BTN_WEBSITE,
    cancel_kb,
    contact_request_kb,
    main_menu_kb,
)
from services.api_client import APIError, RivoMallAPIClient
from states import RegistrationStates

router = Router()


@router.message(F.text == BTN_CANCEL)
async def cancel_any_state(message: Message, state: FSMContext, web_url: str) -> None:
    await state.clear()
    await message.answer(
        "Amal bekor qilindi. Asosiy menyu:",
        reply_markup=main_menu_kb(web_url),
    )


@router.message(CommandStart())
async def cmd_start(
    message: Message, state: FSMContext, api: RivoMallAPIClient, web_url: str
) -> None:
    await state.clear()
    tg_user = message.from_user
    if not tg_user:
        return

    session = await api.get_session(tg_user.id)
    if session:
        user = session["user"]
        await message.answer(
            f"👋 Xush kelibsiz, <b>{user['full_name']}</b>!\n\n"
            f"Sizning hisobingiz veb-sayt bilan ulangan.\n"
            f"🆔 Telegram ID: <code>{tg_user.id}</code>\n"
            f"📞 Telefon: <code>{user['phone_number']}</code>",
            reply_markup=main_menu_kb(web_url),
            parse_mode="HTML",
        )
        return

    await state.set_state(RegistrationStates.waiting_for_phone)
    await message.answer(
        "👋 <b>RivoMall online do‘koniga xush kelibsiz!</b>\n\n"
        "Buyurtma berish va veb-saytdagi hisobingiz bilan bog‘lanish uchun "
        "iltimos telefon raqamingizni ulashing yoki yozib yuboring (masalan: +998901234567):",
        reply_markup=contact_request_kb(),
        parse_mode="HTML",
    )


@router.message(RegistrationStates.waiting_for_phone)
async def process_phone(
    message: Message, state: FSMContext, api: RivoMallAPIClient, web_url: str
) -> None:
    phone = (
        message.contact.phone_number
        if message.contact
        else (message.text or "").strip()
    )
    if not phone:
        await message.answer("Iltimos telefon raqamingizni yuboring.")
        return

    await state.update_data(phone_number=phone)
    tg_user = message.from_user
    suggested_name = (
        f"{tg_user.first_name or ''} {tg_user.last_name or ''}".strip()
        if tg_user
        else ""
    )
    await state.set_state(RegistrationStates.waiting_for_full_name)
    await message.answer(
        f"Ism-familiyangizni kiriting"
        + (f" (yoki <b>{suggested_name}</b> ni tasdiqlang):" if suggested_name else ":"),
        reply_markup=cancel_kb(),
        parse_mode="HTML",
    )


@router.message(RegistrationStates.waiting_for_full_name)
async def process_full_name(
    message: Message, state: FSMContext, api: RivoMallAPIClient, web_url: str
) -> None:
    full_name = (message.text or "").strip()
    if len(full_name) < 2:
        await message.answer("Iltimos to‘liq ism-familiyangizni kiriting:")
        return

    data = await state.get_data()
    tg_user = message.from_user
    if not tg_user:
        return

    try:
        res = await api.sync_user(
            phone_number=data["phone_number"],
            full_name=full_name,
            telegram_id=tg_user.id,
            telegram_username=tg_user.username or "",
            default_address="",
        )
        await state.clear()
        user = res["user"]
        await message.answer(
            f"✅ <b>Ro‘yxatdan o‘tish muvaffaqiyatli yakunlandi!</b>\n\n"
            f"👤 Ism: <b>{user['full_name']}</b>\n"
            f"📞 Telefon: <code>{user['phone_number']}</code>\n\n"
            f"Endi bemalol katalogdan mahsulot tanlab buyurtma berishingiz mumkin.",
            reply_markup=main_menu_kb(web_url),
            parse_mode="HTML",
        )
    except APIError as err:
        await message.answer(
            f"⚠️ Xatolik: {err.message}\nIltimos /start buyrug‘ini qaytadan bosing.",
            reply_markup=main_menu_kb(web_url),
        )
        await state.clear()


@router.message(F.text == BTN_PROFILE)
@router.message(Command("profile"))
async def show_profile(
    message: Message, api: RivoMallAPIClient, web_url: str
) -> None:
    tg_user = message.from_user
    if not tg_user:
        return
    session = await api.get_session(tg_user.id)
    if not session:
        await message.answer("Avval /start buyrug‘i orqali ro‘yxatdan o‘ting.")
        return
    user = session["user"]
    profile = user.get("customer_profile") or {}
    await message.answer(
        f"👤 <b>Mening profilim</b>\n\n"
        f"Ism: <b>{user['full_name']}</b>\n"
        f"Telefon: <code>{user['phone_number']}</code>\n"
        f"Telegram ID: <code>{user.get('telegram_id')}</code>\n"
        f"Username: @{user.get('telegram_username') or 'yo‘q'}\n"
        f"Manzil: {profile.get('default_address') or 'Kiritilmagan'}",
        reply_markup=main_menu_kb(web_url),
        parse_mode="HTML",
    )


@router.message(F.text == BTN_SUPPORT)
@router.message(Command("support"))
async def show_support(message: Message, api: RivoMallAPIClient) -> None:
    try:
        settings_data = await api.get_public_settings()
    except APIError:
        settings_data = {}

    await message.answer(
        f"📞 <b>{settings_data.get('store_name', 'RivoMall')} Qo‘llab-quvvatlash</b>\n\n"
        f"📱 Telefon: <code>{settings_data.get('support_phone', '+998901234567')}</code>\n"
        f"💬 Telegram: {settings_data.get('telegram_support_username', '@rivomall_support')}\n"
        f"🕒 Ish vaqti: {settings_data.get('working_hours', '09:00 - 22:00')}\n"
        f"📍 Manzil: {settings_data.get('address', 'Toshkent sh.')}",
        parse_mode="HTML",
    )


@router.message(F.text == BTN_WEBSITE)
async def open_website(message: Message, web_url: str) -> None:
    await message.answer(
        f"🌐 <b>RivoMall Veb-sayti:</b>\n{web_url}\n\n"
        "Veb-sayt va bot bitta hisob va yagona bazada ishlaydi!",
        parse_mode="HTML",
    )
