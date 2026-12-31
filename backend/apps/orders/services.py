"""Transactional order creation, stock locking, status transitions, and courier assignment."""
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.authentication.models import CustomUser, UserRole
from apps.notifications.services import (
    notify_courier_assigned,
    notify_customer_order_status,
    notify_new_order,
)
from apps.products.models import Product
from apps.settings_app.models import StoreSetting

from .models import (
    Cart,
    Order,
    OrderItem,
    OrderItemStatus,
    OrderStatus,
    OrderStatusHistory,
    PaymentMethod,
    PaymentStatus,
)
from .qr_service import attach_qr_code_to_order

TERMINAL_ORDER_STATUSES = {
    OrderStatus.DELIVERED,
    OrderStatus.CANCELLED,
    OrderStatus.RETURNED,
}


@transaction.atomic
def create_order_from_items(
    *,
    user: CustomUser,
    items_payload: list[dict] | None,
    customer_name: str,
    customer_phone: str,
    delivery_address: str,
    customer_phone_secondary: str = "",
    delivery_region: str = "",
    delivery_city: str = "",
    delivery_landmark: str = "",
    delivery_latitude: Decimal | None = None,
    delivery_longitude: Decimal | None = None,
    notes: str = "",
    payment_method: str = PaymentMethod.CASH,
    clear_cart: bool = True,
    utm_source: str = "",
    utm_medium: str = "",
    utm_campaign: str = "",
    utm_content: str = "",
    utm_term: str = "",
    ad_visitor_id: str = "",
    ad_first_visit_at=None,
) -> Order:
    """Create an Order atomically with stock locking, price snapshots, and QR code."""
    store_setting = StoreSetting.get_solo()
    if not store_setting.is_store_open:
        raise ValidationError("Hozircha do‘kon vaqtincha yopiq.")

    if payment_method == PaymentMethod.CASH and not store_setting.cash_payment_enabled:
        raise ValidationError("Naqd pul orqali to‘lov vaqtincha o‘chirilgan.")
    if payment_method == PaymentMethod.CARD and not store_setting.card_payment_enabled:
        raise ValidationError("Karta orqali to‘lov vaqtincha o‘chirilgan.")

    cart = None
    requested_quantities: dict = {}

    if items_payload:
        for entry in items_payload:
            pid = entry["product_id"]
            qty = int(entry["quantity"])
            if qty <= 0:
                raise ValidationError("Mahsulot soni kamida 1 bo‘lishi kerak.")
            requested_quantities[pid] = requested_quantities.get(pid, 0) + qty
    else:
        cart = Cart.objects.filter(user=user).prefetch_related("items").first()
        if not cart or not cart.items.exists():
            raise ValidationError("Savat bo‘sh. Avval mahsulot qo‘shing.")
        for cart_item in cart.items.all():
            requested_quantities[cart_item.product_id] = (
                requested_quantities.get(cart_item.product_id, 0) + cart_item.quantity
            )

    product_ids = list(requested_quantities.keys())
    locked_products = {
        p.id: p
        for p in Product.objects.select_for_update().filter(id__in=product_ids)
    }

    if len(locked_products) != len(product_ids):
        raise ValidationError("Tanlangan mahsulotlardan biri topilmadi.")

    subtotal = Decimal("0.00")
    order_items_to_create: list[tuple[Product, int, Decimal, Decimal]] = []

    for pid, qty in requested_quantities.items():
        product = locked_products[pid]
        if not product.is_active:
            raise ValidationError(f"'{product.name}' hozircha sotuvda mavjud emas.")
        if product.stock_quantity < qty:
            raise ValidationError(
                f"'{product.name}' omborda yetarli emas (Mavjud: {product.stock_quantity} dona)."
            )

        unit_price = product.effective_price
        line_total = unit_price * qty
        subtotal += line_total
        order_items_to_create.append((product, qty, unit_price, line_total))

    delivery_fee = store_setting.calculate_delivery_fee(subtotal, region=delivery_region)
    final_amount = subtotal + delivery_fee

    order = Order.objects.create(
        user=user,
        status=OrderStatus.NEW,
        payment_method=payment_method,
        payment_status=PaymentStatus.PENDING,
        total_products_amount=subtotal,
        delivery_fee=delivery_fee,
        discount_amount=Decimal("0.00"),
        final_amount=final_amount,
        customer_name=customer_name,
        customer_phone=customer_phone,
        customer_phone_secondary=customer_phone_secondary,
        delivery_address=delivery_address,
        delivery_region=delivery_region,
        delivery_city=delivery_city,
        delivery_landmark=delivery_landmark,
        delivery_latitude=delivery_latitude,
        delivery_longitude=delivery_longitude,
        notes=notes,
        utm_source=(utm_source or "").strip().lower()[:100],
        utm_medium=(utm_medium or "").strip().lower()[:100],
        utm_campaign=(utm_campaign or "").strip().lower()[:150],
        utm_content=(utm_content or "").strip()[:150],
        utm_term=(utm_term or "").strip()[:150],
        ad_visitor_id=(ad_visitor_id or "").strip()[:64],
        ad_first_visit_at=ad_first_visit_at,
    )

    for product, qty, unit_price, line_total in order_items_to_create:
        OrderItem.objects.create(
            order=order,
            product=product,
            product_name_snapshot=product.name,
            product_sku_snapshot=product.sku,
            unit_price_snapshot=unit_price,
            quantity=qty,
            total_price_snapshot=line_total,
        )
        product.stock_quantity -= qty
        product.sales_count += qty
        product.save(update_fields=["stock_quantity", "sales_count", "updated_at"])

    attach_qr_code_to_order(order)

    OrderStatusHistory.objects.create(
        order=order,
        old_status="",
        new_status=OrderStatus.NEW,
        changed_by=user,
        comment="Buyurtma yaratildi",
    )

    if clear_cart and not items_payload and cart is not None:
        cart.items.all().delete()

    transaction.on_commit(lambda: notify_new_order(order))
    return order


