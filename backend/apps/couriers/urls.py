"""URL routing for Courier Dashboard APIs."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import CourierOrderViewSet, CourierStatsView, CourierVerifyQRView

router = DefaultRouter()
router.register("orders", CourierOrderViewSet, basename="courier-orders")

urlpatterns = [
    path("stats/", CourierStatsView.as_view(), name="courier-stats"),
    path("verify-qr/", CourierVerifyQRView.as_view(), name="courier-verify-qr"),
    path("", include(router.urls)),
]
