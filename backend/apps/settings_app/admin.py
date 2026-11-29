"""Django Admin registration for store settings."""
from django.contrib import admin

from .models import StoreSetting


@admin.register(StoreSetting)
class StoreSettingAdmin(admin.ModelAdmin):
    list_display = (
        "store_name",
        "support_phone",
        "delivery_base_fee",
        "free_delivery_threshold",
        "is_store_open",
        "updated_at",
    )
