"""Tests for catalog models, filters, multi-image upload, and admin permissions."""
from decimal import Decimal
from io import BytesIO
import shutil
import tempfile

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

from apps.authentication.models import CustomUser, UserRole
from apps.orders.models import Order, OrderItem, OrderStatus, PaymentMethod
from apps.products.models import Brand, Category, Product, ProductImage


def make_test_image(name: str = "test.png", color: str = "blue") -> SimpleUploadedFile:
    buf = BytesIO()
    img = Image.new("RGB", (60, 60), color=color)
    img.save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


class CatalogAPITests(APITestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.admin = CustomUser.objects.create_user(
            phone_number="+998901000001",
            password="AdminPassword123!",
            full_name="Catalog Admin",
            role=UserRole.ADMIN,
        )
        self.customer = CustomUser.objects.create_user(
            phone_number="+998901000002",
            password="CustomerPassword123!",
            full_name="Regular Customer",
            role=UserRole.CUSTOMER,
        )
        self.parent_cat = Category.objects.create(
            name="Elektronika", is_popular=True, display_order=1
        )
        self.child_cat = Category.objects.create(
            name="Smartfonlar", parent=self.parent_cat, is_popular=True, display_order=2
        )
        self.brand = Brand.objects.create(name="Apple")

    def tearDown(self):
        shutil.rmtree(self.temp_media, ignore_errors=True)

    def test_discount_price_constraint_validation(self):
        product = Product(
            name="Bad Discount Item",
            category=self.child_cat,
            price=Decimal("100.00"),
            discount_price=Decimal("120.00"),
            stock_quantity=5,
        )
        with self.assertRaises(ValidationError):
            product.full_clean()

    def test_admin_can_crud_product_with_multi_images_and_public_filters(self):
        with override_settings(MEDIA_ROOT=self.temp_media):
            # Customer forbidden on admin product creation
            self.client.force_authenticate(user=self.customer)
            resp = self.client.post(
                reverse("admin-products-list"),
                {
                    "name": "iPhone 16 Pro",
                    "category": self.child_cat.id,
                    "price": "15000000.00",
                    "stock_quantity": 10,
                },
                format="json",
            )
            self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

            # Admin creates product with multiple uploaded images
            self.client.force_authenticate(user=self.admin)
            create_resp = self.client.post(
                reverse("admin-products-list"),
                {
                    "name": "iPhone 16 Pro",
                    "category": self.child_cat.id,
                    "brand": self.brand.id,
                    "price": "15000000.00",
                    "discount_price": "13900000.00",
                    "stock_quantity": 12,
                    "short_description": "Flagman smartfon",
                    "is_featured": True,
                    "is_best_seller": True,
                    "uploaded_images": [
                        make_test_image("iphone1.png", "black"),
                        make_test_image("iphone2.png", "silver"),
                    ],
                },
                format="multipart",
            )
            self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
            self.assertEqual(len(create_resp.data["images"]), 2)
            self.assertTrue(create_resp.data["images"][0]["is_primary"])
            self.assertEqual(create_resp.data["discount_percent"], 7)

            # Create second non-discounted item out of stock
            Product.objects.create(
                name="AirPods Max",
                category=self.parent_cat,
                brand=self.brand,
                price=Decimal("6500000.00"),
                stock_quantity=0,
                is_featured=False,
            )

            # Anonymous customer queries public catalog
            self.client.force_authenticate(user=None)
            list_resp = self.client.get(
                reverse("public-products-list"),
                {"category": self.parent_cat.slug, "in_stock": "true"},
            )
            self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(list_resp.data["count"], 1)
            self.assertEqual(list_resp.data["results"][0]["name"], "iPhone 16 Pro")

            # Filter by effective price range (discount_price 13.9M matches <= 14M)
            price_resp = self.client.get(
                reverse("public-products-list"),
                {"min_price": "13000000", "max_price": "14000000"},
            )
            self.assertEqual(price_resp.data["count"], 1)

            # Detail endpoint returns related products & specs
            detail_resp = self.client.get(
                reverse("public-products-detail", args=[create_resp.data["slug"]])
            )
            self.assertEqual(detail_resp.status_code, status.HTTP_200_OK)
            self.assertIn("related_products", detail_resp.data)

            # Home endpoint returns structured storefront sections
            home_resp = self.client.get(reverse("catalog-home"))
            self.assertEqual(home_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(len(home_resp.data["featured_products"]), 1)
            self.assertEqual(len(home_resp.data["discounted_products"]), 1)
            self.assertEqual(len(home_resp.data["popular_categories"]), 2)

    def test_admin_product_orders_count_and_customer_details_endpoint(self):
        product = Product.objects.create(
            name="MacBook Air M3",
            category=self.parent_cat,
            brand=self.brand,
            price=Decimal("15000000.00"),
            stock_quantity=10,
        )
        order = Order.objects.create(
            user=self.customer,
            status=OrderStatus.CONFIRMED,
            payment_method=PaymentMethod.CASH,
            total_products_amount=Decimal("30000000.00"),
            delivery_fee=Decimal("0.00"),
            final_amount=Decimal("30000000.00"),
            customer_name="Alisher Valiyev",
            customer_phone="+998901112233",
            delivery_address="Toshkent, Chilonzor 5",
            delivery_landmark="Oqtepa yonida",
            notes="Kechqurun olib keling",
        )
        OrderItem.objects.create(
            order=order,
            product=product,
            product_name_snapshot=product.name,
            product_sku_snapshot=product.sku,
            unit_price_snapshot=product.price,
            quantity=2,
            total_price_snapshot=Decimal("30000000.00"),
        )

        # Customer cannot view admin product orders
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(
            self.client.get(
                reverse("admin-products-orders", args=[product.id])
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin sees annotated orders_count and full customer order details
        self.client.force_authenticate(user=self.admin)
        list_resp = self.client.get(reverse("admin-products-list"))
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        item = list_resp.data["results"][0]
        self.assertEqual(item["orders_count"], 1)
        self.assertEqual(item["ordered_quantity"], 2)

        orders_resp = self.client.get(
            reverse("admin-products-orders", args=[product.id])
        )
        self.assertEqual(orders_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(orders_resp.data["orders_count"], 1)
        self.assertEqual(orders_resp.data["total_quantity"], 2)
        ord_entry = orders_resp.data["orders"][0]
        self.assertEqual(ord_entry["customer_name"], "Alisher Valiyev")
        self.assertEqual(ord_entry["customer_phone"], "+998901112233")
        self.assertEqual(ord_entry["delivery_address"], "Toshkent, Chilonzor 5")
        self.assertEqual(ord_entry["delivery_landmark"], "Oqtepa yonida")
        self.assertEqual(ord_entry["quantity"], 2)
