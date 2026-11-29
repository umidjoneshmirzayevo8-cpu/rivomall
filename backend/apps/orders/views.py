"""Views for Shopping Cart, Checkout, Customer Orders, QR Verification, and Admin Order Control."""
from decimal import Decimal
import uuid

from django.conf import settings
from django.db.models import Count, F, Q, Sum
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.models import CustomUser, UserRole
from apps.authentication.permissions import IsAdminRole, IsBotService
from apps.products.models import Product
from apps.settings_app.models import StoreSetting

from .models import Cart, CartItem, Order, OrderStatus, PaymentMethod, PaymentStatus
from .qr_service import attach_qr_code_to_order, verify_qr_token_signature
from .serializers import (
    AdminAssignCourierSerializer,
    AdminOrderStatusChangeSerializer,
    CartAddItemSerializer,
    CartMergeSerializer,
    CartSerializer,
    CartUpdateItemSerializer,
    CheckoutSerializer,
    OrderDetailSerializer,
    OrderListSerializer,
)
from .services import (
    assign_courier_to_order,
    create_order_from_items,
    transition_order_status,
)


def _get_or_create_cart(user: CustomUser) -> Cart:
    cart, _ = Cart.objects.get_or_create(user=user)
    return Cart.objects.prefetch_related(
        "items__product__category",
        "items__product__brand",
        "items__product__images",
    ).get(pk=cart.pk)


def _order_queryset():
    return (
        Order.objects.select_related("user", "courier", "courier__courier_profile")
        .prefetch_related("items__product", "history__changed_by")
        .order_by("-created_at")
    )


class CartView(APIView):
    """Retrieve current authenticated user's cart."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(tags=["Cart"], summary="Get user shopping cart", responses={200: CartSerializer})
    def get(self, request):
        cart = _get_or_create_cart(request.user)
        return Response(CartSerializer(cart, context={"request": request}).data)


class CartAddView(APIView):
    """Add product to cart or increment existing quantity."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=["Cart"],
        summary="Add item to shopping cart",
        request=CartAddItemSerializer,
        responses={200: CartSerializer},
    )
    def post(self, request):
        serializer = CartAddItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product_id = serializer.validated_data["product_id"]
        quantity = serializer.validated_data["quantity"]

        product = Product.objects.filter(pk=product_id, is_active=True).first()
        if not product:
            raise ValidationError("Mahsulot topilmadi yoki sotuvda emas.")

        cart, _ = Cart.objects.get_or_create(user=request.user)
        item = CartItem.objects.filter(cart=cart, product=product).first()
        new_qty = (item.quantity if item else 0) + quantity

        if product.stock_quantity < new_qty:
            raise ValidationError(
                f"Omborda faqat {product.stock_quantity} dona mavjud."
            )

        if item:
            item.quantity = new_qty
            item.save(update_fields=["quantity", "updated_at"])
        else:
            CartItem.objects.create(cart=cart, product=product, quantity=new_qty)

        refreshed = _get_or_create_cart(request.user)
        return Response(CartSerializer(refreshed, context={"request": request}).data)


class CartUpdateView(APIView):
    """Update exact quantity of a cart item (0 deletes the line)."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=["Cart"],
        summary="Set exact item quantity in shopping cart",
        request=CartUpdateItemSerializer,
        responses={200: CartSerializer},
    )
    def patch(self, request):
        serializer = CartUpdateItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product_id = serializer.validated_data["product_id"]
        quantity = serializer.validated_data["quantity"]

        cart, _ = Cart.objects.get_or_create(user=request.user)
        item = CartItem.objects.filter(cart=cart, product_id=product_id).first()

        if quantity == 0:
            if item:
                item.delete()
        else:
            product = Product.objects.filter(pk=product_id, is_active=True).first()
            if not product:
                raise ValidationError("Mahsulot topilmadi.")
            if product.stock_quantity < quantity:
                raise ValidationError(
                    f"Omborda faqat {product.stock_quantity} dona mavjud."
                )
            if item:
                item.quantity = quantity
                item.save(update_fields=["quantity", "updated_at"])
            else:
                CartItem.objects.create(cart=cart, product=product, quantity=quantity)

        refreshed = _get_or_create_cart(request.user)
        return Response(CartSerializer(refreshed, context={"request": request}).data)


class CartClearView(APIView):
    """Clear all items in the authenticated user's cart."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(tags=["Cart"], summary="Clear shopping cart", responses={200: CartSerializer})
    def delete(self, request):
        cart, _ = Cart.objects.get_or_create(user=request.user)
        cart.items.all().delete()
        refreshed = _get_or_create_cart(request.user)
        return Response(CartSerializer(refreshed, context={"request": request}).data)


