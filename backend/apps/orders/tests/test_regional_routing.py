"""Tests for required customer region, unique operator per region, and automatic order routing."""
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authentication.models import CustomUser, UserRole
from apps.notifications.models import Notification, NotificationEventType
from apps.orders.services import create_order_from_items
from apps.products.models import Category, Product
from apps.settings_app.models import StoreSetting


class RegionalOperatorRoutingTests(TestCase):
    def setUp(self):
        StoreSetting.objects.update_or_create(
            id=1,
            defaults={
                "is_store_open": True,
                "cash_payment_enabled": True,
                "card_payment_enabled": True,
                "telegram_notifications_enabled": True,
                "telegram_admin_chat_id": "999000111",
                "delivery_base_fee": Decimal("0.00"),
                "free_delivery_threshold": Decimal("0.00"),
            },
        )
        self.admin = CustomUser.objects.create_superuser(
            phone_number="+998901000001",
            password="AdminPassword123!",
            full_name="Main Admin",
            telegram_id=1000001,
        )
        self.customer = CustomUser.objects.create_user(
            phone_number="+998901000002",
            password="CustomerPassword123!",
            full_name="Customer User",
            role=UserRole.CUSTOMER,
        )
        self.category = Category.objects.create(name="Smartfonlar", slug="smartfonlar")
        self.product = Product.objects.create(
            name="Test Phone",
            slug="test-phone",
            sku="PH-001",
            category=self.category,
            price=Decimal("1000000.00"),
            stock_quantity=50,
            is_active=True,
        )

        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)

        self.customer_client = APIClient()
        self.customer_client.force_authenticate(user=self.customer)

    def test_unique_operator_per_region_and_recreate_after_delete(self):
        # 1. Create Namangan operator -> 201
        res1 = self.admin_client.post(
            "/api/v1/auth/admin/operators/",
            {
                "full_name": "Namangan Op 1",
                "phone_number": "+998902000001",
                "username": "namop1",
                "password": "StrongPassword123!",
                "assigned_region": "Namangan viloyati",
                "telegram_id": 2000001,
            },
            format="json",
        )
        self.assertEqual(res1.status_code, 201)
        self.assertEqual(res1.data["assigned_region"], "Namangan viloyati")
        op1_id = res1.data["id"]

        # 2. Second operator for Namangan -> 400
        res_dup = self.admin_client.post(
            "/api/v1/auth/admin/operators/",
            {
                "full_name": "Namangan Op 2",
                "phone_number": "+998902000002",
                "username": "namop2",
                "password": "StrongPassword123!",
                "assigned_region": "Namangan viloyati",
                "telegram_id": 2000002,
            },
            format="json",
        )
        self.assertEqual(res_dup.status_code, 400)

        # 3. Delete Namangan Op 1 -> frees the region
        del_res = self.admin_client.delete(f"/api/v1/auth/admin/operators/{op1_id}/")
        self.assertEqual(del_res.status_code, 204)

        # 4. Now creating a new Namangan operator succeeds
        res2 = self.admin_client.post(
            "/api/v1/auth/admin/operators/",
            {
                "full_name": "Namangan Op 2",
                "phone_number": "+998902000002",
                "username": "namop2",
                "password": "StrongPassword123!",
                "assigned_region": "Namangan viloyati",
                "telegram_id": 2000002,
            },
            format="json",
        )
        self.assertEqual(res2.status_code, 201)

    def test_checkout_requires_region_and_routes_orders_strictly(self):
        nam_op = CustomUser.objects.create_user(
            phone_number="+998903000001",
            password="StrongPassword123!",
            full_name="Namangan Operator",
            role=UserRole.OPERATOR,
            assigned_region="Namangan viloyati",
            telegram_id=3000001,
        )
        sam_op = CustomUser.objects.create_user(
            phone_number="+998903000002",
            password="StrongPassword123!",
            full_name="Samarqand Operator",
            role=UserRole.OPERATOR,
            assigned_region="Samarqand viloyati",
            telegram_id=3000002,
        )

        # 1. Checkout missing delivery_region must fail
        bad_checkout = self.customer_client.post(
            "/api/v1/orders/checkout/",
            {
                "customer_name": "Ali",
                "customer_phone": "+998904000001",
                "customer_phone_secondary": "+998904000002",
                "delivery_address": "Chust ko‘chasi 12",
                "items": [{"product_id": str(self.product.id), "quantity": 1}],
            },
            format="json",
        )
        self.assertEqual(bad_checkout.status_code, 400)

        # 2. Valid Namangan checkout succeeds
        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")):
            with self.captureOnCommitCallbacks(execute=True):
                good_nam = self.customer_client.post(
                    "/api/v1/orders/checkout/",
                    {
                        "customer_name": "Ali Namangan",
                        "customer_phone": "+998904000001",
                        "customer_phone_secondary": "+998904000002",
                        "delivery_region": "Namangan viloyati",
                        "delivery_address": "Chust ko‘chasi 12",
                        "items": [{"product_id": str(self.product.id), "quantity": 1}],
                    },
                    format="json",
                )
        self.assertEqual(good_nam.status_code, 201)
        nam_order_id = good_nam.data["id"]
        nam_order_num = good_nam.data["order_number"]

        # Create Samarqand order directly
        sam_order = create_order_from_items(
            user=self.customer,
            items_payload=[{"product_id": self.product.id, "quantity": 1}],
            customer_name="Vali Samarqand",
            customer_phone="+998905000001",
            delivery_region="Samarqand viloyati",
            delivery_address="Registon ko‘chasi 5",
        )

        # 3. Namangan operator ONLY sees Namangan order
        nam_client = APIClient()
        nam_client.force_authenticate(user=nam_op)
        nam_list = nam_client.get("/api/v1/orders/admin/orders/")
        self.assertEqual(nam_list.status_code, 200)
        self.assertEqual(len(nam_list.data["results"]), 1)
        self.assertEqual(nam_list.data["results"][0]["id"], nam_order_id)

        # Namangan operator CANNOT access Samarqand order detail
        self.assertEqual(
            nam_client.get(f"/api/v1/orders/admin/orders/{sam_order.id}/").status_code,
            404,
        )

        # Stats scoped to region
        nam_stats = nam_client.get("/api/v1/orders/admin/stats/")
        self.assertEqual(nam_stats.data["total_orders"], 1)

        # Batch receipts scoped to region
        nam_batch = nam_client.get("/api/v1/orders/admin/batch-receipts/")
        self.assertEqual(nam_batch.data["summary"]["filtered_orders_count"], 1)

        # 4. Admin sees ALL orders (both Namangan & Samarqand)
        admin_list = self.admin_client.get("/api/v1/orders/admin/orders/")
        self.assertEqual(len(admin_list.data["results"]), 2)

        # 5. Notification routing: Namangan order notified admin + nam_op, NOT sam_op
        notif_chats = set(
            Notification.objects.filter(
                event_type=NotificationEventType.NEW_ORDER,
                order_number=nam_order_num,
            ).values_list("chat_id", flat=True)
        )
        self.assertIn(str(self.admin.telegram_id), notif_chats)
        self.assertIn(str(nam_op.telegram_id), notif_chats)
        self.assertNotIn(str(sam_op.telegram_id), notif_chats)

    def test_courier_region_strict_assignment_and_filtering(self):
        # 1. Admin creates Toshkent courier and Samarqand courier via API
        c_tosh = self.admin_client.post(
            "/api/v1/auth/admin/couriers/",
            {
                "full_name": "Toshkent Kuryer",
                "phone_number": "+998906000001",
                "username": "kuryer_tosh",
                "password": "StrongPassword123!",
                "assigned_region": "Toshkent shahri",
                "vehicle_type": "CAR",
            },
            format="json",
        )
        self.assertEqual(c_tosh.status_code, 201)
        self.assertEqual(c_tosh.data["assigned_region"], "Toshkent shahri")

        c_sam = self.admin_client.post(
            "/api/v1/auth/admin/couriers/",
            {
                "full_name": "Samarqand Kuryer",
                "phone_number": "+998906000002",
                "username": "kuryer_sam",
                "password": "StrongPassword123!",
                "assigned_region": "Samarqand viloyati",
                "vehicle_type": "CAR",
            },
            format="json",
        )
        self.assertEqual(c_sam.status_code, 201)

        # Missing assigned_region must be rejected
        c_no_reg = self.admin_client.post(
            "/api/v1/auth/admin/couriers/",
            {
                "full_name": "No Region Courier",
                "phone_number": "+998906000003",
                "username": "kuryer_noreg",
                "password": "StrongPassword123!",
                "vehicle_type": "CAR",
            },
            format="json",
        )
        self.assertEqual(c_no_reg.status_code, 400)

        # 2. Create Toshkent order
        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")) as mock_tg:
            with self.captureOnCommitCallbacks(execute=True):
                tosh_order = create_order_from_items(
                    user=self.customer,
                    items_payload=[{"product_id": self.product.id, "quantity": 1}],
                    customer_name="Ali Toshkent",
                    customer_phone="+998906100001",
                    delivery_region="Toshkent shahri",
                    delivery_address="Chilonzor 7",
                )

        # Telegram inline buttons must include Toshkent Kuryer and NOT Samarqand Kuryer
        inline_texts = []
        for call in mock_tg.call_args_list:
            markup = call.kwargs.get("reply_markup")
            if markup:
                for row in markup.get("inline_keyboard", []):
                    for btn in row:
                        inline_texts.append(btn["text"])
        self.assertTrue(any("Toshkent Kuryer" in t for t in inline_texts))
        self.assertFalse(any("Samarqand Kuryer" in t for t in inline_texts))

        # 3. Assigning Toshkent order to Samarqand courier MUST fail with 400
        bad_assign = self.admin_client.post(
            f"/api/v1/orders/admin/orders/{tosh_order.id}/assign-courier/",
            {"courier_id": c_sam.data["id"]},
            format="json",
        )
        self.assertEqual(bad_assign.status_code, 400)

        # 4. Assigning Toshkent order to Toshkent courier MUST succeed
        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")):
            good_assign = self.admin_client.post(
                f"/api/v1/orders/admin/orders/{tosh_order.id}/assign-courier/",
                {"courier_id": c_tosh.data["id"]},
                format="json",
            )
        self.assertEqual(good_assign.status_code, 200)
        self.assertEqual(str(good_assign.data["courier"]), str(c_tosh.data["id"]))

        # 5. Operator of Toshkent shahri sees ONLY Toshkent couriers
        tosh_op = CustomUser.objects.create_user(
            phone_number="+998906200001",
            password="StrongPassword123!",
            full_name="Toshkent Op",
            role=UserRole.OPERATOR,
            assigned_region="Toshkent shahri",
        )
        op_client = APIClient()
        op_client.force_authenticate(user=tosh_op)
        op_couriers = op_client.get("/api/v1/auth/admin/couriers/")
        self.assertEqual(op_couriers.status_code, 200)
        self.assertEqual(len(op_couriers.data["results"]), 1)
        self.assertEqual(op_couriers.data["results"][0]["id"], c_tosh.data["id"])

