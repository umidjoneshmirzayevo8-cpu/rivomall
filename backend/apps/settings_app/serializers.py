"""Serializers for public and admin store settings."""
from rest_framework import serializers

from apps.common.serializers import MultipartSafeModelSerializer

from .models import StoreSetting


class PublicStoreSettingSerializer(serializers.ModelSerializer):
    """Public storefront settings excluding internal admin Telegram secrets."""

    class Meta:
        model = StoreSetting
        fields = (
            "store_name",
            "store_logo",
            "tagline",
            "support_phone",
            "support_email",
            "address",
            "working_hours",
            "telegram_support_username",
            "delivery_base_fee",
            "free_delivery_threshold",
            "cash_payment_enabled",
            "card_payment_enabled",
            "is_store_open",
        )


class AdminStoreSettingSerializer(MultipartSafeModelSerializer):
    """Full settings serializer for Admin Dashboard."""

    class Meta:
        model = StoreSetting
        fields = (
            "id",
            "store_name",
            "store_logo",
            "tagline",
            "support_phone",
            "support_email",
            "address",
            "working_hours",
            "telegram_support_username",
            "delivery_base_fee",
            "free_delivery_threshold",
            "cash_payment_enabled",
            "card_payment_enabled",
            "telegram_notifications_enabled",
            "telegram_admin_chat_id",
            "is_store_open",
            "updated_at",
        )
        read_only_fields = ("id", "updated_at")
