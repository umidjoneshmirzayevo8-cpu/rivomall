"""Serializers for Cart, Checkout, Orders, QR Verification, and Admin Analytics."""
from rest_framework import serializers

from apps.common.validators import normalize_phone_number, validate_phone_number
from apps.products.models import Product
from apps.products.serializers import ProductListSerializer
from apps.settings_app.models import StoreSetting

from .region_parser import normalize_canonical_region

from .models import (
    Cart,
    CartItem,
    Order,
    OrderItem,
    OrderStatus,
    OrderStatusHistory,
    PaymentMethod,
)


class CartItemSerializer(serializers.ModelSerializer):
    """Cart item with live product summary and calculated line total."""

    product = ProductListSerializer(read_only=True)
    line_total = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )

    class Meta:
        model = CartItem
        fields = ("id", "product", "quantity", "line_total")


class CartSerializer(serializers.ModelSerializer):
    """Shopping cart summary including estimated delivery fee."""

    items = CartItemSerializer(many=True, read_only=True)
    total_items = serializers.IntegerField(read_only=True)
    subtotal = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    estimated_delivery_fee = serializers.SerializerMethodField()
    estimated_total = serializers.SerializerMethodField()
    free_delivery_threshold = serializers.SerializerMethodField()

    class Meta:
        model = Cart
        fields = (
            "id",
            "items",
            "total_items",
            "subtotal",
            "estimated_delivery_fee",
            "free_delivery_threshold",
            "estimated_total",
            "updated_at",
        )

    def _setting(self) -> StoreSetting:
        if not hasattr(self, "_cached_setting"):
            self._cached_setting = StoreSetting.get_solo()
        return self._cached_setting

    def get_estimated_delivery_fee(self, obj: Cart) -> str:
        if obj.total_items == 0:
            return "0.00"
        return f"{self._setting().calculate_delivery_fee(obj.subtotal):.2f}"

    def get_free_delivery_threshold(self, obj: Cart) -> str:
        return f"{self._setting().free_delivery_threshold:.2f}"

    def get_estimated_total(self, obj: Cart) -> str:
        if obj.total_items == 0:
            return "0.00"
        fee = self._setting().calculate_delivery_fee(obj.subtotal)
        return f"{(obj.subtotal + fee):.2f}"


class CartAddItemSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, default=1)


class CartUpdateItemSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=0)


class CartMergeSerializer(serializers.Serializer):
    items = CartAddItemSerializer(many=True)


class OrderItemInputSerializer(serializers.Serializer):
    product_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1)


class CheckoutSerializer(serializers.Serializer):
    """Order placement payload supporting Cart checkout or direct Buy Now items."""

    customer_name = serializers.CharField(max_length=150)
    customer_phone = serializers.CharField(max_length=20)
    customer_phone_secondary = serializers.CharField(max_length=20)
    delivery_address = serializers.CharField()
    delivery_region = serializers.CharField(
        max_length=100, required=True, allow_blank=False
    )
    delivery_city = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    delivery_landmark = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    delivery_latitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    delivery_longitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True
    )
    notes = serializers.CharField(required=False, allow_blank=True, default="")
    payment_method = serializers.ChoiceField(
        choices=PaymentMethod.choices, default=PaymentMethod.CASH
    )
    items = OrderItemInputSerializer(many=True, required=False)
    # Optional UTM attribution carried from cookie/session
    utm_source = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    utm_medium = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    utm_campaign = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    utm_content = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    utm_term = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    ad_visitor_id = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    ad_first_visit_at = serializers.DateTimeField(required=False, allow_null=True, default=None)

    def _normalize_and_validate_phone(self, value: str) -> str:
        normalized = normalize_phone_number(value)
        validate_phone_number(normalized)
        return normalized

    def validate_customer_phone(self, value: str) -> str:
        return self._normalize_and_validate_phone(value)

    def validate_customer_phone_secondary(self, value: str) -> str:
        return self._normalize_and_validate_phone(value)

    def validate_delivery_region(self, value: str) -> str:
        canonical = normalize_canonical_region(value)
        if not canonical:
            raise serializers.ValidationError(
                "Iltimos, qaysi viloyatda yashashingizni ro‘yxatdan tanlang."
            )
        return canonical


