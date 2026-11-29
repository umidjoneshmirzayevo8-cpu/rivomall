"""Django Admin registrations for catalog models."""
from django.contrib import admin

from .models import Brand, Category, Product, ProductImage


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 1


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "parent", "is_active", "is_popular", "display_order")
    list_filter = ("is_active", "is_popular")
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Brand)
class BrandAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "sku",
        "category",
        "brand",
        "price",
        "discount_price",
        "stock_quantity",
        "is_active",
        "is_featured",
    )
    list_filter = ("is_active", "is_featured", "is_new_arrival", "is_best_seller", "category", "brand")
    search_fields = ("name", "sku")
    prepopulated_fields = {"slug": ("name",)}
    inlines = (ProductImageInline,)
