"""Serializers for courier order status updates and QR verification."""
from rest_framework import serializers

from apps.orders.models import OrderStatus


class CourierStatusUpdateSerializer(serializers.Serializer):
    """Courier allowed delivery transitions: ON_THE_WAY, DELIVERED, or RETURNED."""

    status = serializers.ChoiceField(
        choices=[
            (OrderStatus.ON_THE_WAY, "Yo‘lda"),
            (OrderStatus.DELIVERED, "Yetkazildi"),
            (OrderStatus.RETURNED, "Qaytarildi"),
        ]
    )
    verification_code = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    comment = serializers.CharField(required=False, allow_blank=True, default="")
    mark_paid = serializers.BooleanField(default=True)


class CourierQRConfirmSerializer(serializers.Serializer):
    """Verify an order QR token/URL or order ID and optionally complete delivery."""

    qr_token = serializers.CharField()
    confirm_delivery = serializers.BooleanField(default=False)
    mark_paid = serializers.BooleanField(default=True)
    comment = serializers.CharField(required=False, allow_blank=True, default="")
