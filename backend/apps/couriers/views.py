"""Courier dashboard views enforcing strict assignment ownership, finance, and scan engine."""
import uuid

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.models import CustomUser, UserRole
from apps.authentication.permissions import IsAdminOrOperator, IsCourierRole
from apps.orders.models import Order, OrderStatus
from apps.orders.qr_service import verify_qr_token_signature
from apps.orders.serializers import OrderDetailSerializer
from apps.orders.services import transition_order_status

from .finance import (
    calculate_courier_finance,
    process_qr_or_barcode_scan,
    record_courier_payment,
)
from .models import CourierLedgerEntry, CourierPayment, ScanHistory
from .serializers import (
    CourierLedgerEntrySerializer,
    CourierPaymentCreateSerializer,
    CourierPaymentSerializer,
    CourierQRConfirmSerializer,
    CourierStatusUpdateSerializer,
    ScanHistorySerializer,
)


def _base_orders_queryset():
    return Order.objects.select_related(
        "user", "courier", "courier__courier_profile"
    ).prefetch_related("items__product__images", "history__changed_by")


def _courier_orders_queryset(courier_user):
    return _base_orders_queryset().filter(courier=courier_user).order_by("-created_at")


def _resolve_order_by_verification_code(raw_code: str) -> Order | None:
    """Resolve an order from a QR URL, signed QR token, order number, or order UUID."""
    cleaned = (raw_code or "").strip()
    if not cleaned:
        return None

    token_candidate = cleaned.rstrip("/").split("/")[-1].strip()
    if "." in token_candidate:
        order = _base_orders_queryset().filter(qr_code_token=token_candidate).first()
        if order and verify_qr_token_signature(order.id, token_candidate):
            return order
        return None

    order_code = cleaned
    if order_code.upper().startswith("ORDER:"):
        order_code = order_code[6:].strip()
    order_code = order_code.lstrip("#").strip()
    if not order_code:
        return None

    order = _base_orders_queryset().filter(order_number__iexact=order_code).first()
    if order:
        return order

    try:
        parsed_uuid = uuid.UUID(order_code)
    except ValueError:
        return None
    return _base_orders_queryset().filter(pk=parsed_uuid).first()


