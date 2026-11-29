"""Views for public and admin store settings."""
from drf_spectacular.utils import extend_schema
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAdminRole

from .models import StoreSetting
from .serializers import AdminStoreSettingSerializer, PublicStoreSettingSerializer


class PublicStoreSettingView(APIView):
    """Retrieve public store information, delivery fee rules, and payment options."""

    permission_classes = (AllowAny,)

    @extend_schema(
        tags=["Store Settings"],
        summary="Get public store configuration",
        responses={200: PublicStoreSettingSerializer},
    )
    def get(self, request):
        setting = StoreSetting.get_solo()
        return Response(
            PublicStoreSettingSerializer(setting, context={"request": request}).data
        )


class AdminStoreSettingView(APIView):
    """Retrieve or update store settings (Admin only)."""

    permission_classes = (IsAdminRole,)
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    @extend_schema(
        tags=["Admin - Settings"],
        summary="Get full store settings",
        responses={200: AdminStoreSettingSerializer},
    )
    def get(self, request):
        setting = StoreSetting.get_solo()
        return Response(
            AdminStoreSettingSerializer(setting, context={"request": request}).data
        )

    @extend_schema(
        tags=["Admin - Settings"],
        summary="Update store settings",
        request=AdminStoreSettingSerializer,
        responses={200: AdminStoreSettingSerializer},
    )
    def patch(self, request):
        setting = StoreSetting.get_solo()
        serializer = AdminStoreSettingSerializer(
            setting,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
