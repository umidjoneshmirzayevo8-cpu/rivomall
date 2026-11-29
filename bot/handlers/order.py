"""Guided checkout FSM flow supporting Cash and Card selection."""
from aiogram import F, Router
from aiogram.fsm.context import FSMContext
from aiogram.types import BufferedInputFile, CallbackQuery, Message
import httpx

from keyboards.default import BTN_SKIP, cancel_kb, main_menu_kb, skip_or_cancel_kb
from keyboards.inline import confirm_order_kb, payment_method_kb
from services.api_client import APIError, RivoMallAPIClient
from states import CheckoutStates

router = Router()


@router.callback_query(F.data == "checkout:cancel")
async def cb_checkout_cancel(
    callback: CallbackQuery, state: FSMContext, web_url: str
) -> None:
    await state.clear()
    if callback.message:
        await callback.message.answer(
            "Buyurtma berish bekor qilindi.",
            reply_markup=main_menu_kb(web_url),
        )
    await callback.answer()


@router.callback_query(F.data == "checkout:start")
async def cb_checkout_start(
    callback: CallbackQuery, state: FSMContext, api: RivoMallAPIClient
) -> None:
    try:
        cart = await api.get_cart(callback.from_user.id)
        if not cart.get("items"):
            await callback.answer("Savatingiz bo‘sh!", show_alert=True)
            return
        session = await api.get_session(callback.from_user.id)
    except APIError as err:
        await callback.answer(err.message, show_alert=True)
        return

    user = session["user"] if session else {}
    profile = user.get("customer_profile") or {}
    await state.update_data(
        customer_name=user.get("full_name", ""),
        customer_phone=user.get("phone_number", ""),
        delivery_address=profile.get("default_address", ""),
        cart_total=cart.get("estimated_total"),
    )
    await state.set_state(CheckoutStates.waiting_for_name)

    if callback.message:
        await callback.message.answer(
            f"👤 Qabul qiluvchining ismini kiriting\n"
            f"(Joriy ism: <b>{user.get('full_name', '')}</b> — o‘zgartirmaslik uchun 'O‘tkazib yuborish'ni bosing):",
            reply_markup=skip_or_cancel_kb(),
            parse_mode="HTML",
        )
    await callback.answer()


@router.message(CheckoutStates.waiting_for_name)
async def process_checkout_name(message: Message, state: FSMContext) -> None:
    text = (message.text or "").strip()
    data = await state.get_data()
    if text != BTN_SKIP and len(text) >= 2:
        await state.update_data(customer_name=text)

    await state.set_state(CheckoutStates.waiting_for_phone)
    await message.answer(
        f"📞 Aloqa telefon raqamingizni kiriting\n"
        f"(Joriy raqam: <code>{data.get('customer_phone', '')}</code>):",
        reply_markup=skip_or_cancel_kb(),
        parse_mode="HTML",
    )


@router.message(CheckoutStates.waiting_for_phone)
async def process_checkout_phone(message: Message, state: FSMContext) -> None:
    text = (message.text or "").strip()
    data = await state.get_data()
    if text != BTN_SKIP and text:
        await state.update_data(customer_phone=text)

    await state.set_state(CheckoutStates.waiting_for_address)
    saved_addr = data.get("delivery_address") or "Kiritilmagan"
    await message.answer(
        f"📍 Yetkazib berish manzilini kiriting\n"
        f"(Joriy manzil: <b>{saved_addr}</b>):",
        reply_markup=skip_or_cancel_kb() if data.get("delivery_address") else cancel_kb(),
        parse_mode="HTML",
    )


@router.message(CheckoutStates.waiting_for_address)
async def process_checkout_address(message: Message, state: FSMContext) -> None:
    text = (message.text or "").strip()
    data = await state.get_data()
    if text == BTN_SKIP:
        if not data.get("delivery_address"):
            await message.answer("Iltimos manzilni kiriting:")
            return
    elif len(text) < 5:
        await message.answer("Iltimos to‘liq manzilni kiriting:")
        return
    else:
        await state.update_data(delivery_address=text)

    await state.set_state(CheckoutStates.waiting_for_notes)
    await message.answer(
        "📝 Kuryer uchun qo‘shimcha izoh (domofon, pod'ezd va h.k.) kiriting yoki o‘tkazib yuboring:",
        reply_markup=skip_or_cancel_kb(),
    )


