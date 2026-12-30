"""URL routing for Cart, Orders, QR Verification, and Admin Order Control."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .targetolog_views import (
    AdminTargetologsOverviewView,
    TargetologAdSpendDetailView,
    TargetologAdSpendView,
    TargetologDashboardView,
)
from .tracking import AdminTargetAnalyticsView, TrackAdVisitView
from .views import (
    AdminDashboardStatsView,
    AdminMarkOrdersPrintedView,
    AdminMonthlyStatisticsView,
    AdminOrderBatchReceiptsView,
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
    # Advertising / UTM Tracking & Target Analytics
    path("track-visit/", TrackAdVisitView.as_view(), name="ad-track-visit"),
    path("admin/target-analytics/", AdminTargetAnalyticsView.as_view(), name="admin-target-analytics"),
    path("admin/targetologs-overview/", AdminTargetologsOverviewView.as_view(), name="admin-targetologs-overview"),
    # Targetolog Personal Dashboard & Ad Spend
    path("targetolog/dashboard/", TargetologDashboardView.as_view(), name="targetolog-dashboard"),
    path("targetolog/spends/", TargetologAdSpendView.as_view(), name="targetolog-spends"),
    path("targetolog/spends/<uuid:pk>/", TargetologAdSpendDetailView.as_view(), name="targetolog-spend-detail"),
    # Admin Analytics & Order Management
    path("admin/stats/", AdminDashboardStatsView.as_view(), name="admin-stats"),
    path("admin/statistics/", AdminMonthlyStatisticsView.as_view(), name="admin-statistics"),
    path("admin/batch-receipts/", AdminOrderBatchReceiptsView.as_view(), name="admin-batch-receipts"),
    path("admin/mark-printed/", AdminMarkOrdersPrintedView.as_view(), name="admin-mark-printed"),
    path("admin/", include(admin_router.urls)),
    # Telegram Bot Admin Actions
    path("bot-admin/assign/", BotAdminAssignOrderView.as_view(), name="bot-admin-assign"),
    path("bot-admin/cancel/", BotAdminCancelOrderView.as_view(), name="bot-admin-cancel"),
]