class CourierStatsView(APIView):
    """Summary delivery & financial statistics for the logged-in courier."""

    permission_classes = (IsCourierRole,)

    @extend_schema(
        tags=["Courier Dashboard"],
        summary="Get courier assigned, delivered, and real-time finance statistics",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        qs = Order.objects.filter(courier=request.user)
        today = timezone.localdate()
        finance = calculate_courier_finance(request.user)
        return Response(
            {
                "assigned_count": qs.filter(status=OrderStatus.ASSIGNED).count(),
                "on_the_way_count": qs.filter(status=OrderStatus.ON_THE_WAY).count(),
                "delivered_today": qs.filter(
                    status=OrderStatus.DELIVERED, delivered_at__date=today
                ).count(),
                "total_delivered": qs.filter(status=OrderStatus.DELIVERED).count(),
                "returned_count": qs.filter(status=OrderStatus.RETURNED).count(),
                "is_available": getattr(
                    getattr(request.user, "courier_profile", None),
                    "is_available",
                    True,
                ),
                "finance": finance,
            }
        )


class CourierFinanceView(APIView):
    """Real-time debt calculation, payments, and ledger entries for the logged-in courier."""

    permission_classes = (IsCourierRole,)

    @extend_schema(
        tags=["Courier Dashboard"],
        summary="Get courier real-time financial summary, payments, and ledger",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        finance = calculate_courier_finance(request.user)
        payments = CourierPayment.objects.filter(courier=request.user).select_related(
            "courier", "recorded_by"
        )[:50]
        ledger = CourierLedgerEntry.objects.filter(courier=request.user).select_related(
            "courier", "order", "order_item", "actor"
        )[:100]
        return Response(
            {
                "summary": finance,
                "payments": CourierPaymentSerializer(payments, many=True).data,
                "ledger": CourierLedgerEntrySerializer(ledger, many=True).data,
            }
        )


class CourierScanHistoryView(APIView):
    """Recent QR/barcode scan history for the logged-in courier."""

    permission_classes = (IsCourierRole,)

    @extend_schema(
        tags=["Courier Dashboard"],
        summary="List recent QR/barcode scans for the authenticated courier",
        responses={200: ScanHistorySerializer(many=True)},
    )
    def get(self, request):
        logs = (
            ScanHistory.objects.filter(courier=request.user)
            .select_related("order", "order_item", "courier", "scanned_by")
            .order_by("-created_at")[:100]
        )
        return Response(ScanHistorySerializer(logs, many=True).data)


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
        summary="Update assigned order delivery status (ON_THE_WAY, DELIVERED, or RETURNED)",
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

        if next_status == OrderStatus.RETURNED:
            process_qr_or_barcode_scan(
                raw_code=order.order_number,
                actor=request.user,
                action="return",
                comment=serializer.validated_data.get("comment") or "Kuryer tomonidan qaytarildi",
                request=request,
            )
            updated = _courier_orders_queryset(request.user).get(pk=order.pk)
            return Response(
                OrderDetailSerializer(updated, context={"request": request}).data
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
    """Scan QR/barcode or order ID to inspect, auto-dispatch, deliver, or return items."""

    permission_classes = (IsCourierRole,)

    @extend_schema(
        tags=["Courier Dashboard"],
        summary="Scan QR code, item barcode, or order ID with atomic status & finance updates",
        request=CourierQRConfirmSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = CourierQRConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        raw_token = serializer.validated_data["qr_token"].strip()
        explicit_action = serializer.validated_data.get("action")
        if explicit_action:
            scan_action = explicit_action
        elif serializer.validated_data.get("confirm_delivery"):
            scan_action = "deliver"
        else:
            scan_action = "dispatch"

        result = process_qr_or_barcode_scan(
            raw_code=raw_token,
            actor=request.user,
            action=scan_action,
            return_quantity=serializer.validated_data.get("return_quantity"),
            mark_paid=serializer.validated_data.get("mark_paid", True),
            comment=serializer.validated_data.get("comment", ""),
            request=request,
        )

        return Response(
            {
                "verified": result["verified"],
                "action": result["action"],
                "message": result["message"],
                "quantity_affected": result["quantity_affected"],
                "amount_affected": result["amount_affected"],
                "item_summary": result["item_summary"],
                "courier_finance": result["courier_finance"],
                "order": OrderDetailSerializer(
                    result["order"], context={"request": request}
                ).data,
            },
            status=status.HTTP_200_OK,
        )


# ─── Admin / Operator Courier Finance & Scan Audit Endpoints ──────────────────


class AdminCouriersFinanceSummaryView(APIView):
    """Financial summary for all couriers (Admin & Operator panels)."""

    permission_classes = (IsAdminOrOperator,)

    @extend_schema(
        tags=["Admin - Couriers Finance"],
        summary="Get real-time financial debt summary for all couriers",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        couriers = CustomUser.objects.filter(role=UserRole.COURIER).order_by("full_name")
        user = request.user
        if user and user.is_authenticated and user.is_operator and not user.is_admin_role:
            region = (user.assigned_region or "").strip()
            couriers = couriers.filter(assigned_region=region) if region else couriers.none()
        summaries = [calculate_courier_finance(c) for c in couriers]
        return Response({"results": summaries})


class AdminCourierFinanceDetailView(APIView):
    """Detailed finance, payments, ledger entries, and scan logs for a single courier."""

    permission_classes = (IsAdminOrOperator,)

    @extend_schema(
        tags=["Admin - Couriers Finance"],
        summary="Get single courier finance summary, payments, ledger, and scan logs",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request, courier_id):
        courier = CustomUser.objects.filter(pk=courier_id, role=UserRole.COURIER).first()
        if not courier:
            raise NotFound("Kuryer topilmadi.")
        user = request.user
        if user and user.is_authenticated and user.is_operator and not user.is_admin_role:
            region = (user.assigned_region or "").strip()
            if not region or courier.assigned_region != region:
                raise PermissionDenied("Faqat o‘z viloyatingiz kuryerlarini ko‘rishingiz mumkin.")
        finance = calculate_courier_finance(courier)
        payments = CourierPayment.objects.filter(courier=courier).select_related(
            "courier", "recorded_by"
        )[:100]
        ledger = CourierLedgerEntry.objects.filter(courier=courier).select_related(
            "courier", "order", "order_item", "actor"
        )[:150]
        scans = ScanHistory.objects.filter(courier=courier).select_related(
            "order", "order_item", "courier", "scanned_by"
        )[:100]
        return Response(
            {
                "summary": finance,
                "payments": CourierPaymentSerializer(payments, many=True).data,
                "ledger": CourierLedgerEntrySerializer(ledger, many=True).data,
                "scan_history": ScanHistorySerializer(scans, many=True).data,
            }
        )


class AdminRecordCourierPaymentView(APIView):
    """Record a payment received from a courier and update remaining debt immediately."""

    permission_classes = (IsAdminOrOperator,)

    @extend_schema(
        tags=["Admin - Couriers Finance"],
        summary="Record courier payment toward product debt",
        request=CourierPaymentCreateSerializer,
        responses={201: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = CourierPaymentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_courier = CustomUser.objects.filter(
            pk=serializer.validated_data["courier_id"], role=UserRole.COURIER
        ).first()
        if not target_courier:
            raise NotFound("Kuryer topilmadi.")
        user = request.user
        if user and user.is_authenticated and user.is_operator and not user.is_admin_role:
            region = (user.assigned_region or "").strip()
            if not region or target_courier.assigned_region != region:
                raise PermissionDenied("Faqat o‘z viloyatingiz kuryeriga to‘lov kiritishingiz mumkin.")
        payment = record_courier_payment(
            courier_id=serializer.validated_data["courier_id"],
            amount=serializer.validated_data["amount"],
            payment_method=serializer.validated_data["payment_method"],
            actor=request.user,
            comment=serializer.validated_data.get("comment", ""),
        )
        finance = calculate_courier_finance(payment.courier)
        return Response(
            {
                "payment": CourierPaymentSerializer(payment).data,
                "summary": finance,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminScanHistoryView(APIView):
    """Global QR/barcode scan history log for Admin and Operator."""

    permission_classes = (IsAdminOrOperator,)

    @extend_schema(
        tags=["Admin - Couriers Finance"],
        summary="Get global QR/barcode scan history",
        responses={200: ScanHistorySerializer(many=True)},
    )
    def get(self, request):
        courier_id = request.query_params.get("courier_id")
        logs = ScanHistory.objects.select_related(
            "order", "order_item", "courier", "scanned_by"
        ).order_by("-created_at")
        user = request.user
        if user and user.is_authenticated and user.is_operator and not user.is_admin_role:
            region = (user.assigned_region or "").strip()
            logs = logs.filter(courier__assigned_region=region) if region else logs.none()
        if courier_id:
            logs = logs.filter(courier_id=courier_id)
        return Response(ScanHistorySerializer(logs[:200], many=True).data)
