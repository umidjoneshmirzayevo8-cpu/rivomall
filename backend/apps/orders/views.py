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
from apps.authentication.permissions import IsAdminOrOperator, IsAdminRole, IsBotService
from apps.products.models import Product
from apps.settings_app.models import StoreSetting

from .models import (
    Cart,
    CartItem,
    Order,
    OrderItem,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
)
from .qr_service import attach_qr_code_to_order, verify_qr_token_signature
from .region_parser import parse_region_and_city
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
    mark_orders_receipt_printed,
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
        .prefetch_related("items__product__images", "history__changed_by")
        .order_by("-created_at")
    )


def _scope_orders_for_user(qs, user: CustomUser):
    """Restrict operators strictly to orders matching their assigned_region.

    Admins/SuperAdmins always see all orders across every region.
    """
    if user and user.is_authenticated and user.is_operator and not user.is_admin_role:
        region = (user.assigned_region or "").strip()
        if not region:
            return qs.none()
        return qs.filter(delivery_region=region)
    return qs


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
    throttle_scope = "checkout"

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
            delivery_region=data.get("delivery_region", ""),
            delivery_city=data.get("delivery_city", ""),
            delivery_landmark=data.get("delivery_landmark", ""),
            delivery_latitude=data.get("delivery_latitude"),
            delivery_longitude=data.get("delivery_longitude"),
            notes=data.get("notes", ""),
            payment_method=data["payment_method"],
            utm_source=data.get("utm_source", ""),
            utm_medium=data.get("utm_medium", ""),
            utm_campaign=data.get("utm_campaign", ""),
            utm_content=data.get("utm_content", ""),
            utm_term=data.get("utm_term", ""),
            ad_visitor_id=data.get("ad_visitor_id", ""),
            ad_first_visit_at=data.get("ad_first_visit_at"),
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
                or (
                    user.is_operator
                    and bool(user.assigned_region)
                    and user.assigned_region == order.delivery_region
                )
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
    """Aggregated analytics for Admin and Operator Dashboards."""

    permission_classes = (IsAdminOrOperator,)

    @extend_schema(
        tags=["Admin - Dashboard"],
        summary="Get store KPIs, revenue breakdown, and recent orders",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        orders_qs = _scope_orders_for_user(Order.objects.all(), request.user)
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

        recent_orders = _scope_orders_for_user(_order_queryset(), request.user)[:5]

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
    """Admin and Operator endpoints for viewing orders, changing statuses, assigning couriers, and QR management."""

    permission_classes = (IsAdminOrOperator,)
    filterset_fields = ("status", "payment_method", "payment_status", "courier")
    search_fields = ("order_number", "customer_name", "customer_phone", "delivery_address")
    ordering_fields = ("created_at", "final_amount", "status")

    def get_queryset(self):
        qs = _scope_orders_for_user(_order_queryset(), self.request.user)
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


def _product_group_key(item: OrderItem) -> str:
    if item.product_id:
        return str(item.product_id)
    sku = (item.product_sku_snapshot or item.product_name_snapshot or "").strip()
    return f"sku:{sku}"


def _resolved_region_city(order: Order) -> tuple[str, str]:
    if order.delivery_region and order.delivery_city:
        return order.delivery_region, order.delivery_city
    parsed_region, parsed_city = parse_region_and_city(order.delivery_address)
    return (
        order.delivery_region or parsed_region,
        order.delivery_city or parsed_city,
    )


class AdminOrderBatchReceiptsView(APIView):
    """Aggregate orders by product and region/city for batch receipt printing."""

    permission_classes = (IsAdminOrOperator,)

    @extend_schema(
        tags=["Admin - Orders"],
        summary="Get product & region grouped order summaries and printable receipts",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        status_param = (request.query_params.get("status") or "ALL").strip()
        product_key_filter = (request.query_params.get("product_key") or "").strip()
        region_filter = (request.query_params.get("region") or "").strip()
        city_filter = (request.query_params.get("city") or "").strip()
        search_param = (request.query_params.get("search") or "").strip()
        date_from = (request.query_params.get("date_from") or "").strip()
        date_to = (request.query_params.get("date_to") or "").strip()
        try:
            limit = max(1, min(int(request.query_params.get("limit", "500")), 5000))
        except ValueError:
            limit = 500

        orders_qs = _scope_orders_for_user(
            _order_queryset().order_by("-created_at"), request.user
        )

        if status_param.upper() == "ACTIVE":
            orders_qs = orders_qs.exclude(
                status__in=[OrderStatus.CANCELLED, OrderStatus.RETURNED]
            )
        elif status_param and status_param.upper() != "ALL":
            requested_statuses = [
                s.strip().upper()
                for s in status_param.split(",")
                if s.strip().upper() in OrderStatus.values
            ]
            if requested_statuses:
                orders_qs = orders_qs.filter(status__in=requested_statuses)

        if date_from:
            orders_qs = orders_qs.filter(created_at__date__gte=date_from)
        if date_to:
            orders_qs = orders_qs.filter(created_at__date__lte=date_to)

        if search_param:
            orders_qs = orders_qs.filter(
                Q(order_number__icontains=search_param)
                | Q(customer_name__icontains=search_param)
                | Q(customer_phone__icontains=search_param)
                | Q(delivery_address__icontains=search_param)
                | Q(delivery_region__icontains=search_param)
                | Q(delivery_city__icontains=search_param)
                | Q(items__product_name_snapshot__icontains=search_param)
                | Q(items__product_sku_snapshot__icontains=search_param)
            ).distinct()

        orders_list = list(orders_qs)

        products_map: dict[str, dict] = {}
        regions_map: dict[str, dict] = {}
        all_regions_matched_orders: list[tuple[Order, list[OrderItem], str, str]] = []
        filtered_orders: list[tuple[Order, list[OrderItem], str, str]] = []

        for order in orders_list:
            reg, cit = _resolved_region_city(order)
            order_items = list(order.items.all())
            if not order_items:
                continue

            matches_region = not region_filter or reg == region_filter
            matches_city = not city_filter or cit == city_filter
            matches_location = matches_region and matches_city

            matching_product_items = [
                it
                for it in order_items
                if not product_key_filter or _product_group_key(it) == product_key_filter
            ]

            # 1) Product summary table respects location filter so admins see what to pack per region
            if matches_location:
                seen_keys_in_order: set[str] = set()
                for it in order_items:
                    pkey = _product_group_key(it)
                    entry = products_map.get(pkey)
                    if entry is None:
                        entry = {
                            "product_key": pkey,
                            "product_id": str(it.product_id) if it.product_id else None,
                            "product_name": it.product_name_snapshot,
                            "product_sku": it.product_sku_snapshot,
                            "unit_price": it.unit_price_snapshot,
                            "orders_count": 0,
                            "total_quantity": 0,
                            "total_amount": Decimal("0.00"),
                            "_regions": set(),
                        }
                        products_map[pkey] = entry
                    if pkey not in seen_keys_in_order:
                        entry["orders_count"] += 1
                        seen_keys_in_order.add(pkey)
                    entry["total_quantity"] += it.quantity
                    entry["total_amount"] += it.total_price_snapshot
                    entry["_regions"].add(reg)

            # 2) Region & city counts respect selected product (or all products if none selected)
            if matching_product_items:
                all_regions_matched_orders.append((order, matching_product_items, reg, cit))

                reg_entry = regions_map.get(reg)
                if reg_entry is None:
                    reg_entry = {
                        "region": reg,
                        "orders_count": 0,
                        "total_quantity": 0,
                        "total_amount": Decimal("0.00"),
                        "_cities": {},
                    }
                    regions_map[reg] = reg_entry

                order_qty = sum(it.quantity for it in matching_product_items)
                order_amt = (
                    sum((it.total_price_snapshot for it in matching_product_items), Decimal("0.00"))
                    if product_key_filter
                    else order.final_amount
                )

                reg_entry["orders_count"] += 1
                reg_entry["total_quantity"] += order_qty
                reg_entry["total_amount"] += order_amt

                city_entry = reg_entry["_cities"].get(cit)
                if city_entry is None:
                    city_entry = {
                        "city": cit,
                        "orders_count": 0,
                        "total_quantity": 0,
                        "total_amount": Decimal("0.00"),
                    }
                    reg_entry["_cities"][cit] = city_entry
                city_entry["orders_count"] += 1
                city_entry["total_quantity"] += order_qty
                city_entry["total_amount"] += order_amt

                if matches_location:
                    filtered_orders.append((order, matching_product_items, reg, cit))

        products_out = []
        for entry in sorted(
            products_map.values(),
            key=lambda x: (x["orders_count"], x["total_quantity"]),
            reverse=True,
        ):
            regions_set = entry.pop("_regions")
            entry["regions_count"] = len(regions_set)
            entry["unit_price"] = f"{entry['unit_price']:.2f}"
            entry["total_amount"] = f"{entry['total_amount']:.2f}"
            products_out.append(entry)

        regions_out = []
        for reg_entry in sorted(
            regions_map.values(),
            key=lambda x: (x["orders_count"], x["total_quantity"]),
            reverse=True,
        ):
            cities_dict = reg_entry.pop("_cities")
            cities_out = []
            for c_entry in sorted(
                cities_dict.values(),
                key=lambda x: (x["orders_count"], x["total_quantity"]),
                reverse=True,
            ):
                c_entry["total_amount"] = f"{c_entry['total_amount']:.2f}"
                cities_out.append(c_entry)
            reg_entry["total_amount"] = f"{reg_entry['total_amount']:.2f}"
            reg_entry["cities"] = cities_out
            regions_out.append(reg_entry)

        sliced_orders = filtered_orders[:limit]
        serialized_orders = []
        for order, matched_items, reg, cit in sliced_orders:
            data = OrderDetailSerializer(order, context={"request": request}).data
            data["delivery_region"] = reg
            data["delivery_city"] = cit
            data["matched_quantity"] = sum(it.quantity for it in matched_items)
            data["matched_total_amount"] = (
                f"{sum((it.total_price_snapshot for it in matched_items), Decimal('0.00')):.2f}"
            )
            serialized_orders.append(data)

        selected_total_amount = sum(
            (
                sum((it.total_price_snapshot for it in matched_items), Decimal("0.00"))
                if product_key_filter
                else order.final_amount
            )
            for order, matched_items, _reg, _cit in filtered_orders
        )
        selected_total_quantity = sum(
            sum(it.quantity for it in matched_items)
            for _order, matched_items, _reg, _cit in filtered_orders
        )

        return Response(
            {
                "summary": {
                    "all_regions_orders_count": len(all_regions_matched_orders),
                    "filtered_orders_count": len(filtered_orders),
                    "returned_orders_count": len(serialized_orders),
                    "total_quantity": selected_total_quantity,
                    "total_amount": f"{selected_total_amount:.2f}",
                    "products_count": len(products_out),
                    "regions_count": len(regions_out),
                },
                "products": products_out,
                "regions": regions_out,
                "orders": serialized_orders,
            }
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


class _MarkOrdersPrintedSerializer(serializers.Serializer):
    order_ids = serializers.ListField(
        child=serializers.UUIDField(),
        allow_empty=False,
        max_length=5000,
    )


class AdminMarkOrdersPrintedView(APIView):
    """Automatically transition printed orders from NEW/CONFIRMED to PREPARING."""

    permission_classes = (IsAdminOrOperator,)

    @extend_schema(
        tags=["Admin - Orders"],
        summary="Mark receipts as printed and auto-transition NEW/CONFIRMED orders to PREPARING",
        request=_MarkOrdersPrintedSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = _MarkOrdersPrintedSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        requested_ids = serializer.validated_data["order_ids"]
        allowed_ids = list(
            _scope_orders_for_user(
                Order.objects.filter(id__in=requested_ids), request.user
            ).values_list("id", flat=True)
        )
        updated = mark_orders_receipt_printed(
            order_ids=allowed_ids,
            actor=request.user,
        )
        changed_count = sum(1 for item in updated if item["status_changed"])
        return Response(
            {
                "updated_count": len(updated),
                "changed_count": changed_count,
                "orders": updated,
            },
            status=status.HTTP_200_OK,
        )
