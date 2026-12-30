"""Transactional courier debt accounting, payment recording, and QR/barcode scan engine."""
from decimal import Decimal
import uuid

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.authentication.models import CustomUser, UserRole
from apps.notifications.services import notify_customer_order_status
from apps.orders.models import (
    Order,
    OrderItem,
    OrderItemStatus,
    OrderStatus,
    OrderStatusHistory,
    PaymentStatus,
)
from apps.orders.qr_service import verify_qr_token_signature
from apps.products.models import Product

from .models import (
    CourierLedgerEntry,
    CourierLedgerEntryType,
    CourierPayment,
    ScanActionType,
    ScanHistory,
)


def calculate_courier_finance(courier: CustomUser) -> dict:
    """Compute real-time financial summary strictly from persisted DB records.

    Formula:
        current_debt = assigned_amount - returned_amount - paid_amount
    """
    items_qs = (
        OrderItem.objects.filter(order__courier=courier)
        .exclude(order__status=OrderStatus.CANCELLED)
        .select_related("order")
    )

    assigned_qty = 0
    sold_qty = 0
    returned_qty = 0
    assigned_amount = Decimal("0.00")
    sold_amount = Decimal("0.00")
    returned_amount = Decimal("0.00")

    for item in items_qs:
        unit_price = item.unit_price_snapshot or Decimal("0.00")
        qty = int(item.quantity or 0)
        ret_qty = int(item.returned_quantity or 0)
        s_qty = int(item.sold_quantity or 0)
        if item.order.status == OrderStatus.DELIVERED and s_qty == 0 and ret_qty < qty:
            s_qty = qty - ret_qty

        assigned_qty += qty
        returned_qty += ret_qty
        sold_qty += s_qty

        assigned_amount += unit_price * qty
        returned_amount += unit_price * ret_qty
        sold_amount += unit_price * s_qty

    paid_amount = (
        CourierPayment.objects.filter(courier=courier).aggregate(total=Sum("amount"))[
            "total"
        ]
        or Decimal("0.00")
    )

    current_debt = assigned_amount - returned_amount - paid_amount
    active_qty = max(0, assigned_qty - sold_qty - returned_qty)

    return {
        "courier_id": str(courier.id),
        "courier_name": courier.full_name,
        "courier_phone": courier.phone_number or "",
        "assigned_quantity": assigned_qty,
        "sold_quantity": sold_qty,
        "returned_quantity": returned_qty,
        "active_quantity": active_qty,
        "assigned_amount": f"{assigned_amount:.2f}",
        "sold_amount": f"{sold_amount:.2f}",
        "returned_amount": f"{returned_amount:.2f}",
        "paid_amount": f"{paid_amount:.2f}",
        "current_debt": f"{current_debt:.2f}",
        "remaining_payment": f"{max(Decimal('0.00'), current_debt):.2f}",
    }


def _current_debt_decimal(courier: CustomUser) -> Decimal:
    summary = calculate_courier_finance(courier)
    return Decimal(summary["current_debt"])


def _get_product_image_url(product: Product | None, request=None) -> str | None:
    if not product:
        return None
    img = (
        product.images.filter(is_primary=True).first()
        or product.images.order_by("display_order", "id").first()
    )
    if not img or not img.image:
        return None
    if request:
        return request.build_absolute_uri(img.image.url)
    return img.image.url