class CartMergeView(APIView):
    """Merge guest browser cart items into authenticated database cart."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=["Cart"],
        summary="Merge local guest cart items into account cart",
        request=CartMergeSerializer,
        responses={200: CartSerializer},
    )
    def post(self, request):
        serializer = CartMergeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cart, _ = Cart.objects.get_or_create(user=request.user)

        for entry in serializer.validated_data["items"]:
            product = Product.objects.filter(
                pk=entry["product_id"], is_active=True
            ).first()
            if not product or product.stock_quantity <= 0:
                continue
            item = CartItem.objects.filter(cart=cart, product=product).first()
            desired = (item.quantity if item else 0) + entry["quantity"]
            capped = min(desired, product.stock_quantity)
            if item:
                item.quantity = capped
                item.save(update_fields=["quantity", "updated_at"])
            else:
                CartItem.objects.create(cart=cart, product=product, quantity=capped)

        refreshed = _get_or_create_cart(request.user)
        return Response(CartSerializer(refreshed, context={"request": request}).data)


class CheckoutView(APIView):
    """Place an order from shopping cart or explicit items (Buy Now)."""

    permission_classes = (IsAuthenticated,)

    @extend_schema(
        tags=["Orders - Customer"],
        summary="Place order (Checkout)",
        request=CheckoutSerializer,
        responses={201: OrderDetailSerializer},
    )
    def post(self, request):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        order = create_order_from_items(
            user=request.user,
            items_payload=data.get("items"),
            customer_name=data["customer_name"],
            customer_phone=data["customer_phone"],
            customer_phone_secondary=data["customer_phone_secondary"],
            delivery_address=data["delivery_address"],
            delivery_landmark=data.get("delivery_landmark", ""),
            delivery_latitude=data.get("delivery_latitude"),
            delivery_longitude=data.get("delivery_longitude"),
            notes=data.get("notes", ""),
            payment_method=data["payment_method"],
        )
        order = _order_queryset().get(pk=order.pk)
        return Response(
            OrderDetailSerializer(order, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=["Orders - Customer"])
class CustomerOrderViewSet(viewsets.ReadOnlyModelViewSet):
    """Customer order history, detail view, and cancellation when NEW."""

    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Order.objects.none()
        qs = _order_queryset().filter(user=self.request.user)
        if self.request.query_params.get("active_only") == "true":
            qs = qs.exclude(
                status__in=[
                    OrderStatus.DELIVERED,
                    OrderStatus.CANCELLED,
                    OrderStatus.RETURNED,
                ]
            )
        return qs

    def get_serializer_class(self):
        return OrderDetailSerializer

    @extend_schema(
        summary="Cancel own order (only while NEW)",
        request=None,
        responses={200: OrderDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        order = self.get_object()
        if order.status != OrderStatus.NEW:
            raise ValidationError(
                "Faqat 'Yangi' holatidagi buyurtmani bekor qilish mumkin."
            )
        updated = transition_order_status(
            order=order,
            new_status=OrderStatus.CANCELLED,
            actor=request.user,
            comment="Mijoz tomonidan bekor qilindi",
        )
        updated = _order_queryset().get(pk=updated.pk)
        return Response(
            OrderDetailSerializer(updated, context={"request": request}).data
        )


class VerifyOrderQRView(APIView):
    """Verify order QR token securely without leaking customer PII to public callers."""

    permission_classes = (AllowAny,)

    @extend_schema(
        tags=["Orders - QR Code"],
        summary="Verify order authenticity by QR token",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request, token: str):
        # Support either raw token or trailing segment from scanned URL
        clean_token = token.strip().rstrip("/").split("/")[-1]
        order = (
            _order_queryset().filter(qr_code_token=clean_token).first()
            if clean_token
            else None
        )
        if not order or not verify_qr_token_signature(order.id, clean_token):
            return Response(
                {"valid": False, "detail": "QR kod yaroqsiz yoki topilmadi."},
                status=status.HTTP_404_NOT_FOUND,
            )

        user = request.user
        is_authorized_staff = bool(
            user
            and user.is_authenticated
            and (
                user.is_admin_role
                or order.courier_id == user.id
                or order.user_id == user.id
            )
        )

        if is_authorized_staff:
            return Response(
                {
                    "valid": True,
                    "access_level": "full",
                    "order": OrderDetailSerializer(
                        order, context={"request": request}
                    ).data,
                }
            )

        # Public QR scan returns verification metadata only — zero customer PII
        return Response(
            {
                "valid": True,
                "access_level": "public",
                "order": {
                    "order_number": order.order_number,
                    "status": order.status,
                    "status_display": order.get_status_display(),
                    "payment_method": order.payment_method,
                    "payment_status": order.payment_status,
                    "items_count": sum(i.quantity for i in order.items.all()),
                    "created_at": order.created_at,
                },
            }
        )


class AdminDashboardStatsView(APIView):
    """Aggregated analytics for Admin Dashboard."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        tags=["Admin - Dashboard"],
        summary="Get store KPIs, revenue breakdown, and recent orders",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        orders_qs = Order.objects.all()
        total_orders = orders_qs.count()
        pending_statuses = [
            OrderStatus.NEW,
            OrderStatus.CONFIRMED,
            OrderStatus.PREPARING,
            OrderStatus.ASSIGNED,
            OrderStatus.ON_THE_WAY,
        ]
        pending_orders = orders_qs.filter(status__in=pending_statuses).count()
        completed_orders = orders_qs.filter(status=OrderStatus.DELIVERED).count()
        cancelled_orders = orders_qs.filter(status=OrderStatus.CANCELLED).count()
        returned_orders = orders_qs.filter(status=OrderStatus.RETURNED).count()

        revenue_excluded = [OrderStatus.CANCELLED, OrderStatus.RETURNED]
        revenue_agg = (
            orders_qs.exclude(status__in=revenue_excluded)
            .filter(
                Q(status=OrderStatus.DELIVERED) | Q(payment_status=PaymentStatus.PAID)
            )
            .aggregate(total=Sum("final_amount"))
        )
        total_revenue = revenue_agg["total"] or Decimal("0.00")

        cash_revenue = (
            orders_qs.exclude(status__in=revenue_excluded)
            .filter(
                Q(status=OrderStatus.DELIVERED) | Q(payment_status=PaymentStatus.PAID),
                payment_method=PaymentMethod.CASH,
            )
            .aggregate(total=Sum("final_amount"))["total"]
            or Decimal("0.00")
        )
        card_revenue = (
            orders_qs.exclude(status__in=revenue_excluded)
            .filter(
                Q(status=OrderStatus.DELIVERED) | Q(payment_status=PaymentStatus.PAID),
                payment_method=PaymentMethod.CARD,
            )
            .aggregate(total=Sum("final_amount"))["total"]
            or Decimal("0.00")
        )

        total_customers = CustomUser.objects.filter(role=UserRole.CUSTOMER).count()
        active_couriers = CustomUser.objects.filter(
            role=UserRole.COURIER, is_active=True
        ).count()
        total_products = Product.objects.count()
        low_stock_products = Product.objects.filter(
            is_active=True, stock_quantity__lte=5
        ).count()

        recent_orders = _order_queryset()[:5]

        return Response(
            {
                "total_revenue": total_revenue,
                "cash_revenue": cash_revenue,
                "card_revenue": card_revenue,
                "total_orders": total_orders,
                "pending_orders": pending_orders,
                "completed_orders": completed_orders,
                "cancelled_orders": cancelled_orders,
                "returned_orders": returned_orders,
                "total_customers": total_customers,
                "active_couriers": active_couriers,
                "total_products": total_products,
                "low_stock_products": low_stock_products,
                "recent_orders": OrderListSerializer(
                    recent_orders, many=True, context={"request": request}
                ).data,
            }
        )


