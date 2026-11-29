"""Notification audit log model."""
from django.conf import settings
from django.db import models

from apps.common.models import TimeStampedModel


class NotificationEventType(models.TextChoices):
    NEW_ORDER = "NEW_ORDER", "Yangi buyurtma"
    COURIER_ASSIGNED = "COURIER_ASSIGNED", "Kuryer biriktirildi"
    STATUS_CHANGED = "STATUS_CHANGED", "Buyurtma holati o‘zgardi"
    ORDER_DELIVERED = "ORDER_DELIVERED", "Buyurtma yetkazildi"
    ORDER_CANCELLED = "ORDER_CANCELLED", "Buyurtma bekor qilindi"


class Notification(TimeStampedModel):
    """Persisted record of outgoing Telegram/system notifications."""

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notifications",
    )
    chat_id = models.CharField(max_length=64, blank=True, default="")
    event_type = models.CharField(
        max_length=32, choices=NotificationEventType.choices, db_index=True
    )
    order_number = models.CharField(max_length=40, db_index=True)
    message = models.TextField()
    is_sent = models.BooleanField(default=False)
    error_message = models.TextField(blank=True, default="")
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "notifications"
        verbose_name = "Notification"
        verbose_name_plural = "Notifications"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"[{self.event_type}] {self.order_number} (sent={self.is_sent})"
