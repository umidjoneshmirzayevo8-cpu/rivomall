"""Cart, Order, OrderItem, and OrderStatusHistory models."""
from decimal import Decimal
import uuid

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.common.models import TimeStampedModel
from apps.common.validators import normalize_phone_number, validate_phone_number
from apps.products.models import Product


class OrderStatus(models.TextChoices):
    """Order processing and delivery lifecycle statuses."""

    NEW = "NEW", "Yangi"
    CONFIRMED = "CONFIRMED", "Tasdiqlandi"
    PREPARING = "PREPARING", "Tayyorlanmoqda"
    ASSIGNED = "ASSIGNED", "Kuryerga biriktirildi"
    ON_THE_WAY = "ON_THE_WAY", "Yo‘lda"
    DELIVERED = "DELIVERED", "Yetkazildi"
    CANCELLED = "CANCELLED", "Bekor qilindi"
    RETURNED = "RETURNED", "Qaytarildi"


class PaymentMethod(models.TextChoices):
    """Customer-selectable payment methods (offline cash or card on delivery/terminal)."""

    CASH = "CASH", "Naqd pul"
    CARD = "CARD", "Karta orqali"


class PaymentStatus(models.TextChoices):
    """Order payment collection state."""

    PENDING = "PENDING", "To‘lanmagan"
    PAID = "PAID", "To‘langan"


class Cart(TimeStampedModel):
    """Persistent shopping cart linked to an authenticated user."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="cart",
    )

    class Meta:
        db_table = "carts"
        verbose_name = "Cart"
        verbose_name_plural = "Carts"

    @property
    def total_items(self) -> int:
        return sum(item.quantity for item in self.items.all())

    @property
    def subtotal(self) -> Decimal:
        total = Decimal("0.00")
        for item in self.items.select_related("product").all():
            total += item.product.effective_price * item.quantity
        return total

    def __str__(self) -> str:
        return f"Cart ({self.user.phone_number})"


class CartItem(models.Model):
    """Single product line inside a shopping cart."""

    cart = models.ForeignKey(
        Cart,
        on_delete=models.CASCADE,
        related_name="items",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="cart_items",
    )
    quantity = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "cart_items"
        verbose_name = "Cart Item"
        verbose_name_plural = "Cart Items"
        constraints = [
            models.UniqueConstraint(
                fields=["cart", "product"],
                name="unique_cart_product",
            ),
            models.CheckConstraint(
                condition=Q(quantity__gte=1),
                name="cart_item_qty_gte_1",
            ),
        ]

    @property
    def line_total(self) -> Decimal:
        return self.product.effective_price * self.quantity

    def __str__(self) -> str:
        return f"{self.product.name} × {self.quantity}"


class Order(TimeStampedModel):
    """Customer order with immutable pricing totals, payment selection, courier, and QR verification."""

    order_number = models.CharField(
        max_length=32, unique=True, db_index=True, blank=True
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="orders",
    )
    courier = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_orders",
    )
    status = models.CharField(
        max_length=20,
        choices=OrderStatus.choices,
        default=OrderStatus.NEW,
        db_index=True,
    )
    payment_method = models.CharField(
        max_length=16,
        choices=PaymentMethod.choices,
        default=PaymentMethod.CASH,
    )
    payment_status = models.CharField(
        max_length=16,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )

    total_products_amount = models.DecimalField(max_digits=14, decimal_places=2)
    delivery_fee = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    discount_amount = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal("0.00")
    )
    final_amount = models.DecimalField(max_digits=14, decimal_places=2)

    customer_name = models.CharField(max_length=150)
    customer_phone = models.CharField(
        max_length=20, validators=[validate_phone_number]
    )
    customer_phone_secondary = models.CharField(
        max_length=20, validators=[validate_phone_number], blank=True, default=""
    )
    delivery_address = models.TextField()
    delivery_landmark = models.CharField(max_length=255, blank=True, default="")
    delivery_latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    delivery_longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    notes = models.TextField(blank=True, default="")

    qr_code_token = models.CharField(
        max_length=128, unique=True, db_index=True, blank=True, null=True
    )
    qr_code_image = models.ImageField(
        upload_to="qrcodes/%Y/%m/", null=True, blank=True
    )

    assigned_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    returned_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "orders"
        verbose_name = "Order"
        verbose_name_plural = "Orders"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(status__in=OrderStatus.values),
                name="valid_order_status",
            ),
            models.CheckConstraint(
                condition=Q(payment_method__in=PaymentMethod.values),
                name="valid_order_payment_method",
            ),
            models.CheckConstraint(
                condition=Q(payment_status__in=PaymentStatus.values),
                name="valid_order_payment_status",
            ),
            models.CheckConstraint(
                condition=Q(final_amount__gte=0),
                name="order_final_amount_gte_0",
            ),
        ]

    def save(self, *args, **kwargs) -> None:
        if self.customer_phone:
            self.customer_phone = normalize_phone_number(self.customer_phone)
        if not self.order_number:
            self.order_number = f"RM-{uuid.uuid4().hex[:8].upper()}"
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"Order #{self.order_number} [{self.status}]"


class OrderItem(TimeStampedModel):
    """Snapshot of a purchased product line at checkout time."""

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="items",
    )
    product = models.ForeignKey(
        Product,
        on_delete=models.SET_NULL,
        null=True,
        related_name="order_items",
    )
    product_name_snapshot = models.CharField(max_length=255)
    product_sku_snapshot = models.CharField(max_length=64)
    unit_price_snapshot = models.DecimalField(max_digits=14, decimal_places=2)
    quantity = models.PositiveIntegerField()
    total_price_snapshot = models.DecimalField(max_digits=14, decimal_places=2)

    class Meta:
        db_table = "order_items"
        verbose_name = "Order Item"
        verbose_name_plural = "Order Items"
        constraints = [
            models.CheckConstraint(
                condition=Q(quantity__gte=1),
                name="order_item_qty_gte_1",
            )
        ]

    def __str__(self) -> str:
        return f"{self.product_name_snapshot} × {self.quantity}"


class OrderStatusHistory(models.Model):
    """Audit trail of all status transitions on an order."""

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="history",
    )
    old_status = models.CharField(max_length=20, blank=True, default="")
    new_status = models.CharField(max_length=20, choices=OrderStatus.choices)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="order_status_changes",
    )
    comment = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "order_status_history"
        verbose_name = "Order Status History"
        verbose_name_plural = "Order Status Histories"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.order.order_number}: {self.old_status or 'INIT'} -> {self.new_status}"
