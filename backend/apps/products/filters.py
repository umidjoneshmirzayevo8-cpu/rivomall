"""QuerySet filters for product catalog."""
from django.db.models import Q
import django_filters

from .models import Category, Product


class ProductFilter(django_filters.FilterSet):
    """Filter products by category tree, brand, effective price range, stock, and flags."""

    category = django_filters.CharFilter(method="filter_by_category")
    brand = django_filters.CharFilter(method="filter_by_brand")
    min_price = django_filters.NumberFilter(method="filter_min_price")
    max_price = django_filters.NumberFilter(method="filter_max_price")
    in_stock = django_filters.BooleanFilter(method="filter_in_stock")
    has_discount = django_filters.BooleanFilter(method="filter_has_discount")

    class Meta:
        model = Product
        fields = (
            "is_active",
            "is_featured",
            "is_new_arrival",
            "is_best_seller",
        )

    def filter_by_category(self, queryset, name, value):
        if not value:
            return queryset
        if str(value).isdigit():
            cat = Category.objects.filter(id=int(value)).first()
        else:
            cat = Category.objects.filter(slug=value).first()
        if not cat:
            return queryset.none()
        child_ids = list(cat.children.values_list("id", flat=True))
        return queryset.filter(category_id__in=[cat.id, *child_ids])

    def filter_by_brand(self, queryset, name, value):
        if not value:
            return queryset
        if str(value).isdigit():
            return queryset.filter(brand_id=int(value))
        return queryset.filter(brand__slug=value)

    def filter_min_price(self, queryset, name, value):
        return queryset.filter(effective_price_annotated__gte=value)

    def filter_max_price(self, queryset, name, value):
        return queryset.filter(effective_price_annotated__lte=value)

    def filter_in_stock(self, queryset, name, value):
        if value is True:
            return queryset.filter(stock_quantity__gt=0)
        if value is False:
            return queryset.filter(stock_quantity=0)
        return queryset

    def filter_has_discount(self, queryset, name, value):
        if value is True:
            return queryset.filter(discount_price__isnull=False)
        if value is False:
            return queryset.filter(discount_price__isnull=True)
        return queryset
