"""Courier dashboard views enforcing strict assignment ownership."""
import uuid

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsCourierRole
from apps.orders.models import Order, OrderStatus
from apps.orders.qr_service import verify_qr_token_signature
from apps.orders.serializers import OrderDetailSerializer
from apps.orders.services import transition_order_status

from .serializers import CourierQRConfirmSerializer, CourierStatusUpdateSerializer


def _base_orders_queryset():
    return Order.objects.select_related(
        "user", "courier", "courier__courier_profile"
    ).prefetch_related("items__product", "history__changed_by")


def _courier_orders_queryset(courier_user):
    return _base_orders_queryset().filter(courier=courier_user).order_by("-created_at")


def _resolve_order_by_verification_code(raw_code: str) -> Order | None:
    """Resolve an order from a QR URL, signed QR token, order number, or order UUID."""
    cleaned = (raw_code or "").strip()
    if not cleaned:
        return None

    # 1) Signed QR URL or raw QR token (<nonce>.<sig>)
    token_candidate = cleaned.rstrip("/").split("/")[-1].strip()
    if "." in token_candidate:
        order = _base_orders_queryset().filter(qr_code_token=token_candidate).first()
        if order and verify_qr_token_signature(order.id, token_candidate):
            return order
        return None

    # 2) Order number (supports optional "ORDER:" or "#" prefix)
    order_code = cleaned
    if order_code.upper().startswith("ORDER:"):
        order_code = order_code[6:].strip()
    order_code = order_code.lstrip("#").strip()
    if not order_code:
        return None

    order = _base_orders_queryset().filter(order_number__iexact=order_code).first()
    if order:
        return order

    # 3) Order UUID
    try:
        parsed_uuid = uuid.UUID(order_code)
    except ValueError:
        return None
    return _base_orders_queryset().filter(pk=parsed_uuid).first()


class CourierStatsView(APIView):
    """Summary delivery statistics for the logged-in courier."""

    permission_classes = (IsCourierRole,)

    @extend_schema(
        tags=["Courier Dashboard"],
        summary="Get courier assigned and delivered statistics",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        qs = Order.objects.filter(courier=request.user)
        today = timezone.localdate()
        return Response(
            {
                "assigned_count": qs.filter(status=OrderStatus.ASSIGNED).count(),
                "on_the_way_count": qs.filter(status=OrderStatus.ON_THE_WAY).count(),
                "delivered_today": qs.filter(
                    status=OrderStatus.DELIVERED, delivered_at__date=today
                ).count(),
                "total_delivered": qs.filter(status=OrderStatus.DELIVERED).count(),
                "is_available": getattr(
                    getattr(request.user, "courier_profile", None),
                    "is_available",
                    True,
                ),
            }
        )


@extend_schema(tags=["Courier Dashboard"])
class CourierOrderViewSet(viewsets.ReadOnlyModelViewSet):
    """Courier endpoints strictly scoped to orders assigned to the authenticated courier."""

    permission_classes = (IsCourierRole,)
    filterset_fields = ("status", "payment_method", "payment_status")
    search_fields = ("order_number", "customer_name", "customer_phone", "delivery_address")

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Order.objects.none()
        qs = _courier_orders_queryset(self.request.user)
        if self.request.query_params.get("active_only") == "true":
            qs = qs.filter(status__in=[OrderStatus.ASSIGNED, OrderStatus.ON_THE_WAY])
        return qs

    def get_serializer_class(self):
        return OrderDetailSerializer

    @extend_schema(
        summary="Update assigned order delivery status (ON_THE_WAY or DELIVERED)",
        request=CourierStatusUpdateSerializer,
        responses={200: OrderDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="update-status")
    def update_status(self, request, pk=None):
        order = self.get_object()
        serializer = CourierStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        next_status = serializer.validated_data["status"]
        if next_status == OrderStatus.DELIVERED:
            raw_code = (serializer.validated_data.get("verification_code") or "").strip()
            if not raw_code:
                raise ValidationError(
                    {
                        "verification_code": (
                            "Buyurtma yetkazib berilganini tasdiqlash uchun QR kodni "
                            "skanerlang yoki buyurtma ID sini kiriting."
                        )
                    }
                )
            matched_order = _resolve_order_by_verification_code(raw_code)
            if not matched_order or matched_order.id != order.id:
                raise ValidationError(
                    {
                        "verification_code": (
                            "Kiritilgan QR kod yoki buyurtma ID ushbu buyurtmaga mos kelmadi."
                        )
                    }
                )

        mark_paid = (
            serializer.validated_data.get("mark_paid", True)
            if next_status == OrderStatus.DELIVERED
            else False
        )
        updated = transition_order_status(
            order=order,
            new_status=next_status,
            actor=request.user,
            comment=serializer.validated_data.get("comment", ""),
            mark_paid=mark_paid,
        )
        updated = _courier_orders_queryset(request.user).get(pk=updated.pk)
        return Response(
            OrderDetailSerializer(updated, context={"request": request}).data
        )


class CourierVerifyQRView(APIView):
    """Verify an order QR code or order ID and optionally confirm delivery as the assigned courier."""

    permission_classes = (IsCourierRole,)

    @extend_schema(
        tags=["Courier Dashboard"],
        summary="Verify QR code or order ID and optionally confirm delivery",
        request=CourierQRConfirmSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = CourierQRConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        raw_token = serializer.validated_data["qr_token"].strip()
        order = _resolve_order_by_verification_code(raw_token)
        if not order:
            raise ValidationError("QR kod yoki buyurtma ID yaroqsiz yoki topilmadi.")

        if order.courier_id != request.user.id:
            raise PermissionDenied(
                "Ushbu buyurtma sizga biriktirilmagan!"
            )

        if serializer.validated_data["confirm_delivery"] and order.status != OrderStatus.DELIVERED:
            order = transition_order_status(
                order=order,
                new_status=OrderStatus.DELIVERED,
                actor=request.user,
                comment=serializer.validated_data.get("comment")
                or "QR kod / buyurtma ID orqali topshirildi",
                mark_paid=serializer.validated_data.get("mark_paid", True),
            )
            order = _courier_orders_queryset(request.user).get(pk=order.pk)

        return Response(
            {
                "verified": True,
                "order": OrderDetailSerializer(
                    order, context={"request": request}
                ).data,
            },
            status=status.HTTP_200_OK,
        )
