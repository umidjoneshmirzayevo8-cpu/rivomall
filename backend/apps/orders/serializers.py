"""Serializers for Cart, Checkout, Orders, QR Verification, and Admin Analytics."""
from rest_framework import serializers

from apps.common.validators import normalize_phone_number, validate_phone_number
from apps.products.models import Product
from apps.products.serializers import ProductListSerializer
from apps.settings_app.models import StoreSetting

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

    def _normalize_and_validate_phone(self, value: str) -> str:
        normalized = normalize_phone_number(value)
        validate_phone_number(normalized)
        return normalized

    def validate_customer_phone(self, value: str) -> str:
        return self._normalize_and_validate_phone(value)

    def validate_customer_phone_secondary(self, value: str) -> str:
        return self._normalize_and_validate_phone(value)


class OrderItemSerializer(serializers.ModelSerializer):
    """Read-only order item preserving historical product & price snapshot."""

    product_slug = serializers.CharField(
        source="product.slug", read_only=True, allow_null=True
    )

    class Meta:
        model = OrderItem
        fields = (
            "id",
            "product",
            "product_slug",
            "product_name_snapshot",
            "product_sku_snapshot",
            "unit_price_snapshot",
            "quantity",
            "total_price_snapshot",
        )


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
            "delivered_at",
            "cancelled_at",
            "returned_at",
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
