"""Targetolog personal analytics dashboard, ad spend CRUD, and admin overview endpoints."""
from decimal import Decimal

from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.models import CustomUser, UserRole
from apps.authentication.permissions import IsAdminRole, IsTargetologRole

from .models import AdSpend, AdVisit, Order, OrderStatus
from .tracking import IN_PROGRESS_STATUSES, _resolve_date_range


def _compute_commission(amount: Decimal, percent: Decimal) -> Decimal:
    if not percent or percent <= 0 or not amount or amount <= 0:
        return Decimal("0.00")
    return (amount * percent / Decimal("100")).quantize(Decimal("0.01"))


def _compute_targetolog_metrics(
    targetolog: CustomUser,
    *,
    preset: str = "30d",
    date_from_raw: str = "",
    date_to_raw: str = "",
    order_status_filter: str = "",
    include_details: bool = True,
) -> dict:
    """Compute real-time analytics across all UTM campaigns for a targetolog."""
    commission_pct = Decimal(str(targetolog.commission_percent or "0.00"))

    if date_from_raw or date_to_raw:
        preset = "custom"
    start_dt, end_dt, df_str, dt_str = _resolve_date_range(
        preset, date_from_raw, date_to_raw
    )

    visits_qs = AdVisit.objects.exclude(utm_campaign="")
    orders_qs = (
        Order.objects.exclude(utm_campaign="")
        .prefetch_related("items")
        .order_by("-created_at")
    )
    spends_qs = AdSpend.objects.filter(targetolog=targetolog).order_by(
        "-spend_date", "-created_at"
    )

    if start_dt:
        visits_qs = visits_qs.filter(created_at__gte=start_dt)
        orders_qs = orders_qs.filter(created_at__gte=start_dt)
        spends_qs = spends_qs.filter(spend_date__gte=timezone.localtime(start_dt).date())
    if end_dt:
        visits_qs = visits_qs.filter(created_at__lte=end_dt)
        orders_qs = orders_qs.filter(created_at__lte=end_dt)
        spends_qs = spends_qs.filter(spend_date__lte=timezone.localtime(end_dt).date())

    visits = list(visits_qs)
    orders = list(orders_qs)
    spends = list(spends_qs)

    campaigns = sorted(
        {v.utm_campaign for v in visits if v.utm_campaign}
        | {o.utm_campaign for o in orders if o.utm_campaign}
        | {s.utm_campaign for s in spends if s.utm_campaign}
    )

    unique_visitors = {v.visitor_id for v in visits}
    total_ad_spend = sum((s.amount for s in spends), Decimal("0.00"))

    sold_orders = 0
    delivered_orders = 0
    in_progress_orders = 0
    cancelled_orders = 0
    sold_items = 0
    sold_revenue = Decimal("0.00")
    delivered_revenue = Decimal("0.00")
    commission_earned = Decimal("0.00")
    delivered_commission = Decimal("0.00")

    products_map: dict[str, dict] = {}
    daily_map: dict[str, dict] = {}
    monthly_map: dict[str, dict] = {}
    customers_map: dict[str, dict] = {}
    campaigns_map: dict[str, dict] = {
        c: {
            "utm_campaign": c,
            "visits": 0,
            "_visitors": set(),
            "orders_count": 0,
            "sold_orders": 0,
            "delivered_orders": 0,
            "cancelled_orders": 0,
            "items_count": 0,
            "revenue": Decimal("0.00"),
            "ad_spend": Decimal("0.00"),
            "commission": Decimal("0.00"),
        }
        for c in campaigns
    }

    def _ensure_daily(d_key: str) -> dict:
        if d_key not in daily_map:
            daily_map[d_key] = {
                "date": d_key,
                "orders_count": 0,
                "sold_orders": 0,
                "delivered_orders": 0,
                "cancelled_orders": 0,
                "items_count": 0,
                "revenue": Decimal("0.00"),
                "ad_spend": Decimal("0.00"),
                "commission": Decimal("0.00"),
            }
        return daily_map[d_key]

    def _ensure_monthly(m_key: str) -> dict:
        if m_key not in monthly_map:
            monthly_map[m_key] = {
                "month": m_key,
                "orders_count": 0,
                "sold_orders": 0,
                "delivered_orders": 0,
                "cancelled_orders": 0,
                "items_count": 0,
                "revenue": Decimal("0.00"),
                "ad_spend": Decimal("0.00"),
                "commission": Decimal("0.00"),
            }
        return monthly_map[m_key]

    for v in visits:
        cb = campaigns_map.get(v.utm_campaign)
        if cb:
            cb["visits"] += 1
            cb["_visitors"].add(v.visitor_id)

    for s in spends:
        d_key = s.spend_date.isoformat()
        m_key = s.spend_date.strftime("%Y-%m")
        _ensure_daily(d_key)["ad_spend"] += s.amount
        _ensure_monthly(m_key)["ad_spend"] += s.amount
        cb = campaigns_map.get(s.utm_campaign)
        if cb:
            cb["ad_spend"] += s.amount

    orders_out = []
    status_filter = (order_status_filter or "").strip().upper()

    for order in orders:
        local_dt = timezone.localtime(order.created_at)
        d_key = local_dt.strftime("%Y-%m-%d")
        m_key = local_dt.strftime("%Y-%m")
        d_bucket = _ensure_daily(d_key)
        m_bucket = _ensure_monthly(m_key)
        cb = campaigns_map.get(order.utm_campaign)

        order_items = list(order.items.all())
        qty_sum = sum(it.quantity for it in order_items)
        is_cancelled = order.status == OrderStatus.CANCELLED
        is_delivered = order.status == OrderStatus.DELIVERED
        is_in_progress = order.status in IN_PROGRESS_STATUSES

        product_base_amount = max(
            Decimal("0.00"),
            Decimal(str(order.total_products_amount or "0.00"))
            - Decimal(str(order.discount_amount or "0.00")),
        )
        order_comm = (
            Decimal("0.00")
            if is_cancelled
            else _compute_commission(product_base_amount, commission_pct)
        )

        d_bucket["orders_count"] += 1
        m_bucket["orders_count"] += 1
        if cb:
            cb["orders_count"] += 1

        if is_cancelled:
            cancelled_orders += 1
            d_bucket["cancelled_orders"] += 1
            m_bucket["cancelled_orders"] += 1
            if cb:
                cb["cancelled_orders"] += 1
        else:
            sold_orders += 1
            sold_items += qty_sum
            sold_revenue += order.final_amount
            commission_earned += order_comm

            d_bucket["sold_orders"] += 1
            d_bucket["items_count"] += qty_sum
            d_bucket["revenue"] += order.final_amount
            d_bucket["commission"] += order_comm

            m_bucket["sold_orders"] += 1
            m_bucket["items_count"] += qty_sum
            m_bucket["revenue"] += order.final_amount
            m_bucket["commission"] += order_comm

            if cb:
                cb["sold_orders"] += 1
                cb["items_count"] += qty_sum
                cb["revenue"] += order.final_amount
                cb["commission"] += order_comm

            if is_delivered:
                delivered_orders += 1
                delivered_revenue += order.final_amount
                delivered_commission += order_comm
                d_bucket["delivered_orders"] += 1
                m_bucket["delivered_orders"] += 1
                if cb:
                    cb["delivered_orders"] += 1
            elif is_in_progress:
                in_progress_orders += 1

            # Per-product sold breakdown (non-cancelled only)
            seen_sku: set[str] = set()
            for it in order_items:
                pkey = it.product_sku_snapshot or it.product_name_snapshot
                if pkey not in products_map:
                    products_map[pkey] = {
                        "product_name": it.product_name_snapshot,
                        "product_sku": it.product_sku_snapshot,
                        "quantity": 0,
                        "orders_count": 0,
                        "revenue": Decimal("0.00"),
                    }
                p_entry = products_map[pkey]
                p_entry["quantity"] += it.quantity
                p_entry["revenue"] += it.total_price_snapshot
                if pkey not in seen_sku:
                    p_entry["orders_count"] += 1
                    seen_sku.add(pkey)

        # Unique customers / leads list (shows customers brought by ads)
        cust_key = order.customer_phone or str(order.user_id)
        if cust_key not in customers_map:
            customers_map[cust_key] = {
                "customer_name": order.customer_name,
                "customer_phone": order.customer_phone,
                "delivery_region": order.delivery_region,
                "utm_campaign": order.utm_campaign,
                "orders_count": 0,
                "cancelled_count": 0,
                "total_spent": Decimal("0.00"),
                "ad_first_visit_at": (
                    order.ad_first_visit_at.isoformat()
                    if order.ad_first_visit_at
                    else None
                ),
                "last_order_at": order.created_at.isoformat(),
            }
        ce = customers_map[cust_key]
        ce["orders_count"] += 1
        if is_cancelled:
            ce["cancelled_count"] += 1
        else:
            ce["total_spent"] += order.final_amount

        if include_details:
            include_order = True
            if status_filter == "SOLD":
                include_order = not is_cancelled
            elif status_filter == "DELIVERED":
                include_order = is_delivered
            elif status_filter == "CANCELLED":
                include_order = is_cancelled
            elif status_filter == "IN_PROGRESS":
                include_order = is_in_progress

            if include_order:
                orders_out.append(
                    {
                        "id": str(order.id),
                        "order_number": order.order_number,
                        "status": order.status,
                        "customer_name": order.customer_name,
                        "customer_phone": order.customer_phone,
                        "delivery_region": order.delivery_region,
                        "utm_campaign": order.utm_campaign,
                        "utm_content": order.utm_content,
                        "items_count": qty_sum,
                        "items_summary": ", ".join(
                            f"{it.product_name_snapshot} × {it.quantity}"
                            for it in order_items
                        ),
                        "final_amount": f"{order.final_amount:.2f}",
                        "commission_amount": f"{order_comm:.2f}",
                        "ad_first_visit_at": (
                            order.ad_first_visit_at.isoformat()
                            if order.ad_first_visit_at
                            else None
                        ),
                        "created_at": order.created_at.isoformat(),
                    }
                )

    result = {
        "targetolog": {
            "id": str(targetolog.id),
            "full_name": targetolog.full_name,
            "username": targetolog.username or "",
            "phone_number": targetolog.phone_number or "",
            "assigned_campaigns": campaigns,
            "commission_percent": f"{commission_pct:.2f}",
            "is_active": targetolog.is_active,
        },
        "date_range": {"preset": preset, "date_from": df_str, "date_to": dt_str},
        "summary": {
            "total_visits": len(visits),
            "unique_visitors": len(unique_visitors),
            "total_orders": len(orders),
            "sold_orders": sold_orders,
            "delivered_orders": delivered_orders,
            "in_progress_orders": in_progress_orders,
            "cancelled_orders": cancelled_orders,
            "sold_items": sold_items,
            "sold_revenue": f"{sold_revenue:.2f}",
            "delivered_revenue": f"{delivered_revenue:.2f}",
            "ad_spend": f"{total_ad_spend:.2f}",
            "commission_earned": f"{commission_earned:.2f}",
            "delivered_commission": f"{delivered_commission:.2f}",
        },
    }

    if include_details:
        result["products"] = [
            {**p, "revenue": f"{p['revenue']:.2f}"}
            for p in sorted(
                products_map.values(),
                key=lambda x: (x["quantity"], x["revenue"]),
                reverse=True,
            )
        ]
        result["daily"] = [
            {
                **d,
                "revenue": f"{d['revenue']:.2f}",
                "ad_spend": f"{d['ad_spend']:.2f}",
                "commission": f"{d['commission']:.2f}",
            }
            for d in sorted(daily_map.values(), key=lambda x: x["date"], reverse=True)
        ]
        result["monthly"] = [
            {
                **m,
                "revenue": f"{m['revenue']:.2f}",
                "ad_spend": f"{m['ad_spend']:.2f}",
                "commission": f"{m['commission']:.2f}",
            }
            for m in sorted(
                monthly_map.values(), key=lambda x: x["month"], reverse=True
            )
        ]
        result["customers"] = [
            {**c, "total_spent": f"{c['total_spent']:.2f}"}
            for c in sorted(
                customers_map.values(),
                key=lambda x: x["last_order_at"],
                reverse=True,
            )[:200]
        ]
        result["orders"] = orders_out[:250]
        result["campaigns"] = [
            {
                "utm_campaign": cb["utm_campaign"],
                "visits": cb["visits"],
                "unique_visitors": len(cb["_visitors"]),
                "orders_count": cb["orders_count"],
                "sold_orders": cb["sold_orders"],
                "delivered_orders": cb["delivered_orders"],
                "cancelled_orders": cb["cancelled_orders"],
                "items_count": cb["items_count"],
                "revenue": f"{cb['revenue']:.2f}",
                "ad_spend": f"{cb['ad_spend']:.2f}",
                "commission": f"{cb['commission']:.2f}",
            }
            for cb in campaigns_map.values()
        ]

    return result


