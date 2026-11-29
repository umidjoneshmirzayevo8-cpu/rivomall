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
    delivery_landmark: str = "",
    delivery_latitude: Decimal | None = None,
    delivery_longitude: Decimal | None = None,
    notes: str = "",
    payment_method: str = PaymentMethod.CASH,
    clear_cart: bool = True,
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

    delivery_fee = store_setting.calculate_delivery_fee(subtotal)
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
        delivery_landmark=delivery_landmark,
        delivery_latitude=delivery_latitude,
        delivery_longitude=delivery_longitude,
        notes=notes,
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

    if new_status in (OrderStatus.CANCELLED, OrderStatus.RETURNED):
        for item in order.items.select_related("product").all():
            if item.product_id:
                product = Product.objects.select_for_update().get(pk=item.product_id)
                product.stock_quantity += item.quantity
                product.sales_count = max(0, product.sales_count - item.quantity)
                product.save(
                    update_fields=["stock_quantity", "sales_count", "updated_at"]
                )
        if new_status == OrderStatus.CANCELLED:
            order.cancelled_at = timezone.now()
        else:
            order.returned_at = timezone.now()
            if order.qr_code_image:
                order.qr_code_image.delete(save=False)
                order.qr_code_image = None
            order.qr_code_token = None
    elif new_status == OrderStatus.DELIVERED:
        order.delivered_at = timezone.now()
        if mark_paid:
            order.payment_status = PaymentStatus.PAID
        # Erase uniqueness verification ID / QR code once order is delivered
        if order.qr_code_image:
            order.qr_code_image.delete(save=False)
            order.qr_code_image = None
        order.qr_code_token = None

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
