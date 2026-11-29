"""Django Admin registrations for authentication models."""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import CourierProfile, CustomerProfile, CustomUser


class CustomerProfileInline(admin.StackedInline):
    model = CustomerProfile
    can_delete = False
    extra = 0


class CourierProfileInline(admin.StackedInline):
    model = CourierProfile
    can_delete = False
    extra = 0


@admin.register(CustomUser)
class CustomUserAdmin(BaseUserAdmin):
    list_display = (
        "phone_number",
        "username",
        "full_name",
        "role",
        "telegram_id",
        "is_active",
        "date_joined",
    )
    list_filter = ("role", "is_active", "is_staff")
    search_fields = ("phone_number", "username", "full_name", "email", "telegram_username")
    ordering = ("-date_joined",)
    readonly_fields = ("id", "date_joined", "updated_at", "last_login")

    fieldsets = (
        (None, {"fields": ("id", "username", "phone_number", "password")}),
        (
            "Personal Info",
            {"fields": ("full_name", "email", "avatar", "telegram_id", "telegram_username")},
        ),
        (
            "Role & Permissions",
            {"fields": ("role", "is_active", "is_staff", "is_superuser", "groups", "user_permissions")},
        ),
        ("Important Dates", {"fields": ("last_login", "date_joined", "updated_at")}),
    )

    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": (
                    "phone_number",
                    "full_name",
                    "role",
                    "password1",
                    "password2",
                    "is_active",
                ),
            },
        ),
    )

    inlines = (CustomerProfileInline, CourierProfileInline)
