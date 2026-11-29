"""Django Admin registration for notifications."""
from django.contrib import admin

from .models import Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("order_number", "event_type", "chat_id", "is_sent", "created_at")
    list_filter = ("event_type", "is_sent")
    search_fields = ("order_number", "chat_id", "message")
    readonly_fields = ("id", "created_at", "updated_at", "sent_at")
