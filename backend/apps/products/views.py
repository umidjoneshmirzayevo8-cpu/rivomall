"""Catalog views for public storefront, bot browsing, and admin management."""
from django.db.models import Count, Q
from django.db.models.functions import Coalesce
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authentication.permissions import IsAdminRole

from .filters import ProductFilter
from .models import Brand, Category, Product, ProductImage
from .serializers import (
    AdminProductWriteSerializer,
    BrandSerializer,
    CategorySerializer,
    MultiProductImageUploadSerializer,
    ProductDetailSerializer,
    ProductImageSerializer,
    ProductListSerializer,
)


def _product_base_queryset():
    return (
        Product.objects.select_related("category", "brand")
        .prefetch_related("images")
        .annotate(effective_price_annotated=Coalesce("discount_price", "price"))
    )


@extend_schema(tags=["Catalog - Public"])
class PublicCategoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Public read-only category endpoints."""

    permission_classes = (AllowAny,)
    serializer_class = CategorySerializer
    lookup_field = "slug"
    filterset_fields = ("is_popular", "parent")
    search_fields = ("name",)
    pagination_class = None

    def get_queryset(self):
        qs = (
            Category.objects.filter(is_active=True)
            .annotate(
                products_count=Count("products", filter=Q(products__is_active=True))
            )
            .order_by("display_order", "name")
        )
        if self.request.query_params.get("top_level") == "true":
            qs = qs.filter(parent__isnull=True)
        return qs


@extend_schema(tags=["Catalog - Public"])
class PublicBrandViewSet(viewsets.ReadOnlyModelViewSet):
    """Public read-only brand endpoints."""

    permission_classes = (AllowAny,)
    serializer_class = BrandSerializer
    lookup_field = "slug"
    pagination_class = None

    def get_queryset(self):
        return Brand.objects.filter(is_active=True).order_by("name")


@extend_schema(tags=["Catalog - Public"])
class PublicProductViewSet(viewsets.ReadOnlyModelViewSet):
    """Public catalog listing and product detail views."""

    permission_classes = (AllowAny,)
    lookup_field = "slug"
    filterset_class = ProductFilter
    search_fields = (
        "name",
        "sku",
        "short_description",
        "category__name",
        "brand__name",
    )
    ordering_fields = (
        "created_at",
        "price",
        "effective_price_annotated",
        "sales_count",
        "stock_quantity",
    )
    ordering = ("-created_at",)

    def get_queryset(self):
        return _product_base_queryset().filter(is_active=True, category__is_active=True)

    def get_serializer_class(self):
        if self.action == "retrieve":
            return ProductDetailSerializer
        return ProductListSerializer


class HomeCatalogView(APIView):
    """Aggregated storefront homepage sections in one optimized request."""

    permission_classes = (AllowAny,)

    @extend_schema(
        tags=["Catalog - Public"],
        summary="Homepage sections (featured, popular categories, new arrivals, discounts, best sellers)",
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request):
        active_products = _product_base_queryset().filter(
            is_active=True, category__is_active=True
        )
        popular_categories = (
            Category.objects.filter(is_active=True, is_popular=True)
            .annotate(
                products_count=Count("products", filter=Q(products__is_active=True))
            )
            .order_by("display_order", "name")[:8]
        )
        featured = active_products.filter(is_featured=True)[:8]
        new_arrivals = active_products.filter(is_new_arrival=True).order_by(
            "-created_at"
        )[:8]
        discounted = active_products.filter(discount_price__isnull=False).order_by(
            "-created_at"
        )[:8]
        best_sellers = active_products.filter(
            Q(is_best_seller=True) | Q(sales_count__gt=0)
        ).order_by("-sales_count", "-created_at")[:8]

        ctx = {"request": request}
        return Response(
            {
                "popular_categories": CategorySerializer(
                    popular_categories, many=True, context=ctx
                ).data,
                "featured_products": ProductListSerializer(
                    featured, many=True, context=ctx
                ).data,
                "new_arrivals": ProductListSerializer(
                    new_arrivals, many=True, context=ctx
                ).data,
                "discounted_products": ProductListSerializer(
                    discounted, many=True, context=ctx
                ).data,
                "best_sellers": ProductListSerializer(
                    best_sellers, many=True, context=ctx
                ).data,
            }
        )


@extend_schema(tags=["Admin - Catalog"])
class AdminCategoryViewSet(viewsets.ModelViewSet):
    """Admin CRUD for product categories."""

    permission_classes = (IsAdminRole,)
    serializer_class = CategorySerializer
    parser_classes = (MultiPartParser, FormParser, JSONParser)
    queryset = Category.objects.annotate(products_count=Count("products")).order_by(
        "display_order", "name"
    )
    search_fields = ("name", "slug")
    filterset_fields = ("is_active", "is_popular", "parent")


@extend_schema(tags=["Admin - Catalog"])
class AdminBrandViewSet(viewsets.ModelViewSet):
    """Admin CRUD for product brands."""

    permission_classes = (IsAdminRole,)
    serializer_class = BrandSerializer
    parser_classes = (MultiPartParser, FormParser, JSONParser)
    queryset = Brand.objects.all().order_by("name")
    search_fields = ("name", "slug")
    filterset_fields = ("is_active",)


@extend_schema(tags=["Admin - Catalog"])
class AdminProductViewSet(viewsets.ModelViewSet):
    """Admin CRUD for products, stock, pricing, and image uploads."""

    permission_classes = (IsAdminRole,)
    parser_classes = (MultiPartParser, FormParser, JSONParser)
    filterset_class = ProductFilter
    search_fields = ("name", "sku", "category__name", "brand__name")
    ordering_fields = (
        "created_at",
        "price",
        "effective_price_annotated",
        "stock_quantity",
        "sales_count",
    )

    def get_queryset(self):
        return _product_base_queryset()

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return AdminProductWriteSerializer
        if self.action == "retrieve":
            return ProductDetailSerializer
        return ProductListSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = serializer.save()
        product = _product_base_queryset().get(pk=product.pk)
        return Response(
            ProductDetailSerializer(product, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        product = serializer.save()
        product = _product_base_queryset().get(pk=product.pk)
        return Response(
            ProductDetailSerializer(product, context={"request": request}).data
        )

    @extend_schema(
        summary="Upload multiple images for a product",
        request=MultiProductImageUploadSerializer,
        responses={201: ProductImageSerializer(many=True)},
    )
    @action(
        detail=True,
        methods=["post"],
        url_path="upload-images",
        parser_classes=[MultiPartParser, FormParser],
    )
    def upload_images(self, request, pk=None):
        product = self.get_object()
        serializer = MultiProductImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        images = serializer.validated_data["images"]
        set_first_primary = serializer.validated_data["set_first_as_primary"]
        has_primary = product.images.filter(is_primary=True).exists()

        created = []
        base_order = product.images.count()
        for idx, file_obj in enumerate(images):
            is_primary = (set_first_primary and idx == 0) or (
                not has_primary and idx == 0
            )
            img = ProductImage.objects.create(
                product=product,
                image=file_obj,
                alt_text=product.name,
                is_primary=is_primary,
                display_order=base_order + idx,
            )
            created.append(img)

        return Response(
            ProductImageSerializer(
                created, many=True, context={"request": request}
            ).data,
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=["Admin - Catalog"])
class AdminProductImageViewSet(
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Admin endpoints for updating or deleting individual product images."""

    permission_classes = (IsAdminRole,)
    serializer_class = ProductImageSerializer
    queryset = ProductImage.objects.all()
