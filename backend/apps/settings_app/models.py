"""Singleton StoreSetting model for platform configuration."""
from decimal import Decimal

from django.db import models


class StoreSetting(models.Model):
    """Store-wide configuration managed from the Admin Dashboard."""

    store_name = models.CharField(max_length=150, default="RivoMall")
    store_logo = models.ImageField(upload_to="store/", null=True, blank=True)
    tagline = models.CharField(
        max_length=255,
        default="Zamonaviy va ishonchli online savdo platformasi",
    )
    support_phone = models.CharField(max_length=30, default="+998901234567")
    support_email = models.EmailField(blank=True, default="support@rivomall.uz")
    address = models.TextField(
        default="Toshkent shahri, Amir Temur shoh ko‘chasi, 108"
    )
    working_hours = models.CharField(
        max_length=120, default="09:00 - 22:00 (Har kuni)"
    )
    telegram_support_username = models.CharField(
        max_length=100, default="@rivomall_support"
    )

    delivery_base_fee = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("25000.00")
    )
    free_delivery_threshold = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    region_delivery_fees = models.JSONField(default=dict, blank=True)

    cash_payment_enabled = models.BooleanField(default=True)
    card_payment_enabled = models.BooleanField(default=True)

    telegram_notifications_enabled = models.BooleanField(default=True)
    telegram_admin_chat_id = models.CharField(max_length=64, blank=True, default="")

    is_store_open = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "store_settings"
        verbose_name = "Store Setting"
        verbose_name_plural = "Store Settings"

    @classmethod
    def get_solo(cls) -> "StoreSetting":
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def calculate_delivery_fee(self, subtotal: Decimal, region: str = "") -> Decimal:
        if region and isinstance(self.region_delivery_fees, dict):
            raw_fee = self.region_delivery_fees.get(region)
            if raw_fee is not None and str(raw_fee).strip() != "":
                try:
                    parsed = Decimal(str(raw_fee))
                    if parsed >= Decimal("0.00"):
                        return parsed.quantize(Decimal("0.01"))
                except Exception:
                    pass
        return self.delivery_base_fee

    def __str__(self) -> str:
        return self.store_name
