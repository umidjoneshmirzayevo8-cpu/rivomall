"""URL routing for catalog & inventory endpoints."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminBrandViewSet,
    AdminCategoryViewSet,
    AdminProductImageViewSet,
    AdminProductViewSet,
    HomeCatalogView,
    PublicBrandViewSet,
    PublicCategoryViewSet,
    PublicProductViewSet,
)

public_router = DefaultRouter()
public_router.register("categories", PublicCategoryViewSet, basename="public-categories")
public_router.register("brands", PublicBrandViewSet, basename="public-brands")
public_router.register("products", PublicProductViewSet, basename="public-products")

admin_router = DefaultRouter()
admin_router.register("categories", AdminCategoryViewSet, basename="admin-categories")
admin_router.register("brands", AdminBrandViewSet, basename="admin-brands")
admin_router.register("products", AdminProductViewSet, basename="admin-products")
admin_router.register(
    "product-images", AdminProductImageViewSet, basename="admin-product-images"
)

urlpatterns = [
    path("home/", HomeCatalogView.as_view(), name="catalog-home"),
    path("", include(public_router.urls)),
    path("admin/", include(admin_router.urls)),
]
