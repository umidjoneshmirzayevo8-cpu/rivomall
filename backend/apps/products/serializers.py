"""Serializers for catalog categories, brands, products, and multi-image uploads."""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.common.serializers import MultipartSafeModelSerializer
from apps.common.validators import validate_uploaded_image


def _validate_image_or_raise(file_obj):
    if file_obj:
        try:
            validate_uploaded_image(file_obj)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
    return file_obj

from .models import Brand, Category, Product, ProductImage


class BrandSerializer(MultipartSafeModelSerializer):
    """Serializer for product brands."""

    class Meta:
        model = Brand
        fields = (
            "id",
            "name",
            "slug",
            "logo",
            "description",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"slug": {"required": False}}

    def validate_logo(self, value):
        return _validate_image_or_raise(value)


class CategoryChildSerializer(serializers.ModelSerializer):
    """Lightweight nested serializer for child categories."""

    class Meta:
        model = Category
        fields = ("id", "name", "slug", "image", "is_popular", "display_order")


class CategorySerializer(MultipartSafeModelSerializer):
    """Serializer for product categories including active subcategories."""

    children = serializers.SerializerMethodField()
    products_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = (
            "id",
            "name",
            "slug",
            "parent",
            "image",
            "description",
            "is_active",
            "is_popular",
            "display_order",
            "products_count",
            "children",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")
        extra_kwargs = {"slug": {"required": False}}

    def get_children(self, obj: Category) -> list[dict]:
        children_qs = obj.children.filter(is_active=True).order_by(
            "display_order", "name"
        )
        return CategoryChildSerializer(
            children_qs, many=True, context=self.context
        ).data

    def validate_image(self, value):
        return _validate_image_or_raise(value)

    def validate_parent(self, value: Category | None) -> Category | None:
        if self.instance and value and value.pk == self.instance.pk:
            raise serializers.ValidationError(
                "Kategoriya o‘zini o‘ziga ota kategoriya qila olmaydi."
            )
        return value


class ProductImageSerializer(serializers.ModelSerializer):
    """Serializer for product gallery images."""

    class Meta:
        model = ProductImage
        fields = ("id", "image", "alt_text", "is_primary", "display_order", "created_at")
        read_only_fields = ("id", "created_at")


class ProductListSerializer(serializers.ModelSerializer):
    """Compact product representation for catalog grids and lists."""

    category_name = serializers.CharField(source="category.name", read_only=True)
    category_slug = serializers.CharField(source="category.slug", read_only=True)
    brand_name = serializers.CharField(
        source="brand.name", read_only=True, allow_null=True
    )
    effective_price = serializers.DecimalField(
        max_digits=14, decimal_places=2, read_only=True
    )
    discount_percent = serializers.IntegerField(read_only=True)
    in_stock = serializers.BooleanField(read_only=True)
    primary_image = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            "id",
            "name",
            "slug",
            "sku",
            "category",
            "category_name",
            "category_slug",
            "brand",
            "brand_name",
            "price",
            "discount_price",
            "effective_price",
            "discount_percent",
            "stock_quantity",
            "in_stock",
            "short_description",
            "is_active",
            "is_featured",
            "is_new_arrival",
            "is_best_seller",
            "sales_count",
            "primary_image",
            "created_at",
        )

    def get_primary_image(self, obj: Product) -> str | None:
        img = obj.primary_image
        if not img or not img.image:
            return None
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(img.image.url)
        return img.image.url


class AdminProductListSerializer(ProductListSerializer):
    """Admin product list serializer with annotated order count and total quantity."""

    orders_count = serializers.IntegerField(read_only=True, default=0)
    ordered_quantity = serializers.IntegerField(read_only=True, default=0)

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + (
            "orders_count",
            "ordered_quantity",
        )


class ProductDetailSerializer(ProductListSerializer):
    """Full product details including gallery images and specifications."""

    images = ProductImageSerializer(many=True, read_only=True)
    related_products = serializers.SerializerMethodField()

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + (
            "description",
            "specifications",
            "images",
            "related_products",
            "updated_at",
        )

    def get_related_products(self, obj: Product) -> list[dict]:
        related_qs = (
            Product.objects.filter(category=obj.category, is_active=True)
            .exclude(id=obj.id)
            .select_related("category", "brand")
            .prefetch_related("images")[:4]
        )
        return ProductListSerializer(
            related_qs, many=True, context=self.context
        ).data


class AdminProductWriteSerializer(MultipartSafeModelSerializer):
    """Admin serializer supporting product creation/update and multi-image upload."""

    uploaded_images = serializers.ListField(
        child=serializers.ImageField(),
        write_only=True,
        required=False,
    )

    class Meta:
        model = Product
        fields = (
            "id",
            "name",
            "slug",
            "category",
            "brand",
            "sku",
            "price",
            "discount_price",
            "stock_quantity",
            "short_description",
            "description",
            "specifications",
            "is_active",
            "is_featured",
            "is_new_arrival",
            "is_best_seller",
            "uploaded_images",
        )
        read_only_fields = ("id",)
        extra_kwargs = {
            "slug": {"required": False, "allow_blank": True},
            "sku": {"required": False, "allow_blank": True},
        }

    def validate_uploaded_images(self, value):
        for img_file in value:
            _validate_image_or_raise(img_file)
        return value

    def validate(self, attrs: dict) -> dict:
        price = attrs.get("price", getattr(self.instance, "price", None))
        discount_price = attrs.get(
            "discount_price", getattr(self.instance, "discount_price", None)
        )
        if price is not None and price < 0:
            raise serializers.ValidationError(
                {"price": "Narx manfiy bo‘lishi mumkin emas."}
            )
        if discount_price is not None:
            if discount_price < 0:
                raise serializers.ValidationError(
                    {"discount_price": "Chegirma narx manfiy bo‘lishi mumkin emas."}
                )
            if price is not None and discount_price >= price:
                raise serializers.ValidationError(
                    {
                        "discount_price": "Chegirma narx asosiy narxdan kichik bo‘lishi kerak."
                    }
                )
        return attrs

    def _save_images(self, product: Product, images: list) -> None:
        has_primary = product.images.filter(is_primary=True).exists()
        for idx, img_file in enumerate(images):
            ProductImage.objects.create(
                product=product,
                image=img_file,
                alt_text=product.name,
                is_primary=(not has_primary and idx == 0),
                display_order=product.images.count() + idx,
            )

    @transaction.atomic
    def create(self, validated_data: dict) -> Product:
        uploaded_images = validated_data.pop("uploaded_images", [])
        product = super().create(validated_data)
        if uploaded_images:
            self._save_images(product, uploaded_images)
        return product

    @transaction.atomic
    def update(self, instance: Product, validated_data: dict) -> Product:
        uploaded_images = validated_data.pop("uploaded_images", [])
        product = super().update(instance, validated_data)
        if uploaded_images:
            self._save_images(product, uploaded_images)
        return product


class MultiProductImageUploadSerializer(serializers.Serializer):
    """Upload multiple images to an existing product."""

    images = serializers.ListField(
        child=serializers.ImageField(),
        allow_empty=False,
    )
    set_first_as_primary = serializers.BooleanField(default=False)

    def validate_images(self, value):
        for img_file in value:
            _validate_image_or_raise(img_file)
        return value
