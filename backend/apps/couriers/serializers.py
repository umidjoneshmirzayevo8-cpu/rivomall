"""Serializers for courier order status updates, QR/barcode scanning, finance, and payments."""
from decimal import Decimal

from rest_framework import serializers

from apps.orders.models import OrderStatus

from .models import (
    CourierLedgerEntry,
    CourierPayment,
    CourierPaymentMethod,
    ScanHistory,
)


class CourierStatusUpdateSerializer(serializers.Serializer):
    """Courier allowed delivery transitions: ON_THE_WAY, DELIVERED, or RETURNED."""

    status = serializers.ChoiceField(
        choices=[
            (OrderStatus.ON_THE_WAY, "Yetkazilmoqda"),
            (OrderStatus.DELIVERED, "Yetkazildi"),
            (OrderStatus.RETURNED, "Qaytib keldi"),
        ]
    )
    verification_code = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    comment = serializers.CharField(required=False, allow_blank=True, default="")
    mark_paid = serializers.BooleanField(default=True)


class CourierQRConfirmSerializer(serializers.Serializer):
    """Verify an order QR code, order ID, or item barcode and execute scan action."""

    qr_token = serializers.CharField()
    action = serializers.ChoiceField(
        choices=[
            ("inspect", "Tekshirish"),
            ("dispatch", "Yetkazilmoqda"),
            ("deliver", "Sotildi / Yetkazildi"),
            ("return", "Qaytib keldi"),
        ],
        required=False,
        default=None,
        allow_null=True,
    )
    confirm_delivery = serializers.BooleanField(default=False)
    return_quantity = serializers.IntegerField(
        required=False, allow_null=True, min_value=1
    )
    mark_paid = serializers.BooleanField(default=True)
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class CourierPaymentSerializer(serializers.ModelSerializer):
    courier_name = serializers.CharField(source="courier.full_name", read_only=True)
    recorded_by_name = serializers.CharField(
        source="recorded_by.full_name", read_only=True, allow_null=True
    )
    payment_method_display = serializers.CharField(
        source="get_payment_method_display", read_only=True
    )

    class Meta:
        model = CourierPayment
        fields = (
            "id",
            "courier",
            "courier_name",
            "amount",
            "payment_method",
            "payment_method_display",
            "recorded_by",
            "recorded_by_name",
            "comment",
            "created_at",
        )


class CourierPaymentCreateSerializer(serializers.Serializer):
    courier_id = serializers.UUIDField()
    amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal("0.01")
    )
    payment_method = serializers.ChoiceField(
        choices=CourierPaymentMethod.choices,
        default=CourierPaymentMethod.CASH,
    )
    comment = serializers.CharField(required=False, allow_blank=True, default="")


class CourierLedgerEntrySerializer(serializers.ModelSerializer):
    courier_name = serializers.CharField(source="courier.full_name", read_only=True)
    order_number = serializers.CharField(
        source="order.order_number", read_only=True, allow_null=True
    )
    product_name = serializers.CharField(
        source="order_item.product_name_snapshot", read_only=True, allow_null=True
    )
    entry_type_display = serializers.CharField(
        source="get_entry_type_display", read_only=True
    )
    actor_name = serializers.CharField(
        source="actor.full_name", read_only=True, allow_null=True
    )

    class Meta:
        model = CourierLedgerEntry
        fields = (
            "id",
            "courier",
            "courier_name",
            "order",
            "order_number",
            "order_item",
            "product_name",
            "entry_type",
            "entry_type_display",
            "quantity",
            "amount",
            "balance_after",
            "actor",
            "actor_name",
            "note",
            "created_at",
        )


class ScanHistorySerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(
        source="order.order_number", read_only=True, allow_null=True
    )
    product_name = serializers.CharField(
        source="order_item.product_name_snapshot", read_only=True, allow_null=True
    )
    barcode_code = serializers.CharField(
        source="order_item.barcode_code", read_only=True, allow_null=True
    )
    courier_name = serializers.CharField(
        source="courier.full_name", read_only=True, allow_null=True
    )
    scanned_by_name = serializers.CharField(
        source="scanned_by.full_name", read_only=True, allow_null=True
    )
    scan_action_display = serializers.CharField(
        source="get_scan_action_display", read_only=True
    )

    class Meta:
        model = ScanHistory
        fields = (
            "id",
            "order",
            "order_number",
            "order_item",
            "product_name",
            "barcode_code",
            "courier",
            "courier_name",
            "scanned_by",
            "scanned_by_name",
            "scan_action",
            "scan_action_display",
            "scanned_code",
            "old_status",
            "new_status",
            "quantity_affected",
            "amount_affected",
            "note",
            "created_at",
        )
