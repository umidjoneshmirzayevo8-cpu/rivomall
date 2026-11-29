"""Django Admin registrations for orders and carts."""
from django.contrib import admin

from .models import Cart, CartItem, Order, OrderItem, OrderStatusHistory


class CartItemInline(admin.TabularInline):
    model = CartItem
    extra = 0


@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = ("user", "updated_at")
    inlines = (CartItemInline,)


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = (
        "product_name_snapshot",
        "product_sku_snapshot",
        "unit_price_snapshot",
        "quantity",
        "total_price_snapshot",
    )


class OrderHistoryInline(admin.TabularInline):
    model = OrderStatusHistory
    extra = 0
    readonly_fields = ("old_status", "new_status", "changed_by", "comment", "created_at")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "order_number",
        "customer_name",
        "customer_phone",
        "status",
        "payment_method",
        "payment_status",
        "final_amount",
        "courier",
        "created_at",
    )
    list_filter = ("status", "payment_method", "payment_status")
    search_fields = ("order_number", "customer_name", "customer_phone")
    readonly_fields = ("id", "order_number", "qr_code_token", "created_at", "updated_at")
    inlines = (OrderItemInline, OrderHistoryInline)
