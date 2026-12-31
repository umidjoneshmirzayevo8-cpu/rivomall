"""Telegram Bot API dispatch service for order lifecycle notifications."""
import json
import logging
from urllib.error import URLError
from urllib.request import Request, urlopen

from django.conf import settings
from django.utils import timezone

from apps.authentication.models import CustomUser, UserRole
from apps.settings_app.models import StoreSetting

from .models import Notification, NotificationEventType

logger = logging.getLogger(__name__)

STATUS_LABELS_UZ = {
    "NEW": "Yangi buyurtma",
    "CONFIRMED": "Tasdiqlandi",
    "PREPARING": "Tayyorlanmoqda",
    "ASSIGNED": "Kuryerga biriktirildi",
    "ON_THE_WAY": "Yo'lda (yetkazilmoqda)",
    "DELIVERED": "Yetkazib berildi",
    "CANCELLED": "Bekor qilindi",
    "RETURNED": "Qaytarildi",
}

PAYMENT_LABELS_UZ = {
    "CASH": "Naqd pul",
    "CARD": "Karta orqali",
}


def send_telegram_message(
    chat_id: str | int,
    text: str,
    reply_markup: dict | None = None,
) -> tuple[bool, str]:
    """Send a Telegram HTML message synchronously with strict timeout and error isolation."""
    bot_token = getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip()
    if not bot_token or not chat_id:
        return False, "TELEGRAM_BOT_TOKEN or chat_id is not configured."

    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    body: dict = {
        "chat_id": str(chat_id),
        "text": text,
        "parse_mode": "HTML",
        "disable_web_page_preview": True,
    }
    if reply_markup is not None:
        body["reply_markup"] = reply_markup
    payload = json.dumps(body).encode("utf-8")

    req = Request(url, data=payload, headers={"Content-Type": "application/json"})
    try:
        with urlopen(req, timeout=5) as resp:  # noqa: S310
            if 200 <= resp.status < 300:
                return True, ""
            return False, f"Telegram API HTTP {resp.status}"
    except (URLError, TimeoutError, OSError) as exc:
        logger.warning("Telegram notification failed for chat_id=%s: %s", chat_id, exc)
        return False, str(exc)


def _dispatch_and_log(
    *,
    event_type: str,
    order_number: str,
    chat_id: str | int,
    message: str,
    recipient: CustomUser | None = None,
    reply_markup: dict | None = None,
) -> Notification:
    store_setting = StoreSetting.get_solo()
    is_sent = False
    error_message = ""
    sent_at = None

    if store_setting.telegram_notifications_enabled:
        is_sent, error_message = send_telegram_message(
            chat_id, message, reply_markup=reply_markup
        )
        if is_sent:
            sent_at = timezone.now()
    else:
        error_message = "Telegram notifications disabled in StoreSetting."

    return Notification.objects.create(
        recipient=recipient,
        chat_id=str(chat_id) if chat_id else "",
        event_type=event_type,
        order_number=order_number,
        message=message,
        is_sent=is_sent,
        error_message=error_message,
        sent_at=sent_at,
    )