@transaction.atomic
def transition_order_status(
    *,
    order: Order,
    new_status: str,
    actor: CustomUser,
    comment: str = "",
    mark_paid: bool = False,
) -> Order:
    """Safely transition order status, manage stock restoration on cancel, and notify customer."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    old_status = order.status

    if old_status in TERMINAL_ORDER_STATUSES:
        raise ValidationError(
            f"Yakunlangan ({old_status}) buyurtma holatini o‘zgartirib bo‘lmaydi."
        )

    if old_status == new_status:
        if mark_paid and order.payment_status != PaymentStatus.PAID:
            order.payment_status = PaymentStatus.PAID
            order.save(update_fields=["payment_status", "updated_at"])
        return order

    if new_status not in OrderStatus.values:
        raise ValidationError("Noto‘g‘ri buyurtma holati.")

    now = timezone.now()
    if new_status in (OrderStatus.CANCELLED, OrderStatus.RETURNED):
        for item in order.items.select_for_update().all():
            remaining = max(0, item.quantity - item.returned_quantity)
            if item.product_id and remaining > 0:
                product = Product.objects.select_for_update().get(pk=item.product_id)
                product.stock_quantity += remaining
                product.sales_count = max(0, product.sales_count - remaining)
                product.save(
                    update_fields=["stock_quantity", "sales_count", "updated_at"]
                )
            if new_status == OrderStatus.RETURNED:
                item.returned_quantity = item.quantity
                item.sold_quantity = 0
                item.item_status = OrderItemStatus.RETURNED
                item.returned_at = now
                item.save(
                    update_fields=[
                        "returned_quantity",
                        "sold_quantity",
                        "item_status",
                        "returned_at",
                        "updated_at",
                    ]
                )
            else:
                item.item_status = OrderItemStatus.CANCELLED
                item.sold_quantity = 0
                item.save(update_fields=["item_status", "sold_quantity", "updated_at"])
        if new_status == OrderStatus.CANCELLED:
            order.cancelled_at = now
        else:
            order.returned_at = now
            if order.qr_code_image:
                order.qr_code_image.delete(save=False)
                order.qr_code_image = None
            order.qr_code_token = None
    elif new_status == OrderStatus.DELIVERED:
        order.delivered_at = now
        for item in order.items.select_for_update().all():
            remaining = max(0, item.quantity - item.returned_quantity)
            if remaining > 0:
                item.sold_quantity = remaining
                item.item_status = OrderItemStatus.SOLD
                item.sold_at = now
                item.save(
                    update_fields=["sold_quantity", "item_status", "sold_at", "updated_at"]
                )
        if mark_paid:
            order.payment_status = PaymentStatus.PAID
        # Erase uniqueness verification ID / QR code once order is delivered
        if order.qr_code_image:
            order.qr_code_image.delete(save=False)
            order.qr_code_image = None
        order.qr_code_token = None
    elif new_status == OrderStatus.ON_THE_WAY:
        order.dispatched_at = now
        for item in order.items.select_for_update().all():
            if item.item_status in (OrderItemStatus.NEW, OrderItemStatus.PREPARING):
                item.item_status = OrderItemStatus.DELIVERING
                item.dispatched_at = now
                item.save(update_fields=["item_status", "dispatched_at", "updated_at"])
    elif new_status == OrderStatus.PREPARING:
        for item in order.items.select_for_update().all():
            if item.item_status == OrderItemStatus.NEW:
                item.item_status = OrderItemStatus.PREPARING
                item.save(update_fields=["item_status", "updated_at"])

    order.status = new_status
    order.save()

    OrderStatusHistory.objects.create(
        order=order,
        old_status=old_status,
        new_status=new_status,
        changed_by=actor,
        comment=comment,
    )

    transaction.on_commit(
        lambda: notify_customer_order_status(order, old_status, new_status)
    )
    return order


@transaction.atomic
def assign_courier_to_order(
    *,
    order: Order,
    courier_id,
    actor: CustomUser,
    comment: str = "",
) -> Order:
    """Assign an active courier to an order and trigger Telegram notifications."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.status in TERMINAL_ORDER_STATUSES:
        raise ValidationError(
            "Yakunlangan yoki bekor qilingan buyurtmaga kuryer biriktirib bo‘lmaydi."
        )

    courier = CustomUser.objects.filter(
        pk=courier_id, role=UserRole.COURIER, is_active=True
    ).first()
    if not courier:
        raise ValidationError("Faol kuryer topilmadi.")

    order_region = (order.delivery_region or "").strip()
    courier_region = (courier.assigned_region or "").strip()
    if order_region and courier_region and order_region != courier_region:
        raise ValidationError(
            f"Bu buyurtma «{order_region}» uchun. Tanlangan kuryer «{courier_region}» "
            "viloyatiga biriktirilgan — boshqa viloyat kuryeriga biriktirib bo‘lmaydi."
        )

    old_status = order.status
    order.courier = courier
    order.assigned_at = timezone.now()
    if order.status in (
        OrderStatus.NEW,
        OrderStatus.CONFIRMED,
        OrderStatus.PREPARING,
    ):
        order.status = OrderStatus.ASSIGNED
    order.save()

    OrderStatusHistory.objects.create(
        order=order,
        old_status=old_status,
        new_status=order.status,
        changed_by=actor,
        comment=comment or f"Kuryer biriktirildi: {courier.full_name}",
    )

    def _send_alerts():
        notify_courier_assigned(order)
        if old_status != order.status:
            notify_customer_order_status(order, old_status, order.status)

    transaction.on_commit(_send_alerts)
    return order