@router.message(CheckoutStates.waiting_for_notes)
async def process_checkout_notes(message: Message, state: FSMContext) -> None:
    text = (message.text or "").strip()
    notes = "" if text == BTN_SKIP else text
    await state.update_data(notes=notes)
    await state.set_state(CheckoutStates.waiting_for_payment_method)
    await message.answer(
        "💳 To‘lov usulini tanlang:",
        reply_markup=payment_method_kb(),
    )


@router.callback_query(CheckoutStates.waiting_for_payment_method, F.data.startswith("pay:"))
async def cb_select_payment(callback: CallbackQuery, state: FSMContext) -> None:
    method = callback.data.split(":", 1)[1]
    await state.update_data(payment_method=method)
    data = await state.get_data()
    await state.set_state(CheckoutStates.waiting_for_confirm)

    pay_label = "💵 Naqd pul" if method == "CASH" else "💳 Karta orqali"
    total = float(data.get("cart_total") or 0)
    summary = (
        f"📋 <b>Buyurtmani tasdiqlang:</b>\n\n"
        f"👤 Qabul qiluvchi: <b>{data['customer_name']}</b>\n"
        f"📞 Telefon: <code>{data['customer_phone']}</code>\n"
        f"📍 Manzil: {data['delivery_address']}\n"
        f"💳 To‘lov usuli: <b>{pay_label}</b>\n"
        f"📝 Izoh: {data.get('notes') or 'Yo‘q'}\n"
        f"💰 <b>Jami summa: {total:,.0f} so‘m</b>"
    )
    if callback.message:
        await callback.message.answer(
            summary,
            reply_markup=confirm_order_kb(),
            parse_mode="HTML",
        )
    await callback.answer()


@router.callback_query(CheckoutStates.waiting_for_confirm, F.data == "checkout:confirm")
async def cb_confirm_order(
    callback: CallbackQuery, state: FSMContext, api: RivoMallAPIClient, web_url: str
) -> None:
    data = await state.get_data()
    await state.clear()
    try:
        order = await api.checkout(
            callback.from_user.id,
            {
                "customer_name": data["customer_name"],
                "customer_phone": data["customer_phone"],
                "delivery_address": data["delivery_address"],
                "notes": data.get("notes", ""),
                "payment_method": data["payment_method"],
            },
        )
    except APIError as err:
        if callback.message:
            await callback.message.answer(
                f"⚠️ Buyurtma berishda xatolik: {err.message}",
                reply_markup=main_menu_kb(web_url),
            )
        await callback.answer()
        return

    final_amount = float(order.get("final_amount") or 0)
    msg_text = (
        f"🎉 <b>Buyurtmangiz qabul qilindi!</b>\n\n"
        f"🆔 Buyurtma raqami: <b>#{order['order_number']}</b>\n"
        f"💰 Jami summa: <b>{final_amount:,.0f} so‘m</b>\n"
        f"📦 Holat: <b>{order['status']}</b>\n\n"
        f"Buyurtma holati o‘zgarganda sizga shu yerda xabar beramiz."
    )

    qr_url = order.get("qr_code_image")
    if callback.message and qr_url:
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                qr_resp = await client.get(qr_url)
                if qr_resp.status_code == 200:
                    photo = BufferedInputFile(qr_resp.content, filename=f"{order['order_number']}.png")
                    await callback.message.answer_photo(
                        photo=photo,
                        caption=msg_text,
                        reply_markup=main_menu_kb(web_url),
                        parse_mode="HTML",
                    )
                    await callback.answer()
                    return
        except Exception:
            pass

    if callback.message:
        await callback.message.answer(
            msg_text,
            reply_markup=main_menu_kb(web_url),
            parse_mode="HTML",
        )
    await callback.answer()
