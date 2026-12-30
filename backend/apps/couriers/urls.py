"""URL routing for Courier Dashboard, Finance, Payments, and Scan History APIs."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminCourierFinanceDetailView,
    AdminCouriersFinanceSummaryView,
    AdminRecordCourierPaymentView,
    AdminScanHistoryView,
    CourierFinanceView,
    CourierOrderViewSet,
    CourierScanHistoryView,
    CourierStatsView,
    CourierVerifyQRView,
)

router = DefaultRouter()
router.register("orders", CourierOrderViewSet, basename="courier-orders")

urlpatterns = [
    path("stats/", CourierStatsView.as_view(), name="courier-stats"),
    path("finance/", CourierFinanceView.as_view(), name="courier-finance"),
    path("scan-history/", CourierScanHistoryView.as_view(), name="courier-scan-history"),
    path("verify-qr/", CourierVerifyQRView.as_view(), name="courier-verify-qr"),
    # Admin / Operator finance & scan history
    path("admin/finance/", AdminCouriersFinanceSummaryView.as_view(), name="admin-couriers-finance"),
    path("admin/finance/<uuid:courier_id>/", AdminCourierFinanceDetailView.as_view(), name="admin-courier-finance-detail"),
    path("admin/payments/", AdminRecordCourierPaymentView.as_view(), name="admin-courier-payments"),
    path("admin/scan-history/", AdminScanHistoryView.as_view(), name="admin-scan-history"),
    path("", include(router.urls)),
]