class OrderItemSerializer(serializers.ModelSerializer):
    """Read-only order item preserving historical product & price snapshot with barcode tracking."""

    product_slug = serializers.CharField(
        source="product.slug", read_only=True, allow_null=True
    )
    product_image = serializers.SerializerMethodField()
    item_status_display = serializers.CharField(
        source="get_item_status_display", read_only=True
    )
    remaining_quantity = serializers.IntegerField(read_only=True)
    returned_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    sold_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    net_amount = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )

    class Meta:
        model = OrderItem
        fields = (
            "id",
            "product",
            "product_slug",
            "product_image",
            "product_name_snapshot",
            "product_sku_snapshot",
            "unit_price_snapshot",
            "quantity",
            "total_price_snapshot",
            "barcode_code",
            "item_status",
            "item_status_display",
            "sold_quantity",
            "returned_quantity",
            "remaining_quantity",
            "returned_amount",
            "sold_amount",
            "net_amount",
            "dispatched_at",
            "sold_at",
            "returned_at",
        )

    def get_product_image(self, obj: OrderItem) -> str | None:
        product = obj.product
        if not product:
            return None
        img = (
            product.images.filter(is_primary=True).first()
            or product.images.order_by("display_order", "id").first()
        )
        if not img or not img.image:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(img.image.url)
        return img.image.url


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(
        source="changed_by.full_name", read_only=True, allow_null=True
    )

    class Meta:
        model = OrderStatusHistory
        fields = (
            "id",
            "old_status",
            "new_status",
            "changed_by",
            "changed_by_name",
            "comment",
            "created_at",
        )


class OrderCourierSummarySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    full_name = serializers.CharField()
    phone_number = serializers.CharField()
    vehicle_type = serializers.SerializerMethodField()
    vehicle_number = serializers.SerializerMethodField()

    def get_vehicle_type(self, obj) -> str:
        profile = getattr(obj, "courier_profile", None)
        return profile.vehicle_type if profile else ""

    def get_vehicle_number(self, obj) -> str:
        profile = getattr(obj, "courier_profile", None)
        return profile.vehicle_number if profile else ""


class OrderListSerializer(serializers.ModelSerializer):
    items_count = serializers.SerializerMethodField()
    courier_name = serializers.CharField(
        source="courier.full_name", read_only=True, allow_null=True
    )

    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "status",
            "payment_method",
            "payment_status",
            "total_products_amount",
            "delivery_fee",
            "final_amount",
            "customer_name",
            "customer_phone",
            "customer_phone_secondary",
            "delivery_address",
            "delivery_region",
            "delivery_city",
            "delivery_latitude",
            "delivery_longitude",
            "courier",
            "courier_name",
            "items_count",
            "created_at",
            "updated_at",
        )

    def get_items_count(self, obj: Order) -> int:
        return sum(i.quantity for i in obj.items.all())


class OrderDetailSerializer(OrderListSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    history = OrderStatusHistorySerializer(many=True, read_only=True)
    courier_info = OrderCourierSummarySerializer(source="courier", read_only=True)
    qr_code_image = serializers.SerializerMethodField()

    class Meta(OrderListSerializer.Meta):
        fields = OrderListSerializer.Meta.fields + (
            "delivery_landmark",
            "notes",
            "discount_amount",
            "qr_code_token",
            "qr_code_image",
            "courier_info",
            "items",
            "history",
            "assigned_at",
            "receipt_printed_at",
            "dispatched_at",
            "delivered_at",
            "cancelled_at",
            "returned_at",
            "utm_source",
            "utm_medium",
            "utm_campaign",
            "utm_content",
            "utm_term",
            "ad_visitor_id",
            "ad_first_visit_at",
        )

    def get_qr_code_image(self, obj: Order) -> str | None:
        if not obj.qr_code_image:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(obj.qr_code_image.url)
        return obj.qr_code_image.url


class AdminOrderStatusChangeSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=OrderStatus.choices)
    comment = serializers.CharField(required=False, allow_blank=True, default="")
    mark_paid = serializers.BooleanField(default=False)


class AdminAssignCourierSerializer(serializers.Serializer):
    courier_id = serializers.UUIDField()
    comment = serializers.CharField(required=False, allow_blank=True, default="")
