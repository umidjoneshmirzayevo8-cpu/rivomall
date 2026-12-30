"""Root URL configuration for RivoMall backend."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.db import connections
from django.db.utils import OperationalError
from django.urls import include, path, re_path
from django.views.static import serve as serve_media
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .nextjs_views import serve_nextjs
from .seo_views import robots_txt, sitemap_xml


class HealthCheckView(APIView):
    """Lightweight health check verifying API and DB availability."""

    permission_classes = (AllowAny,)
    authentication_classes = ()
    throttle_classes = ()

    @extend_schema(
        tags=["System"],
        summary="Health check",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        db_ok = True
        try:
            with connections["default"].cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except OperationalError:
            db_ok = False

        http_status = (
            status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        )
        return Response(
            {"status": "ok" if db_ok else "degraded", "database": db_ok},
            status=http_status,
        )


urlpatterns = [
    path("robots.txt", robots_txt, name="robots-txt"),
    path("sitemap.xml", sitemap_xml, name="sitemap-xml"),
    path("django-admin/", admin.site.urls),
    path("api/v1/health/", HealthCheckView.as_view(), name="api-health"),
    path("api/v1/auth/", include("apps.authentication.urls")),
    path("api/v1/catalog/", include("apps.products.urls")),
    path("api/v1/settings/", include("apps.settings_app.urls")),
    path("api/v1/orders/", include("apps.orders.urls")),
    path("api/v1/courier/", include("apps.couriers.urls")),
]

# Expose OpenAPI schema & Swagger UI only in DEBUG mode or when EXPOSE_API_DOCS=True
if settings.DEBUG or getattr(settings, "EXPOSE_API_DOCS", False):
    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(), name="api-schema"),
        path(
            "api/docs/",
            SpectacularSwaggerView.as_view(url_name="api-schema"),
            name="swagger-ui",
        ),
        path(
            "api/redoc/",
            SpectacularRedocView.as_view(url_name="api-schema"),
            name="redoc",
        ),
    ]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
elif getattr(settings, "SERVE_MEDIA", False):
    urlpatterns += [
        re_path(
            r"^media/(?P<path>.*)$",
            serve_media,
            {"document_root": settings.MEDIA_ROOT},
        ),
    ]

urlpatterns += [
    re_path(r"^(?P<resource_path>.*)$", serve_nextjs, name="nextjs-frontend"),
]
