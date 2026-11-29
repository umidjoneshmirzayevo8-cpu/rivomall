"""Shopping cart management handlers."""
from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import CallbackQuery, Message

from keyboards.default import BTN_CART
from keyboards.inline import cart_kb
from services.api_client import APIError, RivoMallAPIClient

router = Router()


def _format_cart_text(cart: dict) -> str:
    items = cart.get("items", [])
    if not items:
        return "🛒 <b>Savatingiz hozircha bo‘sh.</b>\nKatalogdan mahsulot tanlang!"

    lines = ["🛒 <b>Sizning savatingiz:</b>\n"]
    for idx, item in enumerate(items, start=1):
        prod = item["product"]
        unit_price = float(prod.get("effective_price") or prod.get("price") or 0)
        line_total = float(item["line_total"])
        lines.append(
            f"{idx}. <b>{prod['name']}</b>\n"
            f"   {item['quantity']} × {unit_price:,.0f} = <b>{line_total:,.0f} so‘m</b>"
        )

    subtotal = float(cart.get("subtotal") or 0)
    fee = float(cart.get("estimated_delivery_fee") or 0)
    total = float(cart.get("estimated_total") or subtotal)
    lines.append(
        f"\n📦 Mahsulotlar: {subtotal:,.0f} so‘m\n"
        f"🚚 Yetkazib berish: {fee:,.0f} so‘m\n"
        f"💰 <b>Jami: {total:,.0f} so‘m</b>"
    )
    return "\n".join(lines)


@router.message(F.text == BTN_CART)
@router.message(Command("cart"))
async def show_cart_msg(message: Message, api: RivoMallAPIClient) -> None:
    if not message.from_user:
        return
    try:
        cart = await api.get_cart(message.from_user.id)
    except APIError as err:
        await message.answer(f"⚠️ {err.message}")
        return
    await message.answer(
        _format_cart_text(cart),
        reply_markup=cart_kb(cart),
        parse_mode="HTML",
    )


@router.callback_query(F.data == "cart:open")
async def cb_open_cart(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    try:
        cart = await api.get_cart(callback.from_user.id)
    except APIError as err:
        await callback.answer(err.message, show_alert=True)
        return
    if callback.message:
        await callback.message.answer(
            _format_cart_text(cart),
            reply_markup=cart_kb(cart),
            parse_mode="HTML",
        )
    await callback.answer()


@router.callback_query(F.data.startswith("cart_add:"))
async def cb_add_to_cart(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    product_id = callback.data.split(":", 1)[1]
    try:
        cart = await api.add_to_cart(callback.from_user.id, product_id, quantity=1)
        await callback.answer(
            f"✅ Savatga qo‘shildi! (Savatda: {cart.get('total_items', 0)} ta)",
            show_alert=False,
        )
    except APIError as err:
        await callback.answer(f"⚠️ {err.message}", show_alert=True)


@router.callback_query(F.data.startswith("cart_inc:"))
async def cb_cart_inc(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    _, product_id, qty_str = callback.data.split(":", 2)
    try:
        cart = await api.update_cart_item(
            callback.from_user.id, product_id, int(qty_str) + 1
        )
        if callback.message:
            await callback.message.edit_text(
                _format_cart_text(cart),
                reply_markup=cart_kb(cart),
                parse_mode="HTML",
            )
        await callback.answer()
    except APIError as err:
        await callback.answer(f"⚠️ {err.message}", show_alert=True)


@router.callback_query(F.data.startswith("cart_dec:"))
async def cb_cart_dec(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    _, product_id, qty_str = callback.data.split(":", 2)
    try:
        cart = await api.update_cart_item(
            callback.from_user.id, product_id, max(0, int(qty_str) - 1)
        )
        if callback.message:
            await callback.message.edit_text(
                _format_cart_text(cart),
                reply_markup=cart_kb(cart),
                parse_mode="HTML",
            )
        await callback.answer()
    except APIError as err:
        await callback.answer(f"⚠️ {err.message}", show_alert=True)


@router.callback_query(F.data == "cart:clear")
async def cb_cart_clear(callback: CallbackQuery, api: RivoMallAPIClient) -> None:
    try:
        cart = await api.clear_cart(callback.from_user.id)
        if callback.message:
            await callback.message.edit_text(
                _format_cart_text(cart),
                reply_markup=cart_kb(cart),
                parse_mode="HTML",
            )
        await callback.answer("Savat tozalandi")
    except APIError as err:
        await callback.answer(err.message, show_alert=True)


@router.callback_query(F.data == "noop")
async def cb_noop(callback: CallbackQuery) -> None:
    await callback.answer()
