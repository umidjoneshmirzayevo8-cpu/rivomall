"""Serializers for public and admin store settings."""
from decimal import Decimal, InvalidOperation
import json

from rest_framework import serializers

from django.core.exceptions import ValidationError as DjangoValidationError
from apps.common.serializers import MultipartSafeModelSerializer
from apps.common.validators import validate_uploaded_image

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
            "region_delivery_fees",
            "cash_payment_enabled",
            "card_payment_enabled",
            "is_store_open",
        )


class AdminStoreSettingSerializer(MultipartSafeModelSerializer):
    """Full settings serializer for Admin Dashboard."""

    def validate_store_logo(self, value):
        if value:
            try:
                validate_uploaded_image(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.messages) from exc
        return value

    def validate_region_delivery_fees(self, value):
        if value in (None, ""):
            return {}
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except ValueError as exc:
                raise serializers.ValidationError("Noto‘g‘ri JSON formati.") from exc
        if not isinstance(value, dict):
            raise serializers.ValidationError(
                "Viloyatlar bo‘yicha yetkazib berish narxlari lug‘at ko‘rinishida bo‘lishi kerak."
            )
        cleaned: dict[str, str] = {}
        for region_name, raw_fee in value.items():
            key = str(region_name).strip()
            if not key or raw_fee is None or str(raw_fee).strip() == "":
                continue
            try:
                fee = Decimal(str(raw_fee))
            except (InvalidOperation, ValueError) as exc:
                raise serializers.ValidationError(
                    f"«{key}» uchun noto‘g‘ri narx kiritildi."
                ) from exc
            if fee < Decimal("0.00"):
                raise serializers.ValidationError(
                    f"«{key}» yetkazib berish narxi manfiy bo‘lmasligi kerak."
                )
            cleaned[key] = f"{fee:.2f}"
        return cleaned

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
            "region_delivery_fees",
            "cash_payment_enabled",
            "card_payment_enabled",
            "telegram_notifications_enabled",
            "telegram_admin_chat_id",
            "is_store_open",
            "updated_at",
        )
        read_only_fields = ("id", "updated_at")