def _resolve_scan_target(raw_code: str) -> tuple[Order | None, OrderItem | None]:
    """Resolve an Order and optional specific OrderItem from QR URL, token, order number, UUID, or item barcode."""
    cleaned = (raw_code or "").strip()
    if not cleaned:
        return None, None

    # 1) Signed QR URL or raw token (<nonce>.<sig>)
    token_candidate = cleaned.rstrip("/").split("/")[-1].strip()
    if "." in token_candidate:
        order = (
            Order.objects.select_related("user", "courier", "courier__courier_profile")
            .prefetch_related("items__product__images", "history__changed_by")
            .filter(qr_code_token=token_candidate)
            .first()
        )
        if order and verify_qr_token_signature(order.id, token_candidate):
            return order, order.items.first()
        return None, None

    code = cleaned
    for prefix in ("ORDER:", "ITEM:", "BARCODE:"):
        if code.upper().startswith(prefix):
            code = code[len(prefix) :].strip()
    code = code.lstrip("#").strip()
    if not code:
        return None, None

    # 2) OrderItem unique barcode (ITM-XXXXXXXX)
    item = (
        OrderItem.objects.select_related(
            "order", "order__user", "order__courier", "order__courier__courier_profile", "product"
        )
        .filter(barcode_code__iexact=code)
        .first()
    )
    if item:
        return item.order, item

    # 3) Order number (RM-XXXXXXXX)
    order = (
        Order.objects.select_related("user", "courier", "courier__courier_profile")
        .prefetch_related("items__product__images", "history__changed_by")
        .filter(order_number__iexact=code)
        .first()
    )
    if order:
        return order, order.items.first()

    # 4) Product SKU (only match when unique within active courier's orders — caller handles ownership)
    try:
        parsed_uuid = uuid.UUID(code)
    except ValueError:
        return None, None

    order = (
        Order.objects.select_related("user", "courier", "courier__courier_profile")
        .prefetch_related("items__product__images", "history__changed_by")
        .filter(pk=parsed_uuid)
        .first()
    )
    if order:
        return order, order.items.first()

    item = (
        OrderItem.objects.select_related(
            "order", "order__user", "order__courier", "order__courier__courier_profile", "product"
        )
        .filter(pk=parsed_uuid)
        .first()
    )
    if item:
        return item.order, item

    return None, None


def _build_scan_item_snapshot(
    order: Order,
    item: OrderItem | None,
    courier: CustomUser | None,
    request=None,
) -> dict:
    if item is not None:
        return {
            "order_item_id": str(item.id),
            "barcode_code": item.barcode_code or "",
            "product_id": str(item.product_id) if item.product_id else None,
            "product_name": item.product_name_snapshot,
            "product_sku": item.product_sku_snapshot,
            "product_image": _get_product_image_url(item.product, request=request),
            "unit_price": f"{item.unit_price_snapshot:.2f}",
            "quantity": item.quantity,
            "sold_quantity": item.sold_quantity,
            "returned_quantity": item.returned_quantity,
            "remaining_quantity": item.remaining_quantity,
            "assigned_amount": f"{item.total_price_snapshot:.2f}",
            "returned_amount": f"{item.returned_amount:.2f}",
            "net_amount": f"{item.net_amount:.2f}",
            "item_status": item.item_status,
            "item_status_display": item.get_item_status_display(),
            "order_id": str(order.id),
            "order_number": order.order_number,
            "order_status": order.status,
            "order_status_display": order.get_status_display(),
            "courier_name": courier.full_name if courier else (order.courier.full_name if order.courier else "Biriktirilmagan"),
        }
    return {
        "order_item_id": None,
        "barcode_code": "",
        "product_id": None,
        "product_name": f"Buyurtma #{order.order_number}",
        "product_sku": "",
        "product_image": None,
        "unit_price": f"{order.final_amount:.2f}",
        "quantity": sum(i.quantity for i in order.items.all()),
        "sold_quantity": sum(i.sold_quantity for i in order.items.all()),
        "returned_quantity": sum(i.returned_quantity for i in order.items.all()),
        "remaining_quantity": sum(i.remaining_quantity for i in order.items.all()),
        "assigned_amount": f"{order.total_products_amount:.2f}",
        "returned_amount": "0.00",
        "net_amount": f"{order.total_products_amount:.2f}",
        "item_status": order.status,
        "item_status_display": order.get_status_display(),
        "order_id": str(order.id),
        "order_number": order.order_number,
        "order_status": order.status,
        "order_status_display": order.get_status_display(),
        "courier_name": courier.full_name if courier else (order.courier.full_name if order.courier else "Biriktirilmagan"),
    }