def notify_new_order(order) -> None:
    """Notify configured Telegram admin chat and admin users when a new order arrives."""
    items_lines = "\n".join(
        f"\u2022 {item.product_name_snapshot} \u00d7 {item.quantity} = {item.total_price_snapshot:,.0f} so\u02bcm"
        for item in order.items.all()
    )
    payment_label = PAYMENT_LABELS_UZ.get(order.payment_method, order.payment_method)

    secondary_phone = ""
    if getattr(order, "customer_phone_secondary", None):
        secondary_phone = f"\n\U0001f4de Qo\u02bcshimcha tel: <code>{order.customer_phone_secondary}</code>"

    landmark_line = ""
    if getattr(order, "delivery_landmark", None):
        landmark_line = f"\n\U0001f3e2 Mo\u02bcljal: {order.delivery_landmark}"

    maps_link = ""
    if getattr(order, "delivery_latitude", None) and getattr(order, "delivery_longitude", None):
        maps_link = (
            f"\n\U0001f5fa <a href='https://maps.google.com/?q={order.delivery_latitude},{order.delivery_longitude}'>"
            f"Google Maps da ochish</a>"
        )

    notes_line = f"\n\U0001f4dd Izoh: {order.notes}" if getattr(order, "notes", None) else ""
    region_line = (
        f"\n\U0001f5fa Viloyat: <b>{order.delivery_region}</b>"
        if getattr(order, "delivery_region", None)
        else ""
    )

    message = (
        f"\U0001f195 <b>Yangi buyurtma: #{order.order_number}</b>\n\n"
        f"\U0001f464 Mijoz: <b>{order.customer_name}</b>\n"
        f"\U0001f4de Telefon: <code>{order.customer_phone}</code>{secondary_phone}{region_line}\n"
        f"\U0001f4cd Manzil: {order.delivery_address}{landmark_line}{maps_link}{notes_line}\n"
        f"\U0001f4b3 To\u02bclov usuli: <b>{payment_label}</b>\n\n"
        f"\U0001f4e6 <b>Mahsulotlar:</b>\n{items_lines}\n\n"
        f"\U0001f69a Yetkazib berish: {order.delivery_fee:,.0f} so\u02bcm\n"
        f"\U0001f4b0 <b>Jami summa: {order.final_amount:,.0f} so\u02bcm</b>"
    )

    order_region = (getattr(order, "delivery_region", "") or "").strip()
    couriers_qs = CustomUser.objects.filter(
        role=UserRole.COURIER,
        is_active=True,
    )
    if order_region:
        # Show only couriers assigned to this order's region (or legacy unassigned couriers only when no regional couriers exist? No: strictly match!)
        regional_qs = couriers_qs.filter(assigned_region=order_region)
        if regional_qs.exists():
            couriers_qs = regional_qs
        else:
            couriers_qs = couriers_qs.filter(assigned_region="")
    couriers = couriers_qs.order_by("full_name")
    keyboard: list[list[dict]] = [
        [
            {
                "text": f"\U0001f69a {courier.full_name}",
                "callback_data": f"adm_a:{order.order_number}:{courier.id.hex}",
            }
        ]
        for courier in couriers
    ]
    keyboard.append(
        [
            {
                "text": "\u274c Bekor qilish",
                "callback_data": f"adm_c:{order.order_number}",
            }
        ]
    )
    reply_markup = {"inline_keyboard": keyboard}

    store_setting = StoreSetting.get_solo()
    sent_chats: set[str] = set()

    admin_chat = (
        store_setting.telegram_admin_chat_id
        or getattr(settings, "TELEGRAM_ADMIN_CHAT_ID", "")
    ).strip()
    if admin_chat:
        sent_chats.add(admin_chat)
        _dispatch_and_log(
            event_type=NotificationEventType.NEW_ORDER,
            order_number=order.order_number,
            chat_id=admin_chat,
            message=message,
            reply_markup=reply_markup,
        )

    admin_users = CustomUser.objects.filter(
        role__in=[UserRole.ADMIN, UserRole.SUPERADMIN],
        is_active=True,
        telegram_id__isnull=False,
    )
    for admin_user in admin_users:
        chat_str = str(admin_user.telegram_id)
        if chat_str not in sent_chats:
            sent_chats.add(chat_str)
            _dispatch_and_log(
                event_type=NotificationEventType.NEW_ORDER,
                order_number=order.order_number,
                chat_id=chat_str,
                message=message,
                recipient=admin_user,
                reply_markup=reply_markup,
            )

    # Notify ONLY the regional operator assigned to this order's delivery_region
    order_region = (getattr(order, "delivery_region", "") or "").strip()
    if order_region:
        regional_operators = CustomUser.objects.filter(
            role=UserRole.OPERATOR,
            assigned_region=order_region,
            is_active=True,
            telegram_id__isnull=False,
        )
        operator_message = (
            f"{message}\n\n"
            "\U0001f3a7 <i>Ushbu buyurtma sizning viloyatingizga tegishli. "
            "Operator paneli (/operator/) orqali boshqaring.</i>"
        )
        for op_user in regional_operators:
            chat_str = str(op_user.telegram_id)
            if chat_str not in sent_chats:
                sent_chats.add(chat_str)
                _dispatch_and_log(
                    event_type=NotificationEventType.NEW_ORDER,
                    order_number=order.order_number,
                    chat_id=chat_str,
                    message=operator_message,
                    recipient=op_user,
                )


