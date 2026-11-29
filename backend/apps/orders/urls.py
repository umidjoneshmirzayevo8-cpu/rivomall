"""URL routing for Cart, Orders, QR Verification, and Admin Order Control."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminDashboardStatsView,
    AdminMonthlyStatisticsView,
    AdminOrderViewSet,
    BotAdminAssignOrderView,
    BotAdminCancelOrderView,
    CartAddView,
    CartClearView,
    CartMergeView,
    CartUpdateView,
    CartView,
    CheckoutView,
    CustomerOrderViewSet,
    VerifyOrderQRView,
)

customer_router = DefaultRouter()
customer_router.register("my", CustomerOrderViewSet, basename="customer-orders")

admin_router = DefaultRouter()
admin_router.register("orders", AdminOrderViewSet, basename="admin-orders")

urlpatterns = [
    # Cart
    path("cart/", CartView.as_view(), name="cart-detail"),
    path("cart/add/", CartAddView.as_view(), name="cart-add"),
    path("cart/update/", CartUpdateView.as_view(), name="cart-update"),
    path("cart/clear/", CartClearView.as_view(), name="cart-clear"),
    path("cart/merge/", CartMergeView.as_view(), name="cart-merge"),
    # Customer Checkout & Orders
    path("checkout/", CheckoutView.as_view(), name="order-checkout"),
    path("", include(customer_router.urls)),
    # QR Code verification
    path("verify-qr/<path:token>/", VerifyOrderQRView.as_view(), name="order-verify-qr"),
    # Admin Analytics & Order Management
    path("admin/stats/", AdminDashboardStatsView.as_view(), name="admin-stats"),
    path("admin/statistics/", AdminMonthlyStatisticsView.as_view(), name="admin-statistics"),
    path("admin/", include(admin_router.urls)),
    # Telegram Bot Admin Actions
    path("bot-admin/assign/", BotAdminAssignOrderView.as_view(), name="bot-admin-assign"),
    path("bot-admin/cancel/", BotAdminCancelOrderView.as_view(), name="bot-admin-cancel"),
]