@transaction.atomic
def record_courier_payment(
    *,
    courier_id,
    amount: Decimal,
    payment_method: str,
    actor: CustomUser,
    comment: str = "",
) -> CourierPayment:
    """Record a payment from a courier and append an immutable ledger entry."""
    if amount <= Decimal("0.00"):
        raise ValidationError({"amount": "To‘lov summasi 0 dan katta bo‘lishi kerak."})

    courier = CustomUser.objects.select_for_update().filter(
        pk=courier_id, role=UserRole.COURIER
    ).first()
    if not courier:
        raise ValidationError({"courier": "Kuryer topilmadi."})

    payment = CourierPayment.objects.create(
        courier=courier,
        amount=amount,
        payment_method=payment_method,
        recorded_by=actor,
        comment=comment.strip(),
    )

    balance_after = _current_debt_decimal(courier)
    CourierLedgerEntry.objects.create(
        courier=courier,
        entry_type=CourierLedgerEntryType.PAYMENT,
        quantity=0,
        amount=amount,
        balance_after=balance_after,
        actor=actor,
        note=comment.strip() or f"Kuryer to‘lovi ({payment.get_payment_method_display()})",
    )
    return payment


@transaction.atomic
def process_qr_or_barcode_scan(
    *,
    raw_code: str,
    actor: CustomUser,
    action: str = "dispatch",
    return_quantity: int | None = None,
    mark_paid: bool = True,
    comment: str = "",
    request=None,
) -> dict:
    """Atomically resolve and process a QR/barcode scan with double-scan protection.

    Actions:
      - "inspect": view info only (no status mutation)
      - "dispatch": auto-transition NEW/CONFIRMED/PREPARING/ASSIGNED -> ON_THE_WAY ("Yetkazilmoqda")
      - "deliver": mark order/item as DELIVERED / SOLD
      - "return": mark item (partial or full) as RETURNED, restore stock, deduct courier debt
    """
    action = (action or "dispatch").strip().lower()
    if action not in ("inspect", "dispatch", "deliver", "return"):
        raise ValidationError("Noto‘g‘ri skanerlash amali.")

    order_unlocked, item_unlocked = _resolve_scan_target(raw_code)
    if not order_unlocked:
        raise ValidationError("QR kod, shtrix-kod yoki buyurtma ID topilmadi.")

    order = Order.objects.select_for_update().get(pk=order_unlocked.pk)
    target_item = (
        OrderItem.objects.select_for_update().get(pk=item_unlocked.pk)
        if item_unlocked
        else None
    )

    # Authorization: couriers can only scan their own assigned orders
    if actor.is_courier and order.courier_id != actor.id:
        raise PermissionDenied("Ushbu buyurtma sizga biriktirilmagan!")

    courier_user = order.courier if order.courier_id else (actor if actor.is_courier else None)
    now = timezone.now()
    old_order_status = order.status
    old_item_status = target_item.item_status if target_item else order.status
    qty_affected = 0
    amount_affected = Decimal("0.00")
    scan_action_type = ScanActionType.CHECK
    scan_message = "Ma’lumotlar topildi."

    if action == "dispatch":
        scan_action_type = ScanActionType.DISPATCH
        if order.status in (OrderStatus.CANCELLED, OrderStatus.RETURNED):
            raise ValidationError(
                f"Buyurtma '{order.get_status_display()}' holatida. Uni yetkazishga chiqarib bo‘lmaydi."
            )
        if order.status == OrderStatus.DELIVERED:
            scan_message = "Bu buyurtma allaqachon yetkazilgan (sotilgan)."
        elif order.status == OrderStatus.ON_THE_WAY:
            scan_message = "Bu buyurtma allaqachon 'Yetkazilmoqda' holatida."
        else:
            order.status = OrderStatus.ON_THE_WAY
            order.dispatched_at = now
            if not order.courier_id and actor.is_courier:
                order.courier = actor
                order.assigned_at = now
            order.save(update_fields=["status", "dispatched_at", "courier", "assigned_at", "updated_at"])

            for it in order.items.select_for_update().all():
                if it.item_status in (OrderItemStatus.NEW, OrderItemStatus.PREPARING):
                    it.item_status = OrderItemStatus.DELIVERING
                    it.dispatched_at = now
                    it.save(update_fields=["item_status", "dispatched_at", "updated_at"])
                    qty_affected += it.remaining_quantity
                    amount_affected += it.net_amount

            if target_item:
                target_item.refresh_from_db()

            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_order_status,
                new_status=OrderStatus.ON_THE_WAY,
                changed_by=actor,
                comment=comment or f"QR/shtrix-kod skanerlandi ({raw_code}) — Yetkazilmoqda",
            )
            transaction.on_commit(
                lambda: notify_customer_order_status(order, old_order_status, OrderStatus.ON_THE_WAY)
            )
            scan_message = "Skaner muvaffaqiyatli! Status avtomatik 'Yetkazilmoqda' ga o‘zgartirildi."

    elif action == "deliver":
        scan_action_type = ScanActionType.DELIVER
        if order.status in (OrderStatus.CANCELLED, OrderStatus.RETURNED):
            raise ValidationError(
                f"Buyurtma '{order.get_status_display()}' holatida. Uni yetkazildi deb belgilab bo‘lmaydi."
            )
        if order.status == OrderStatus.DELIVERED:
            scan_message = "Bu buyurtma allaqachon yetkazib berilgan."
        else:
            for it in order.items.select_for_update().all():
                remaining = max(0, it.quantity - it.returned_quantity)
                if remaining > 0:
                    it.sold_quantity = remaining
                    it.item_status = OrderItemStatus.SOLD
                    it.sold_at = now
                    it.save(update_fields=["sold_quantity", "item_status", "sold_at", "updated_at"])
                    qty_affected += remaining
                    amount_affected += it.unit_price_snapshot * remaining
            if target_item:
                target_item.refresh_from_db()

            order.status = OrderStatus.DELIVERED
            order.delivered_at = now
            if mark_paid:
                order.payment_status = PaymentStatus.PAID
            if order.qr_code_image:
                order.qr_code_image.delete(save=False)
                order.qr_code_image = None
            order.qr_code_token = None
            order.save()

            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_order_status,
                new_status=OrderStatus.DELIVERED,
                changed_by=actor,
                comment=comment or f"QR/shtrix-kod ({raw_code}) orqali sotildi/topshirildi",
            )
            transaction.on_commit(
                lambda: notify_customer_order_status(order, old_order_status, OrderStatus.DELIVERED)
            )
            scan_message = "Buyurtma yetkazib berildi va sotildi deb belgilandi!"

    elif action == "return":
        scan_action_type = ScanActionType.RETURN
        if order.status == OrderStatus.CANCELLED:
            raise ValidationError("Bekor qilingan buyurtmani qaytarib bo‘lmaydi.")

        # Determine which items to return
        items_to_process = (
            [target_item]
            if target_item is not None
            else list(order.items.select_for_update().all())
        )

        # Double-scan protection: refuse if nothing left to return
        available_to_return = sum(
            max(0, it.quantity - it.returned_quantity) for it in items_to_process
        )
        if available_to_return <= 0:
            raise ValidationError(
                "Bu mahsulot allaqachon qaytarilgan! Qayta skanerlash orqali qarzdorlikni kamaytirib bo‘lmaydi."
            )

        if return_quantity is not None:
            req_qty = int(return_quantity)
            if req_qty <= 0:
                raise ValidationError("Qaytariladigan son kamida 1 bo‘lishi kerak.")
            if target_item is not None and req_qty > target_item.remaining_quantity:
                raise ValidationError(
                    f"Faqat {target_item.remaining_quantity} dona qaytarish mumkin "
                    f"(allaqachon {target_item.returned_quantity} dona qaytarilgan)."
                )
            if target_item is None and req_qty > available_to_return:
                raise ValidationError(
                    f"Jami faqat {available_to_return} dona qaytarish mumkin."
                )
            remaining_to_allocate = req_qty
        else:
            remaining_to_allocate = available_to_return

        for it in items_to_process:
            if remaining_to_allocate <= 0:
                break
            can_return = max(0, it.quantity - it.returned_quantity)
            if can_return <= 0:
                continue
            ret_qty = min(can_return, remaining_to_allocate)
            remaining_to_allocate -= ret_qty

            it.returned_quantity += ret_qty
            # Adjust sold_quantity if order was previously marked DELIVERED
            if it.sold_quantity > it.quantity - it.returned_quantity:
                it.sold_quantity = max(0, it.quantity - it.returned_quantity)
            if it.returned_quantity >= it.quantity:
                it.item_status = OrderItemStatus.RETURNED
                it.returned_at = now
            it.save(
                update_fields=[
                    "returned_quantity",
                    "sold_quantity",
                    "item_status",
                    "returned_at",
                    "updated_at",
                ]
            )

            # Restock product atomically so returned units can be resold!
            if it.product_id:
                product = Product.objects.select_for_update().get(pk=it.product_id)
                product.stock_quantity += ret_qty
                product.sales_count = max(0, product.sales_count - ret_qty)
                product.save(update_fields=["stock_quantity", "sales_count", "updated_at"])

            delta_amount = it.unit_price_snapshot * ret_qty
            qty_affected += ret_qty
            amount_affected += delta_amount

            if courier_user:
                balance_after = _current_debt_decimal(courier_user)
                CourierLedgerEntry.objects.create(
                    courier=courier_user,
                    order=order,
                    order_item=it,
                    entry_type=CourierLedgerEntryType.RETURNED,
                    quantity=ret_qty,
                    amount=delta_amount,
                    balance_after=balance_after,
                    actor=actor,
                    note=(
                        comment
                        or f"{it.product_name_snapshot} × {ret_qty} qaytarildi (QR/shtrix-kod: {raw_code})"
                    ),
                )

        if target_item:
            target_item.refresh_from_db()

        # Check if all items in the order are now fully returned
        all_returned = all(
            it.returned_quantity >= it.quantity for it in order.items.all()
        )
        if all_returned:
            order.status = OrderStatus.RETURNED
            order.returned_at = now
            if order.qr_code_image:
                order.qr_code_image.delete(save=False)
                order.qr_code_image = None
            order.qr_code_token = None
            order.save(update_fields=["status", "returned_at", "qr_code_image", "qr_code_token", "updated_at"])
            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_order_status,
                new_status=OrderStatus.RETURNED,
                changed_by=actor,
                comment=comment or f"Barcha mahsulotlar qaytarildi ({qty_affected} dona)",
            )
            transaction.on_commit(
                lambda: notify_customer_order_status(order, old_order_status, OrderStatus.RETURNED)
            )
        else:
            OrderStatusHistory.objects.create(
                order=order,
                old_status=old_order_status,
                new_status=order.status,
                changed_by=actor,
                comment=comment or f"Qisman qaytarildi: {qty_affected} dona ({amount_affected:,.0f} so‘m)",
            )

        scan_message = (
            f"{qty_affected} dona mahsulot 'Qaytib keldi' deb belgilandi va omborga qaytarildi! "
            f"Qarzdorlikdan {amount_affected:,.0f} so‘m ayirildi."
        ).replace(",", " ")

    # Always write scan history for traceability
    ScanHistory.objects.create(
        order=order,
        order_item=target_item,
        courier=courier_user,
        scanned_by=actor,
        scan_action=scan_action_type,
        scanned_code=raw_code[:160],
        old_status=old_item_status,
        new_status=target_item.item_status if target_item else order.status,
        quantity_affected=qty_affected,
        amount_affected=amount_affected,
        note=scan_message,
    )

    refreshed_order = (
        Order.objects.select_related("user", "courier", "courier__courier_profile")
        .prefetch_related("items__product__images", "history__changed_by")
        .get(pk=order.pk)
    )
    courier_finance = calculate_courier_finance(courier_user) if courier_user else None

    return {
        "verified": True,
        "action": action,
        "message": scan_message,
        "quantity_affected": qty_affected,
        "amount_affected": f"{amount_affected:.2f}",
        "item_summary": _build_scan_item_snapshot(
            refreshed_order, target_item, courier_user, request=request
        ),
        "courier_finance": courier_finance,
        "order": refreshed_order,
    }
