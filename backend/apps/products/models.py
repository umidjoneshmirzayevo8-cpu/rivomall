"""Category, Brand, Product, and ProductImage models for RivoMall."""
from decimal import Decimal
import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q
from django.utils.text import slugify

from apps.common.models import TimeStampedModel


def generate_unique_slug(model_cls, value: str, instance_id=None) -> str:
    """Create a unique slug for a given model instance."""
    base_slug = slugify(value) or f"item-{uuid.uuid4().hex[:8]}"
    slug = base_slug
    counter = 1
    queryset = model_cls.objects.all()
    if instance_id is not None:
        queryset = queryset.exclude(pk=instance_id)
    while queryset.filter(slug=slug).exists():
        slug = f"{base_slug}-{counter}"
        counter += 1
    return slug


class Category(models.Model):
    """Hierarchical product category."""

    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=180, unique=True, blank=True)
    parent = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="children",
    )
    image = models.ImageField(upload_to="categories/%Y/%m/", null=True, blank=True)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    is_popular = models.BooleanField(default=False, db_index=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "categories"
        verbose_name = "Category"
        verbose_name_plural = "Categories"
        ordering = ["display_order", "name"]

    def clean(self) -> None:
        if self.parent_id and self.parent_id == self.pk:
            raise ValidationError("Kategoriya o‘zini o‘ziga ota kategoriya qila olmaydi.")

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = generate_unique_slug(Category, self.name, self.pk)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Brand(models.Model):
    """Product manufacturer / brand."""

    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=150, unique=True, blank=True)
    logo = models.ImageField(upload_to="brands/%Y/%m/", null=True, blank=True)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "brands"
        verbose_name = "Brand"
        verbose_name_plural = "Brands"
        ordering = ["name"]

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = generate_unique_slug(Brand, self.name, self.pk)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Product(TimeStampedModel):
    """Core sellable product with pricing, discounts, specs, and inventory count."""

    name = models.CharField(max_length=255, db_index=True)
    slug = models.SlugField(max_length=280, unique=True, blank=True)
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="products",
    )
    brand = models.ForeignKey(
        Brand,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="products",
    )
    sku = models.CharField(max_length=64, unique=True, db_index=True)
    price = models.DecimalField(max_digits=14, decimal_places=2)
    discount_price = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True
    )
    stock_quantity = models.PositiveIntegerField(default=0)
    short_description = models.CharField(max_length=500, blank=True, default="")
    description = models.TextField(blank=True, default="")
    specifications = models.JSONField(default=dict, blank=True)

    is_active = models.BooleanField(default=True, db_index=True)
    is_featured = models.BooleanField(default=False, db_index=True)
    is_new_arrival = models.BooleanField(default=True, db_index=True)
    is_best_seller = models.BooleanField(default=False, db_index=True)
    sales_count = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "products"
        verbose_name = "Product"
        verbose_name_plural = "Products"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(price__gte=0),
                name="product_price_gte_0",
            ),
            models.CheckConstraint(
                condition=Q(discount_price__isnull=True)
                | (Q(discount_price__gte=0) & Q(discount_price__lt=F("price"))),
                name="product_discount_lt_price",
            ),
        ]

    def clean(self) -> None:
        if self.price is not None and self.price < 0:
            raise ValidationError({"price": "Narx manfiy bo‘lishi mumkin emas."})
        if self.discount_price is not None:
            if self.discount_price < 0:
                raise ValidationError(
                    {"discount_price": "Chegirma narx manfiy bo‘lishi mumkin emas."}
                )
            if self.price is not None and self.discount_price >= self.price:
                raise ValidationError(
                    {
                        "discount_price": "Chegirma narx asosiy narxdan kichik bo‘lishi kerak."
                    }
                )

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = generate_unique_slug(Product, self.name, self.pk)
        if not self.sku:
            self.sku = f"RM-{uuid.uuid4().hex[:8].upper()}"
        super().save(*args, **kwargs)

    @property
    def effective_price(self) -> Decimal:
        if self.discount_price is not None:
            return self.discount_price
        return self.price

    @property
    def discount_percent(self) -> int:
        if self.discount_price is not None and self.price > 0:
            ratio = (self.price - self.discount_price) / self.price
            return int(round(ratio * 100))
        return 0

    @property
    def in_stock(self) -> bool:
        return self.stock_quantity > 0

    @property
    def primary_image(self):
        prefetched = getattr(self, "_prefetched_objects_cache", {}).get("images")
        images = prefetched if prefetched is not None else self.images.all()
        for img in images:
            if img.is_primary:
                return img
        return images[0] if images else None

    def __str__(self) -> str:
        return f"{self.name} ({self.sku})"


class ProductImage(models.Model):
    """Gallery images for a product."""

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image = models.ImageField(upload_to="products/%Y/%m/")
    alt_text = models.CharField(max_length=255, blank=True, default="")
    is_primary = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "product_images"
        verbose_name = "Product Image"
        verbose_name_plural = "Product Images"
        ordering = ["-is_primary", "display_order", "created_at"]

    def save(self, *args, **kwargs) -> None:
        super().save(*args, **kwargs)
        if self.is_primary:
            ProductImage.objects.filter(product_id=self.product_id).exclude(
                pk=self.pk
            ).update(is_primary=False)

    def __str__(self) -> str:
        return f"Image for {self.product.name} (primary={self.is_primary})"
