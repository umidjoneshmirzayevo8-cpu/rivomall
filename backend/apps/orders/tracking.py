"""UTM advertising visit tracking and Instagram Target Analytics endpoints."""
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db.models import Sum
from django.utils import timezone
from django.utils.dateparse import parse_date
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAdminRole

from .models import AdVisit, Order, OrderStatus

IN_PROGRESS_STATUSES = {
    OrderStatus.NEW,
    OrderStatus.CONFIRMED,
    OrderStatus.PREPARING,
    OrderStatus.ASSIGNED,
    OrderStatus.ON_THE_WAY,
}


class TrackAdVisitSerializer(serializers.Serializer):
    visitor_id = serializers.CharField(max_length=64)
    session_key = serializers.CharField(max_length=64)
    utm_source = serializers.CharField(max_length=100)
    utm_medium = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    utm_campaign = serializers.CharField(max_length=150)
    utm_content = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    utm_term = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    landing_path = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    referrer = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")


class TrackAdVisitView(APIView):
    """Lightweight, privacy-safe, idempotent endpoint to record UTM campaign visits."""

    permission_classes = (AllowAny,)
    throttle_classes = ()

    @extend_schema(
        tags=["Analytics - Target"],
        summary="Record deduplicated UTM campaign visit",
        request=TrackAdVisitSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        serializer = TrackAdVisitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        visitor_id = d["visitor_id"].strip()[:64]
        session_key = d["session_key"].strip()[:64]
        utm_source = d["utm_source"].strip().lower()[:100]
        utm_medium = (d.get("utm_medium") or "").strip().lower()[:100]
        utm_campaign = d["utm_campaign"].strip().lower()[:150]
        utm_content = (d.get("utm_content") or "").strip()[:150]
        utm_term = (d.get("utm_term") or "").strip()[:150]
        landing_path = (d.get("landing_path") or "").strip()[:255]
        referrer = (d.get("referrer") or "").strip()[:500]

        user = request.user if (request.user and request.user.is_authenticated) else None

        visit, created = AdVisit.objects.get_or_create(
            visitor_id=visitor_id,
            session_key=session_key,
            utm_source=utm_source,
            utm_campaign=utm_campaign,
            utm_content=utm_content,
            defaults={
                "utm_medium": utm_medium,
                "utm_term": utm_term,
                "landing_path": landing_path,
                "referrer": referrer,
                "user": user,
            },
        )
        if not created and user is not None and visit.user_id is None:
            visit.user = user
            visit.save(update_fields=["user"])

        return Response(
            {
                "recorded": created,
                "first_visit_at": visit.created_at.isoformat(),
                "utm_source": visit.utm_source,
                "utm_campaign": visit.utm_campaign,
            },
            status=status.HTTP_200_OK,
        )


def _resolve_date_range(
    preset: str, date_from_raw: str, date_to_raw: str
) -> tuple[datetime | None, datetime | None, str, str]:
    """Return timezone-aware (start_dt, end_dt, date_from_str, date_to_str) in Asia/Tashkent."""
    tz = timezone.get_current_timezone()
    today = timezone.localdate()

    def _start_of_day(d):
        return timezone.make_aware(datetime.combine(d, time.min), tz)

    def _end_of_day(d):
        return timezone.make_aware(datetime.combine(d, time.max), tz)

    p = (preset or "").strip().lower()
    if p == "today":
        return _start_of_day(today), _end_of_day(today), today.isoformat(), today.isoformat()
    if p == "yesterday":
        y = today - timedelta(days=1)
        return _start_of_day(y), _end_of_day(y), y.isoformat(), y.isoformat()
    if p == "7d":
        start = today - timedelta(days=6)
        return _start_of_day(start), _end_of_day(today), start.isoformat(), today.isoformat()
    if p == "30d":
        start = today - timedelta(days=29)
        return _start_of_day(start), _end_of_day(today), start.isoformat(), today.isoformat()
    if p == "this_month":
        start = today.replace(day=1)
        return _start_of_day(start), _end_of_day(today), start.isoformat(), today.isoformat()
    if p == "all":
        return None, None, "", ""

    parsed_from = parse_date(date_from_raw) if date_from_raw else None
    parsed_to = parse_date(date_to_raw) if date_to_raw else None
    start_dt = _start_of_day(parsed_from) if parsed_from else None
    end_dt = _end_of_day(parsed_to) if parsed_to else None
    return (
        start_dt,
        end_dt,
        parsed_from.isoformat() if parsed_from else "",
        parsed_to.isoformat() if parsed_to else "",
    )


class AdminTargetAnalyticsView(APIView):
    """Real-time Instagram Target / UTM Analytics excluding CANCELLED orders from sales KPIs."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        tags=["Admin - Target Analytics"],
        summary="Get Instagram Target / UTM analytics with strict cancelled-order exclusion",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        preset = (request.query_params.get("preset") or "30d").strip()
        date_from_raw = (request.query_params.get("date_from") or "").strip()
        date_to_raw = (request.query_params.get("date_to") or "").strip()
        source_filter = (request.query_params.get("source") or "").strip().lower()
        campaign_filter = (request.query_params.get("campaign") or "").strip().lower()

        if date_from_raw or date_to_raw:
            preset = "custom"

        start_dt, end_dt, df_str, dt_str = _resolve_date_range(
            preset, date_from_raw, date_to_raw
        )

        visits_qs = AdVisit.objects.all()
        orders_qs = Order.objects.exclude(utm_campaign="").prefetch_related("items")

        if start_dt:
            visits_qs = visits_qs.filter(created_at__gte=start_dt)
            orders_qs = orders_qs.filter(created_at__gte=start_dt)
        if end_dt:
            visits_qs = visits_qs.filter(created_at__lte=end_dt)
            orders_qs = orders_qs.filter(created_at__lte=end_dt)

        if source_filter:
            visits_qs = visits_qs.filter(utm_source=source_filter)
            orders_qs = orders_qs.filter(utm_source=source_filter)

        all_visits = list(visits_qs)
        all_orders = list(orders_qs)

        # Build per-campaign buckets
        campaigns_map: dict[tuple[str, str], dict] = {}
        global_visitor_ids: set[str] = set()

        def _get_bucket(src: str, camp: str) -> dict:
            key = (src or "unknown", camp or "unknown")
            if key not in campaigns_map:
                campaigns_map[key] = {
                    "utm_source": key[0],
                    "utm_medium": "",
                    "utm_campaign": key[1],
                    "visits": 0,
                    "_visitors": set(),
                    "orders_count": 0,
                    "delivered_orders": 0,
                    "in_progress_orders": 0,
                    "cancelled_orders_excluded": 0,
                    "items_count": 0,
                    "revenue": Decimal("0.00"),
                    "_contents": {},
                    "_orders": [],
                }
            return campaigns_map[key]

        def _get_content(bucket: dict, content: str) -> dict:
            ckey = content or "(standart)"
            if ckey not in bucket["_contents"]:
                bucket["_contents"][ckey] = {
                    "utm_content": ckey,
                    "visits": 0,
                    "_visitors": set(),
                    "orders_count": 0,
                    "cancelled_orders_excluded": 0,
                    "items_count": 0,
                    "revenue": Decimal("0.00"),
                }
            return bucket["_contents"][ckey]

        for v in all_visits:
            bucket = _get_bucket(v.utm_source, v.utm_campaign)
            if not bucket["utm_medium"] and v.utm_medium:
                bucket["utm_medium"] = v.utm_medium
            bucket["visits"] += 1
            bucket["_visitors"].add(v.visitor_id)
            global_visitor_ids.add(v.visitor_id)

            c_bucket = _get_content(bucket, v.utm_content)
            c_bucket["visits"] += 1
            c_bucket["_visitors"].add(v.visitor_id)

        total_valid_orders = 0
        total_delivered_orders = 0
        total_in_progress_orders = 0
        total_cancelled_excluded = 0
        total_valid_items = 0
        total_valid_revenue = Decimal("0.00")

        for order in all_orders:
            bucket = _get_bucket(order.utm_source, order.utm_campaign)
            if not bucket["utm_medium"] and order.utm_medium:
                bucket["utm_medium"] = order.utm_medium
            c_bucket = _get_content(bucket, order.utm_content)

            order_items_qty = sum(it.quantity for it in order.items.all())

            # CRITICAL: CANCELLED orders MUST be excluded from all sales KPIs!
            if order.status == OrderStatus.CANCELLED:
                bucket["cancelled_orders_excluded"] += 1
                c_bucket["cancelled_orders_excluded"] += 1
                total_cancelled_excluded += 1
                continue

            # Valid (non-cancelled) order
            bucket["orders_count"] += 1
            bucket["items_count"] += order_items_qty
            bucket["revenue"] += order.final_amount

            c_bucket["orders_count"] += 1
            c_bucket["items_count"] += order_items_qty
            c_bucket["revenue"] += order.final_amount

            total_valid_orders += 1
            total_valid_items += order_items_qty
            total_valid_revenue += order.final_amount

            if order.status == OrderStatus.DELIVERED:
                bucket["delivered_orders"] += 1
                total_delivered_orders += 1
            elif order.status in IN_PROGRESS_STATUSES:
                bucket["in_progress_orders"] += 1
                total_in_progress_orders += 1

            bucket["_orders"].append(
                {
                    "id": str(order.id),
                    "order_number": order.order_number,
                    "status": order.status,
                    "customer_name": order.customer_name,
                    "customer_phone": order.customer_phone,
                    "delivery_region": order.delivery_region,
                    "items_count": order_items_qty,
                    "final_amount": f"{order.final_amount:.2f}",
                    "utm_source": order.utm_source,
                    "utm_campaign": order.utm_campaign,
                    "utm_content": order.utm_content,
                    "ad_first_visit_at": (
                        order.ad_first_visit_at.isoformat()
                        if order.ad_first_visit_at
                        else None
                    ),
                    "created_at": order.created_at.isoformat(),
                }
            )

        campaigns_out = []
        selected_detail = None

        for bucket in sorted(
            campaigns_map.values(),
            key=lambda b: (b["orders_count"], b["visits"], b["revenue"]),
            reverse=True,
        ):
            uniq_visitors = len(bucket["_visitors"])
            conv = (
                round((bucket["orders_count"] / uniq_visitors) * 100, 2)
                if uniq_visitors > 0
                else 0.0
            )
            contents_out = []
            for cb in sorted(
                bucket["_contents"].values(),
                key=lambda c: (c["orders_count"], c["visits"]),
                reverse=True,
            ):
                c_uniq = len(cb["_visitors"])
                contents_out.append(
                    {
                        "utm_content": cb["utm_content"],
                        "visits": cb["visits"],
                        "unique_visitors": c_uniq,
                        "orders_count": cb["orders_count"],
                        "cancelled_orders_excluded": cb["cancelled_orders_excluded"],
                        "items_count": cb["items_count"],
                        "revenue": f"{cb['revenue']:.2f}",
                        "conversion_rate": (
                            round((cb["orders_count"] / c_uniq) * 100, 2)
                            if c_uniq > 0
                            else 0.0
                        ),
                    }
                )

            item = {
                "utm_source": bucket["utm_source"],
                "utm_medium": bucket["utm_medium"],
                "utm_campaign": bucket["utm_campaign"],
                "visits": bucket["visits"],
                "unique_visitors": uniq_visitors,
                "orders_count": bucket["orders_count"],
                "delivered_orders": bucket["delivered_orders"],
                "in_progress_orders": bucket["in_progress_orders"],
                "cancelled_orders_excluded": bucket["cancelled_orders_excluded"],
                "items_count": bucket["items_count"],
                "revenue": f"{bucket['revenue']:.2f}",
                "conversion_rate": conv,
                "contents": contents_out,
            }
            campaigns_out.append(item)

            if campaign_filter and bucket["utm_campaign"].lower() == campaign_filter:
                selected_detail = {
                    **item,
                    "orders": sorted(
                        bucket["_orders"], key=lambda o: o["created_at"], reverse=True
                    )[:200],
                }

        unique_total = len(global_visitor_ids)
        global_conv = (
            round((total_valid_orders / unique_total) * 100, 2)
            if unique_total > 0
            else 0.0
        )

        available_sources = sorted(
            set(
                list(AdVisit.objects.values_list("utm_source", flat=True).distinct())
                + list(
                    Order.objects.exclude(utm_source="")
                    .values_list("utm_source", flat=True)
                    .distinct()
                )
            )
        )

        return Response(
            {
                "date_range": {
                    "preset": preset,
                    "date_from": df_str,
                    "date_to": dt_str,
                },
                "available_sources": available_sources,
                "summary": {
                    "total_visits": len(all_visits),
                    "unique_visitors": unique_total,
                    "total_orders": total_valid_orders,
                    "delivered_orders": total_delivered_orders,
                    "in_progress_orders": total_in_progress_orders,
                    "cancelled_orders_excluded": total_cancelled_excluded,
                    "total_items": total_valid_items,
                    "total_revenue": f"{total_valid_revenue:.2f}",
                    "conversion_rate": global_conv,
                },
                "campaigns": campaigns_out,
                "selected_campaign_detail": selected_detail,
            }
        )
