"""Courier financial accounting, payment records, ledger entries, and QR/barcode scan history."""
from decimal import Decimal
import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel


class CourierPaymentMethod(models.TextChoices):
    CASH = "CASH", "Naqd pul"
    CARD = "CARD", "Karta / O‘tkazma"


class CourierLedgerEntryType(models.TextChoices):
    ASSIGNED = "ASSIGNED", "Mahsulot berildi"
    RETURNED = "RETURNED", "Mahsulot qaytarildi"
    PAYMENT = "PAYMENT", "To‘lov qabul qilindi"
    CANCELLED = "CANCELLED", "Buyurtma bekor qilindi"


class ScanActionType(models.TextChoices):
    CHECK = "CHECK", "Tekshirildi"
    DISPATCH = "DISPATCH", "Yetkazilmoqda"
    DELIVER = "DELIVER", "Sotildi / Yetkazildi"
    RETURN = "RETURN", "Qaytib keldi"


class CourierPayment(TimeStampedModel):
    """Money paid by a courier toward their product debt."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    courier = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="courier_payments",
    )
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    payment_method = models.CharField(
        max_length=16,
        choices=CourierPaymentMethod.choices,
        default=CourierPaymentMethod.CASH,
    )
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_courier_payments",
    )
    comment = models.TextField(blank=True, default="")

    class Meta:
        db_table = "courier_payments"
        verbose_name = "Courier Payment"
        verbose_name_plural = "Courier Payments"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=Decimal("0.00")),
                name="courier_payment_amount_gt_0",
            )
        ]

    def __str__(self) -> str:
        return f"{self.courier.full_name} — {self.amount} ({self.payment_method})"


class CourierLedgerEntry(models.Model):
    """Immutable audit log of every change to a courier's debt balance."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    courier = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="ledger_entries",
    )
    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="courier_ledger_entries",
    )
    order_item = models.ForeignKey(
        "orders.OrderItem",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="courier_ledger_entries",
    )
    entry_type = models.CharField(
        max_length=20,
        choices=CourierLedgerEntryType.choices,
        db_index=True,
    )
    quantity = models.PositiveIntegerField(default=0)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    balance_after = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="performed_ledger_entries",
    )
    note = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "courier_ledger_entries"
        verbose_name = "Courier Ledger Entry"
        verbose_name_plural = "Courier Ledger Entries"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.courier.full_name}: {self.entry_type} {self.amount}"


class ScanHistory(models.Model):
    """Full audit trail of every QR/barcode scan performed in the system."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="scan_logs",
    )
    order_item = models.ForeignKey(
        "orders.OrderItem",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="scan_logs",
    )
    courier = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="courier_scan_logs",
    )
    scanned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="performed_scan_logs",
    )
    scan_action = models.CharField(
        max_length=20,
        choices=ScanActionType.choices,
        db_index=True,
    )
    scanned_code = models.CharField(max_length=160)
    old_status = models.CharField(max_length=24, blank=True, default="")
    new_status = models.CharField(max_length=24, blank=True, default="")
    quantity_affected = models.PositiveIntegerField(default=0)
    amount_affected = models.DecimalField(
        max_digits=14, decimal_places=2, default=Decimal("0.00")
    )
    note = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "courier_scan_history"
        verbose_name = "Scan History"
        verbose_name_plural = "Scan Histories"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.scan_action} [{self.scanned_code}] -> {self.new_status}"