class AdSpendSerializer(serializers.ModelSerializer):
    class Meta:
        model = AdSpend
        fields = ("id", "utm_campaign", "spend_date", "amount", "note", "created_at")
        read_only_fields = ("id", "created_at")


class AdSpendCreateSerializer(serializers.Serializer):
    utm_campaign = serializers.CharField(max_length=150)
    spend_date = serializers.DateField()
    amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal("0.01")
    )
    note = serializers.CharField(required=False, allow_blank=True, default="")


class TargetologDashboardView(APIView):
    """Isolated personal dashboard strictly for the logged-in Targetolog."""

    permission_classes = (IsTargetologRole,)

    @extend_schema(
        tags=["Targetolog Dashboard"],
        summary="Get personal isolated analytics for the logged-in targetolog",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        data = _compute_targetolog_metrics(
            request.user,
            preset=(request.query_params.get("preset") or "30d").strip(),
            date_from_raw=(request.query_params.get("date_from") or "").strip(),
            date_to_raw=(request.query_params.get("date_to") or "").strip(),
            order_status_filter=(request.query_params.get("status") or "").strip(),
            include_details=True,
        )
        return Response(data)


class TargetologAdSpendView(APIView):
    """List and record advertising spend strictly scoped to the logged-in Targetolog."""

    permission_classes = (IsTargetologRole,)

    def get(self, request):
        spends = AdSpend.objects.filter(targetolog=request.user).order_by(
            "-spend_date", "-created_at"
        )[:200]
        return Response(AdSpendSerializer(spends, many=True).data)

    def post(self, request):
        serializer = AdSpendCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        camp = serializer.validated_data["utm_campaign"].strip().lower()
        if not camp:
            raise ValidationError(
                {"utm_campaign": "Kampaniya nomini kiriting."}
            )
        spend = AdSpend.objects.create(
            targetolog=request.user,
            utm_campaign=camp,
            spend_date=serializer.validated_data["spend_date"],
            amount=serializer.validated_data["amount"],
            note=serializer.validated_data.get("note", "").strip(),
        )
        return Response(AdSpendSerializer(spend).data, status=status.HTTP_201_CREATED)


class TargetologAdSpendDetailView(APIView):
    """Delete an own AdSpend record."""

    permission_classes = (IsTargetologRole,)

    def delete(self, request, pk):
        spend = AdSpend.objects.filter(pk=pk, targetolog=request.user).first()
        if not spend:
            raise NotFound("Xarajat yozuvi topilmadi.")
        spend.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminTargetologsOverviewView(APIView):
    """Admin overview comparing all targetologs' performance, spend, and commissions."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        tags=["Admin - Targetologs"],
        summary="Get live analytics summary for all targetologs",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        preset = (request.query_params.get("preset") or "30d").strip()
        date_from_raw = (request.query_params.get("date_from") or "").strip()
        date_to_raw = (request.query_params.get("date_to") or "").strip()
        targetolog_id = (request.query_params.get("targetolog_id") or "").strip()

        qs = CustomUser.objects.filter(role=UserRole.TARGETOLOG).order_by("full_name")
        if targetolog_id:
            t_user = qs.filter(pk=targetolog_id).first()
            if not t_user:
                raise NotFound("Targetolog topilmadi.")
            return Response(
                _compute_targetolog_metrics(
                    t_user,
                    preset=preset,
                    date_from_raw=date_from_raw,
                    date_to_raw=date_to_raw,
                    include_details=True,
                )
            )

        items = [
            _compute_targetolog_metrics(
                u,
                preset=preset,
                date_from_raw=date_from_raw,
                date_to_raw=date_to_raw,
                include_details=False,
            )
            for u in qs
        ]
        return Response({"results": items})
