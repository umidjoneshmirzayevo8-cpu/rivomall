"""Automated non-destructive security audit tests for RivoMall."""
from decimal import Decimal
import io

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from PIL import Image
from rest_framework.test import APIClient

from apps.authentication.models import CustomUser, UserRole
from apps.common.validators import validate_uploaded_image
from apps.orders.services import create_order_from_items
from apps.products.models import Category, Product
from apps.settings_app.models import StoreSetting


def _make_valid_png_bytes() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (8, 8), color=(255, 120, 0))
    img.save(buf, format="PNG")
    return buf.getvalue()


class SecurityAuditTests(TestCase):
    """Verify headers, RBAC, IDOR protections, upload validation, and safe error handling."""

    def setUp(self):
        StoreSetting.objects.update_or_create(
            id=1,
            defaults={
                "is_store_open": True,
                "cash_payment_enabled": True,
                "card_payment_enabled": True,
                "delivery_base_fee": Decimal("25000.00"),
                "free_delivery_threshold": Decimal("0.00"),
            },
        )
        self.admin = CustomUser.objects.create_superuser(
            phone_number="+998909000001",
            password="StrongAdminPassword123!",
            full_name="Security Admin",
        )
        self.customer_a = CustomUser.objects.create_user(
            phone_number="+998909000002",
            password="StrongCustomerPassword123!",
            full_name="Customer A",
            role=UserRole.CUSTOMER,
        )
        self.customer_b = CustomUser.objects.create_user(
            phone_number="+998909000003",
            password="StrongCustomerPassword123!",
            full_name="Customer B",
            role=UserRole.CUSTOMER,
        )
        self.operator_tash = CustomUser.objects.create_user(
            phone_number="+998909000004",
            password="StrongOperatorPassword123!",
            full_name="Tashkent Operator",
            role=UserRole.OPERATOR,
            assigned_region="Toshkent shahri",
        )
        self.courier_tash = CustomUser.objects.create_user(
            phone_number="+998909000005",
            password="StrongCourierPassword123!",
            full_name="Tashkent Courier",
            role=UserRole.COURIER,
            assigned_region="Toshkent shahri",
        )
        self.courier_sam = CustomUser.objects.create_user(
            phone_number="+998909000006",
            password="StrongCourierPassword123!",
            full_name="Samarkand Courier",
            role=UserRole.COURIER,
            assigned_region="Samarqand viloyati",
        )
        self.cat = Category.objects.create(name="Test Cat", slug="test-cat")
        self.product = Product.objects.create(
            name="Secure Item",
            slug="secure-item",
            sku="SEC-001",
            category=self.cat,
            price=Decimal("100000.00"),
            stock_quantity=50,
            is_active=True,
        )
        self.order_tash = create_order_from_items(
            user=self.customer_a,
            items_payload=[{"product_id": self.product.id, "quantity": 1}],
            customer_name="Customer A",
            customer_phone="+998909000002",
            delivery_region="Toshkent shahri",
            delivery_address="Chilonzor 1",
        )
        self.order_sam = create_order_from_items(
            user=self.customer_b,
            items_payload=[{"product_id": self.product.id, "quantity": 1}],
            customer_name="Customer B",
            customer_phone="+998909000003",
            delivery_region="Samarqand viloyati",
            delivery_address="Registon 2",
        )

    def test_security_headers_present_and_safe(self):
        resp = self.client.get("/api/v1/health/")
        self.assertEqual(resp.status_code, 200)
        csp = resp.headers.get("Content-Security-Policy", "")
        self.assertIn("default-src 'self'", csp)
        self.assertIn("frame-ancestors 'none'", csp)
        self.assertIn("object-src 'none'", csp)
        self.assertNotIn("unsafe-eval", csp)
        self.assertIn("camera=(self)", resp.headers.get("Permissions-Policy", ""))
        self.assertIn("geolocation=(self)", resp.headers.get("Permissions-Policy", ""))
        self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(
            resp.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin"
        )
        self.assertEqual(
            resp.headers.get("Cross-Origin-Resource-Policy"), "same-origin"
        )

    def test_auth_endpoints_disable_caching(self):
        client = APIClient()
        resp = client.post(
            "/api/v1/auth/login/",
            {"phone_number": "+998909000002", "password": "wrong-password"},
            format="json",
        )
        self.assertIn("no-store", resp.headers.get("Cache-Control", ""))

    def test_unauthenticated_and_invalid_jwt_rejected(self):
        client = APIClient()
        for url in (
            "/api/v1/orders/my/",
            "/api/v1/orders/admin/orders/",
            "/api/v1/orders/admin/statistics/",
            "/api/v1/auth/admin/couriers/",
            "/api/v1/auth/admin/operators/",
            "/api/v1/courier/orders/",
            "/api/v1/courier/finance/",
            "/api/v1/orders/targetolog/dashboard/",
        ):
            self.assertEqual(client.get(url).status_code, 401, url)

        client.credentials(HTTP_AUTHORIZATION="Bearer invalid.jwt.token")
        self.assertEqual(client.get("/api/v1/orders/my/").status_code, 401)

    def test_customer_idor_isolation(self):
        client = APIClient()
        client.force_authenticate(user=self.customer_a)
        # Customer A cannot view or cancel Customer B's order
        self.assertEqual(
            client.get(f"/api/v1/orders/my/{self.order_sam.id}/").status_code, 404
        )
        self.assertEqual(
            client.post(f"/api/v1/orders/my/{self.order_sam.id}/cancel/").status_code,
            404,
        )
        # Customer A cannot access admin or courier endpoints
        self.assertEqual(client.get("/api/v1/orders/admin/orders/").status_code, 403)
        self.assertEqual(client.get("/api/v1/auth/admin/operators/").status_code, 403)
        self.assertEqual(client.get("/api/v1/courier/orders/").status_code, 403)

    def test_operator_cross_region_idor_blocked(self):
        client = APIClient()
        client.force_authenticate(user=self.operator_tash)

        # Product orders list must only show Tashkent orders
        prod_orders = client.get(
            f"/api/v1/catalog/admin/products/{self.product.id}/orders/"
        )
        self.assertEqual(prod_orders.status_code, 200)
        order_ids = {o["order_id"] for o in prod_orders.data["orders"]}
        self.assertIn(str(self.order_tash.id), order_ids)
        self.assertNotIn(str(self.order_sam.id), order_ids)

        # Courier finance summary must only include Tashkent couriers
        fin_sum = client.get("/api/v1/courier/admin/finance/")
        self.assertEqual(fin_sum.status_code, 200)
        courier_ids = {str(r["courier_id"]) for r in fin_sum.data["results"]}
        self.assertIn(str(self.courier_tash.id), courier_ids)
        self.assertNotIn(str(self.courier_sam.id), courier_ids)

        # Direct access to another region's courier finance must return 403
        self.assertEqual(
            client.get(f"/api/v1/courier/admin/finance/{self.courier_sam.id}/").status_code,
            403,
        )
        self.assertEqual(
            client.post(
                "/api/v1/courier/admin/payments/",
                {
                    "courier_id": str(self.courier_sam.id),
                    "amount": "50000.00",
                    "payment_method": "CASH",
                },
                format="json",
            ).status_code,
            403,
        )

    def test_public_qr_verify_hides_pii(self):
        anon = APIClient()
        resp = anon.get(f"/api/v1/orders/verify-qr/{self.order_tash.qr_code_token}/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["access_level"], "public")
        order_data = resp.data["order"]
        self.assertNotIn("customer_phone", order_data)
        self.assertNotIn("customer_name", order_data)
        self.assertNotIn("delivery_address", order_data)

    def test_uploaded_image_validation(self):
        valid_png = SimpleUploadedFile(
            "product.png", _make_valid_png_bytes(), content_type="image/png"
        )
        validate_uploaded_image(valid_png)  # Should not raise

        for bad_name, bad_content, bad_ctype in (
            ("shell.php", b"<?php echo 1; ?>", "application/x-php"),
            ("xss.svg", b"<svg onload=alert(1)></svg>", "image/svg+xml"),
            ("fake.jpg", b"not-an-image", "image/jpeg"),
            ("evil.html", b"<script>alert(1)</script>", "text/html"),
        ):
            bad_file = SimpleUploadedFile(bad_name, bad_content, content_type=bad_ctype)
            with self.assertRaises(ValidationError):
                validate_uploaded_image(bad_file)

        # Oversized image (>5MB) rejected
        big_file = SimpleUploadedFile(
            "big.png", b"x" * (5 * 1024 * 1024 + 1), content_type="image/png"
        )
        with self.assertRaises(ValidationError):
            validate_uploaded_image(big_file)

    def test_sqli_search_and_path_traversal_safe(self):
        anon = APIClient()
        sqli_resp = anon.get("/api/v1/catalog/products/?search=' OR '1'='1")
        self.assertEqual(sqli_resp.status_code, 200)
        self.assertEqual(sqli_resp.data["count"], 0)

        trav_resp = self.client.get("/../../backend/.env")
        self.assertIn(trav_resp.status_code, (400, 404))