@transaction.atomic
def mark_orders_receipt_printed(
    *,
    order_ids: list,
    actor: CustomUser,
) -> list[dict]:
    """Automatically move NEW/CONFIRMED orders to PREPARING once their receipts are printed."""
    now = timezone.now()
    orders = list(
        Order.objects.select_for_update()
        .filter(id__in=order_ids)
        .order_by("created_at")
    )
    updated_items: list[dict] = []

    for order in orders:
        old_status = order.status
        order.receipt_printed_at = now
        status_changed = False

        if order.status in (OrderStatus.NEW, OrderStatus.CONFIRMED):
            order.status = OrderStatus.PREPARING
            status_changed = True
            for item in order.items.select_for_update().all():
                if item.item_status == OrderItemStatus.NEW:
                    item.item_status = OrderItemStatus.PREPARING
                    item.save(update_fields=["item_status", "updated_at"])

            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_status,
                new_status=OrderStatus.PREPARING,
                changed_by=actor,
                comment="Chek chop etildi — avtomatik 'Tayyorlanmoqda' holatiga o‘tkazildi",
            )
            transaction.on_commit(
                lambda o=order, old=old_status: notify_customer_order_status(
                    o, old, OrderStatus.PREPARING
                )
            )

        order.save(update_fields=["status", "receipt_printed_at", "updated_at"])
        updated_items.append(
            {
                "id": str(order.id),
                "order_number": order.order_number,
                "status": order.status,
                "status_changed": status_changed,
                "receipt_printed_at": now.isoformat(),
            }
        )

    return updated_items