def notify_courier_assigned(order) -> None:
    """Notify the assigned courier via Telegram with full delivery details."""
    if not order.courier:
        return

    payment_label = PAYMENT_LABELS_UZ.get(order.payment_method, order.payment_method)

    items_lines = "\n".join(
        f"\u2022 {item.product_name_snapshot} \u00d7 {item.quantity} = {item.total_price_snapshot:,.0f} so\u02bcm"
        for item in order.items.all()
    )

    secondary_phone = ""
    if getattr(order, "customer_phone_secondary", None):
        secondary_phone = f"\n\U0001f4de Qo\u02bcshimcha tel: <code>{order.customer_phone_secondary}</code>"

    landmark_line = ""
    if getattr(order, "delivery_landmark", None):
        landmark_line = f"\n\U0001f3e2 Mo\u02bcljal: {order.delivery_landmark}"

    maps_link = ""
    if getattr(order, "delivery_latitude", None) and getattr(order, "delivery_longitude", None):
        maps_link = (
            f"\n\U0001f5fa <a href='https://maps.google.com/?q={order.delivery_latitude},{order.delivery_longitude}'>"
            f"Google Maps da ochish</a>"
        )

    notes_text = order.notes or "Yo\u02bcq"
    message = (
        f"\U0001f6f5 <b>Sizga yangi buyurtma biriktirildi: #{order.order_number}</b>\n\n"
        f"\U0001f464 Mijoz: <b>{order.customer_name}</b>\n"
        f"\U0001f4de Telefon: <code>{order.customer_phone}</code>{secondary_phone}\n"
        f"\U0001f4cd Manzil: {order.delivery_address}{landmark_line}{maps_link}\n"
        f"\U0001f4b3 To\u02bclov usuli: <b>{payment_label}</b>\n"
        f"\U0001f69a Yetkazib berish: {order.delivery_fee:,.0f} so\u02bcm\n"
        f"\U0001f4b0 Jami summa: <b>{order.final_amount:,.0f} so\u02bcm</b>\n\n"
        f"\U0001f4e6 <b>Mahsulotlar:</b>\n{items_lines}\n"
        f"\U0001f4dd Izoh: {notes_text}"
    )
    _dispatch_and_log(
        event_type=NotificationEventType.COURIER_ASSIGNED,
        order_number=order.order_number,
        chat_id=order.courier.telegram_id or "",
        message=message,
        recipient=order.courier,
    )


def notify_customer_order_status(order, old_status: str, new_status: str) -> None:
    """Notify the customer on Telegram when their order status changes or completes."""
    if not order.user:
        return

    new_label = STATUS_LABELS_UZ.get(new_status, new_status)
    if new_status == "ON_THE_WAY":
        event_type = NotificationEventType.STATUS_CHANGED
        header = f"\U0001f6f5 <b>Buyurtmangiz yo\u02bclga chiqdi! (#{order.order_number})</b>"
        courier_line = ""
        if order.courier:
            courier_line = f"\n\U0001f9d1\u200d\U0001f69a Kuryer: <b>{order.courier.full_name}</b> (<code>{order.courier.phone_number}</code>)"
        footer = (
            f"Kuryer manzilingizga yetib bormoqda.{courier_line}\n"
            f"\U0001f194 Buyurtma ID: <code>{order.order_number}</code>\n"
            "Mahsulotni qabul qilishda Buyurtma ID sini kuryerga ko\u02bcrsating."
        )
    elif new_status == "DELIVERED":
        event_type = NotificationEventType.ORDER_DELIVERED
        header = f"\u2705 <b>Buyurtmangiz yetkazib berildi! (#{order.order_number})</b>"
        footer = "Xaridingiz uchun rahmat! RivoMall bilan yana ko\u02bcrishguncha."
    elif new_status == "CANCELLED":
        event_type = NotificationEventType.ORDER_CANCELLED
        header = f"\u274c <b>Buyurtma bekor qilindi (#{order.order_number})</b>"
        footer = "Savollaringiz bo\u02bclsa qo\u02bcllab-quvvatlash xizmatiga murojaat qiling."
    elif new_status == "RETURNED":
        event_type = NotificationEventType.STATUS_CHANGED
        header = f"\u21a9\ufe0f <b>Buyurtma qaytarildi (#{order.order_number})</b>"
        footer = "Buyurtma kuryer tomonidan qaytarildi deb belgilandi."
    else:
        event_type = NotificationEventType.STATUS_CHANGED
        header = f"\U0001f514 <b>Buyurtma holati yangilandi (#{order.order_number})</b>"
        footer = f"Hozirgi holat: <b>{new_label}</b>"

    message = f"{header}\n\n\U0001f4e6 Holat: <b>{new_label}</b>\n{footer}"
    _dispatch_and_log(
        event_type=event_type,
        order_number=order.order_number,
        chat_id=order.user.telegram_id or "",
        message=message,
        recipient=order.user,
    )
