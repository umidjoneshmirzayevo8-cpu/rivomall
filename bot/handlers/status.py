"""Customer order tracking and order detail handlers."""
from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import CallbackQuery, Message

from keyboards.default import BTN_ORDERS
from keyboards.inline import orders_list_kb
from services.api_client import APIError, RivoMallAPIClient

router = Router()

STATUS_UZ = {
    "NEW": "🆕 Yangi",
    "CONFIRMED": "✅ Tasdiqlandi",
    "PREPARING": "📦 Tayyorlanmoqda",
    "ASSIGNED": "🛵 Kuryerga biriktirildi",
    "ON_THE_WAY": "🚀 Yo‘lda",
    "DELIVERED": "🏁 Yetkazib berildi",
    "CANCELLED": "❌ Bekor qilindi",
}


@router.message(F.text == BTN_ORDERS)
@router.message(Command("orders"))
async def show_my_orders(message: Message, api: RivoMallAPIClient) -> None:
    if not message.from_user:
        return
    try:
        res = await api.get_my_orders(message.from_user.id)
    except APIError as err:
        await message.answer(f"⚠️ {err.message}")
        return

    orders = res.get("results", [])
    if not orders:
        await message.answer("📦 Sizda hali buyurtmalar mavjud emas.")
        return

    await message.answer(
        "📦 <b>Mening buyurtmalarim:</b>\nBatafsil ko‘rish uchun tanlang:",
        reply_markup=orders_list_kb(orders),
        parse_mode="HTML",
    )


@router.callback_query(F.data.startswith("order_detail:"))
async def cb_order_detail(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    order_id = callback.data.split(":", 1)[1]
    try:
        order = await api.get_order_detail(callback.from_user.id, order_id)
    except APIError as err:
        await callback.answer(err.message, show_alert=True)
        return

    items_lines = "\n".join(
        f"• {item['product_name_snapshot']} × {item['quantity']} = {float(item['total_price_snapshot']):,.0f} so‘m"
        for item in order.get("items", [])
    )
    courier = order.get("courier_info")
    courier_line = (
        f"🛵 Kuryer: {courier['full_name']} ({courier['phone_number']})\n"
        if courier
        else ""
    )
    pay_label = "Naqd pul" if order["payment_method"] == "CASH" else "Karta orqali"
    text = (
        f"🆔 <b>Buyurtma #{order['order_number']}</b>\n"
        f"Holat: <b>{STATUS_UZ.get(order['status'], order['status'])}</b>\n"
        f"To‘lov: {pay_label} ({order['payment_status']})\n"
        f"{courier_line}"
        f"📍 Manzil: {order['delivery_address']}\n\n"
        f"<b>Mahsulotlar:</b>\n{items_lines}\n\n"
        f"💰 <b>Jami: {float(order['final_amount']):,.0f} so‘m</b>"
    )
    if callback.message:
        await callback.message.answer(text, parse_mode="HTML")
    await callback.answer()
