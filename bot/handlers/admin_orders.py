"""Admin inline callback handlers for assigning couriers or cancelling new orders."""
import html
import logging

from aiogram import F, Router
from aiogram.exceptions import TelegramBadRequest
from aiogram.types import CallbackQuery

from services.api_client import APIError, RivoMallAPIClient

logger = logging.getLogger(__name__)
router = Router(name="admin_orders")


async def _update_admin_message_after_action(
    callback: CallbackQuery, status_line: str
) -> None:
    msg = callback.message
    if not msg:
        return
    base_html = msg.html_text or html.escape(msg.text or "")
    new_text = f"{base_html}\n\n{status_line}"
    try:
        await msg.edit_text(new_text, reply_markup=None, disable_web_page_preview=True)
    except TelegramBadRequest:
        try:
            await msg.edit_reply_markup(reply_markup=None)
        except TelegramBadRequest:
            pass


@router.callback_query(F.data.startswith("adm_a:"))
async def handle_admin_assign_courier(
    callback: CallbackQuery, api: RivoMallAPIClient
) -> None:
    parts = (callback.data or "").split(":")
    if len(parts) != 3:
        await callback.answer("Noto‘g‘ri buyruq formati.", show_alert=True)
        return

    _, order_number, courier_hex = parts
    chat_id = callback.message.chat.id if callback.message else None
    try:
        res = await api._request(
            "POST",
            "/orders/bot-admin/assign/",
            use_bot_secret=True,
            json_data={
                "order_number": order_number,
                "courier_id": courier_hex,
                "telegram_id": callback.from_user.id,
                "chat_id": chat_id,
            },
        )
    except APIError as err:
        await callback.answer(err.message, show_alert=True)
        return

    courier_name = html.escape(str(res.get("courier_name", "Kuryer")))
    await callback.answer(f"Kuryer biriktirildi: {res.get('courier_name', '')}")
    await _update_admin_message_after_action(
        callback,
        f"✅ <b>Kuryerga biriktirildi:</b> {courier_name}",
    )


@router.callback_query(F.data.startswith("adm_c:"))
async def handle_admin_cancel_order(
    callback: CallbackQuery, api: RivoMallAPIClient
) -> None:
    parts = (callback.data or "").split(":", 1)
    if len(parts) != 2:
        await callback.answer("Noto‘g‘ri buyruq formati.", show_alert=True)
        return

    _, order_number = parts
    chat_id = callback.message.chat.id if callback.message else None
    try:
        await api._request(
            "POST",
            "/orders/bot-admin/cancel/",
            use_bot_secret=True,
            json_data={
                "order_number": order_number,
                "telegram_id": callback.from_user.id,
                "chat_id": chat_id,
            },
        )
    except APIError as err:
        await callback.answer(err.message, show_alert=True)
        return

    await callback.answer("Buyurtma bekor qilindi")
    await _update_admin_message_after_action(
        callback,
        "❌ <b>Buyurtma admin tomonidan bekor qilindi</b>",
    )