class AdminMonthlyStatisticsView(APIView):
    """Monthly product dispatch and return statistics for Admin Analytics."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        tags=["Admin - Dashboard"],
        summary="Get monthly per-product shipped/delivered and return statistics",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        month_filter = (request.query_params.get("month") or "").strip()
        year_filter = (request.query_params.get("year") or "").strip()

        orders = (
            Order.objects.prefetch_related("items")
            .order_by("-created_at")
            .all()
        )

        dispatched_statuses = {
            OrderStatus.ASSIGNED,
            OrderStatus.ON_THE_WAY,
            OrderStatus.DELIVERED,
            OrderStatus.RETURNED,
        }

        months_map: dict[str, dict] = {}
        available_months_set: set[str] = set()

        for order in orders:
            dt = timezone.localtime(order.created_at)
            month_key = dt.strftime("%Y-%m")
            available_months_set.add(month_key)

            if month_filter and month_key != month_filter:
                continue
            if year_filter and not month_key.startswith(f"{year_filter}-"):
                continue

            if month_key not in months_map:
                months_map[month_key] = {
                    "month": month_key,
                    "total_orders": 0,
                    "delivered_orders_count": 0,
                    "returned_orders_count": 0,
                    "cancelled_orders_count": 0,
                    "dispatched_quantity": 0,
                    "delivered_quantity": 0,
                    "returned_quantity": 0,
                    "revenue": Decimal("0.00"),
                    "_products": {},
                }

            m = months_map[month_key]
            m["total_orders"] += 1
            if order.status == OrderStatus.DELIVERED:
                m["delivered_orders_count"] += 1
                m["revenue"] += order.final_amount
            elif order.status == OrderStatus.RETURNED:
                m["returned_orders_count"] += 1
            elif order.status == OrderStatus.CANCELLED:
                m["cancelled_orders_count"] += 1

            for item in order.items.all():
                p_key = item.product_sku_snapshot or item.product_name_snapshot
                if p_key not in m["_products"]:
                    m["_products"][p_key] = {
                        "product_id": str(item.product_id) if item.product_id else None,
                        "product_name": item.product_name_snapshot,
                        "product_sku": item.product_sku_snapshot,
                        "dispatched_quantity": 0,
                        "delivered_quantity": 0,
                        "delivered_count": 0,
                        "returned_quantity": 0,
                        "returned_count": 0,
                        "revenue": Decimal("0.00"),
                    }

                p = m["_products"][p_key]
                qty = item.quantity
                if order.status in dispatched_statuses:
                    m["dispatched_quantity"] += qty
                    p["dispatched_quantity"] += qty
                if order.status == OrderStatus.DELIVERED:
                    m["delivered_quantity"] += qty
                    p["delivered_quantity"] += qty
                    p["delivered_count"] += 1
                    p["revenue"] += item.total_price_snapshot
                elif order.status == OrderStatus.RETURNED:
                    m["returned_quantity"] += qty
                    p["returned_quantity"] += qty
                    p["returned_count"] += 1

        months_list = []
        for month_key in sorted(months_map.keys(), reverse=True):
            entry = months_map[month_key]
            products_list = sorted(
                entry.pop("_products").values(),
                key=lambda x: (x["dispatched_quantity"], x["returned_count"]),
                reverse=True,
            )
            entry["revenue"] = f"{entry['revenue']:.2f}"
            for p in products_list:
                p["revenue"] = f"{p['revenue']:.2f}"
            entry["products"] = products_list
            months_list.append(entry)

        available_months = sorted(available_months_set, reverse=True)
        if not available_months:
            available_months = [timezone.localdate().strftime("%Y-%m")]

        return Response(
            {
                "available_months": available_months,
                "months": months_list,
            }
        )


@extend_schema(tags=["Admin - Orders"])
class AdminOrderViewSet(viewsets.ReadOnlyModelViewSet):
    """Admin endpoints for viewing orders, changing statuses, assigning couriers, and QR management."""

    permission_classes = (IsAdminRole,)
    filterset_fields = ("status", "payment_method", "payment_status", "courier")
    search_fields = ("order_number", "customer_name", "customer_phone", "delivery_address")
    ordering_fields = ("created_at", "final_amount", "status")

    def get_queryset(self):
        qs = _order_queryset()
        customer_id = self.request.query_params.get("customer_id")
        if customer_id:
            qs = qs.filter(user_id=customer_id)
        return qs

    def get_serializer_class(self):
        if self.action == "retrieve":
            return OrderDetailSerializer
        return OrderListSerializer

    @extend_schema(
        summary="Change order status",
        request=AdminOrderStatusChangeSerializer,
        responses={200: OrderDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="change-status")
    def change_status(self, request, pk=None):
        order = self.get_object()
        serializer = AdminOrderStatusChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = transition_order_status(
            order=order,
            new_status=serializer.validated_data["status"],
            actor=request.user,
            comment=serializer.validated_data.get("comment", ""),
            mark_paid=serializer.validated_data.get("mark_paid", False),
        )
        updated = _order_queryset().get(pk=updated.pk)
        return Response(
            OrderDetailSerializer(updated, context={"request": request}).data
        )

    @extend_schema(
        summary="Assign a courier to the order",
        request=AdminAssignCourierSerializer,
        responses={200: OrderDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="assign-courier")
    def assign_courier(self, request, pk=None):
        order = self.get_object()
        serializer = AdminAssignCourierSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = assign_courier_to_order(
            order=order,
            courier_id=serializer.validated_data["courier_id"],
            actor=request.user,
            comment=serializer.validated_data.get("comment", ""),
        )
        updated = _order_queryset().get(pk=updated.pk)
        return Response(
            OrderDetailSerializer(updated, context={"request": request}).data
        )

    @extend_schema(
        summary="Mark order payment as PAID",
        request=None,
        responses={200: OrderDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="mark-paid")
    def mark_paid(self, request, pk=None):
        order = self.get_object()
        order.payment_status = PaymentStatus.PAID
        order.save(update_fields=["payment_status", "updated_at"])
        order = _order_queryset().get(pk=order.pk)
        return Response(
            OrderDetailSerializer(order, context={"request": request}).data
        )

    @extend_schema(
        summary="Generate or regenerate secure QR code for the order",
        request=None,
        responses={200: OrderDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="regenerate-qr")
    def regenerate_qr(self, request, pk=None):
        order = self.get_object()
        attach_qr_code_to_order(order)
        order = _order_queryset().get(pk=order.pk)
        return Response(
            OrderDetailSerializer(order, context={"request": request}).data
        )


def _authorize_bot_admin(telegram_id: int | None, chat_id: int | None) -> CustomUser | None:
    """Verify the Telegram callback originates from an admin user or configured admin chat."""
    if telegram_id is not None:
        admin_user = CustomUser.objects.filter(
            telegram_id=telegram_id,
            role__in=[UserRole.ADMIN, UserRole.SUPERADMIN],
            is_active=True,
        ).first()
        if admin_user:
            return admin_user

    store_setting = StoreSetting.get_solo()
    configured_chat = (
        store_setting.telegram_admin_chat_id
        or getattr(settings, "TELEGRAM_ADMIN_CHAT_ID", "")
    ).strip()
    if configured_chat and (
        (telegram_id is not None and str(telegram_id) == configured_chat)
        or (chat_id is not None and str(chat_id) == configured_chat)
    ):
        return (
            CustomUser.objects.filter(
                role__in=[UserRole.ADMIN, UserRole.SUPERADMIN],
                is_active=True,
            )
            .order_by("date_joined")
            .first()
        )

    raise PermissionDenied("Faqat adminlar ushbu amalni bajara oladi.")


class _BotAdminBaseSerializer(serializers.Serializer):
    order_number = serializers.CharField(max_length=32)
    telegram_id = serializers.IntegerField(required=False, allow_null=True)
    chat_id = serializers.IntegerField(required=False, allow_null=True)


class _BotAdminAssignSerializer(_BotAdminBaseSerializer):
    courier_id = serializers.CharField(max_length=64)


class BotAdminAssignOrderView(APIView):
    """Internal Telegram Bot endpoint for admin inline courier assignment."""

    authentication_classes = ()
    permission_classes = (IsBotService,)

    @extend_schema(
        tags=["Telegram Bot Integration"],
        summary="Assign a courier to an order from Telegram admin inline button",
        request=_BotAdminAssignSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = _BotAdminAssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        actor = _authorize_bot_admin(
            serializer.validated_data.get("telegram_id"),
            serializer.validated_data.get("chat_id"),
        )
        order_number = serializer.validated_data["order_number"].strip().lstrip("#")
        order = Order.objects.filter(order_number__iexact=order_number).first()
        if not order:
            raise NotFound("Buyurtma topilmadi.")

        try:
            courier_uuid = uuid.UUID(serializer.validated_data["courier_id"].strip())
        except ValueError as exc:
            raise ValidationError({"courier_id": "Noto‘g‘ri kuryer ID."}) from exc

        updated = assign_courier_to_order(
            order=order,
            courier_id=courier_uuid,
            actor=actor,
            comment="Telegram bot orqali kuryer biriktirildi",
        )
        return Response(
            {
                "order_number": updated.order_number,
                "status": updated.status,
                "courier_name": updated.courier.full_name if updated.courier else "",
            },
            status=status.HTTP_200_OK,
        )


class BotAdminCancelOrderView(APIView):
    """Internal Telegram Bot endpoint for admin inline order cancellation."""

    authentication_classes = ()
    permission_classes = (IsBotService,)

    @extend_schema(
        tags=["Telegram Bot Integration"],
        summary="Cancel an order from Telegram admin inline button",
        request=_BotAdminBaseSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = _BotAdminBaseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        actor = _authorize_bot_admin(
            serializer.validated_data.get("telegram_id"),
            serializer.validated_data.get("chat_id"),
        )
        order_number = serializer.validated_data["order_number"].strip().lstrip("#")
        order = Order.objects.filter(order_number__iexact=order_number).first()
        if not order:
            raise NotFound("Buyurtma topilmadi.")

        updated = transition_order_status(
            order=order,
            new_status=OrderStatus.CANCELLED,
            actor=actor,
            comment="Admin tomonidan Telegram bot orqali bekor qilindi",
        )
        return Response(
            {
                "order_number": updated.order_number,
                "status": updated.status,
            },
            status=status.HTTP_200_OK,
        )
