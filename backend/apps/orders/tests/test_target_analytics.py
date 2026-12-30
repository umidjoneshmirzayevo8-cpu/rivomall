"""Tests for UTM Advertising Tracking & Instagram Target Analytics with strict cancellation exclusion."""
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authentication.models import CustomUser, UserRole
from apps.orders.models import AdVisit, OrderStatus
from apps.products.models import Category, Product
from apps.settings_app.models import StoreSetting


class TargetAnalyticsTests(TestCase):
    def setUp(self):
        StoreSetting.objects.update_or_create(
            id=1,
            defaults={
                "is_store_open": True,
                "cash_payment_enabled": True,
                "card_payment_enabled": True,
                "delivery_base_fee": Decimal("0.00"),
                "free_delivery_threshold": Decimal("0.00"),
            },
        )
        self.admin = CustomUser.objects.create_superuser(
            phone_number="+998907000001",
            password="AdminPassword123!",
            full_name="Analytics Admin",
        )
        self.customer = CustomUser.objects.create_user(
            phone_number="+998907000002",
            password="CustomerPassword123!",
            full_name="Analytics Customer",
            role=UserRole.CUSTOMER,
        )
        self.category = Category.objects.create(name="Gadjetlar", slug="gadjetlar")
        self.led = Product.objects.create(
            name="LED Chiroq",
            slug="led-chiroq",
            sku="LED-001",
            category=self.category,
            price=Decimal("200000.00"),
            stock_quantity=100,
            is_active=True,
        )
        self.watch = Product.objects.create(
            name="Smart Watch",
            slug="smart-watch",
            sku="WTC-001",
            category=self.category,
            price=Decimal("500000.00"),
            stock_quantity=100,
            is_active=True,
        )

        self.anon = APIClient()
        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)
        self.customer_client = APIClient()
        self.customer_client.force_authenticate(user=self.customer)

    def test_tracking_dedup_attribution_and_cancelled_exclusion(self):
        track_url = "/api/v1/orders/track-visit/"
        analytics_url = "/api/v1/orders/admin/target-analytics/"

        # 1. Anonymous & customer cannot read admin analytics
        self.assertEqual(self.anon.get(analytics_url).status_code, 401)
        self.assertEqual(self.customer_client.get(analytics_url).status_code, 403)

        # 2. Record visit 1 for LED campaign twice (refresh simulation -> deduped)
        v1 = self.anon.post(
            track_url,
            {
                "visitor_id": "vis-1",
                "session_key": "ses-1",
                "utm_source": "instagram",
                "utm_medium": "paid",
                "utm_campaign": "led",
                "utm_content": "reels-1",
            },
            format="json",
        )
        self.assertEqual(v1.status_code, 200)
        self.assertTrue(v1.data["recorded"])

        v1_dup = self.anon.post(
            track_url,
            {
                "visitor_id": "vis-1",
                "session_key": "ses-1",
                "utm_source": "instagram",
                "utm_medium": "paid",
                "utm_campaign": "led",
                "utm_content": "reels-1",
            },
            format="json",
        )
        self.assertEqual(v1_dup.status_code, 200)
        self.assertFalse(v1_dup.data["recorded"])

        # Same visitor, new session -> 2 total visits, STILL 1 unique visitor
        self.anon.post(
            track_url,
            {
                "visitor_id": "vis-1",
                "session_key": "ses-2",
                "utm_source": "instagram",
                "utm_medium": "paid",
                "utm_campaign": "led",
                "utm_content": "reels-1",
            },
            format="json",
        )

        # Second unique visitor for Watch campaign
        self.anon.post(
            track_url,
            {
                "visitor_id": "vis-2",
                "session_key": "ses-3",
                "utm_source": "instagram",
                "utm_medium": "paid",
                "utm_campaign": "watch",
                "utm_content": "story-1",
            },
            format="json",
        )
        self.assertEqual(AdVisit.objects.count(), 3)

        # 3. Place two LED orders and one Watch order
        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")):
            o_led_1 = self.customer_client.post(
                "/api/v1/orders/checkout/",
                {
                    "customer_name": "Ali",
                    "customer_phone": "+998907111111",
                    "customer_phone_secondary": "+998907111112",
                    "delivery_region": "Toshkent shahri",
                    "delivery_address": "Chilonzor 5",
                    "items": [{"product_id": str(self.led.id), "quantity": 2}],
                    "utm_source": "instagram",
                    "utm_medium": "paid",
                    "utm_campaign": "led",
                    "utm_content": "reels-1",
                    "ad_visitor_id": "vis-1",
                    "ad_first_visit_at": v1.data["first_visit_at"],
                },
                format="json",
            )
            o_led_2 = self.customer_client.post(
                "/api/v1/orders/checkout/",
                {
                    "customer_name": "Vali",
                    "customer_phone": "+998907222222",
                    "customer_phone_secondary": "+998907222223",
                    "delivery_region": "Namangan viloyati",
                    "delivery_address": "Chust 1",
                    "items": [{"product_id": str(self.led.id), "quantity": 3}],
                    "utm_source": "instagram",
                    "utm_medium": "paid",
                    "utm_campaign": "led",
                    "utm_content": "reels-1",
                    "ad_visitor_id": "vis-1",
                    "ad_first_visit_at": v1.data["first_visit_at"],
                },
                format="json",
            )
            o_watch = self.customer_client.post(
                "/api/v1/orders/checkout/",
                {
                    "customer_name": "Sardor",
                    "customer_phone": "+998907333333",
                    "customer_phone_secondary": "+998907333334",
                    "delivery_region": "Samarqand viloyati",
                    "delivery_address": "Registon 9",
                    "items": [{"product_id": str(self.watch.id), "quantity": 1}],
                    "utm_source": "instagram",
                    "utm_medium": "paid",
                    "utm_campaign": "watch",
                    "utm_content": "story-1",
                    "ad_visitor_id": "vis-2",
                },
                format="json",
            )
        self.assertEqual(o_led_1.status_code, 201)
        self.assertEqual(o_led_2.status_code, 201)
        self.assertEqual(o_watch.status_code, 201)

        # Before cancel: 3 orders, 6 items, revenue = 400k + 600k + 500k = 1,500,000
        before = self.admin_client.get(f"{analytics_url}?preset=today&source=instagram")
        self.assertEqual(before.status_code, 200)
        self.assertEqual(before.data["summary"]["total_visits"], 3)
        self.assertEqual(before.data["summary"]["unique_visitors"], 2)
        self.assertEqual(before.data["summary"]["total_orders"], 3)
        self.assertEqual(before.data["summary"]["total_items"], 6)
        self.assertEqual(Decimal(before.data["summary"]["total_revenue"]), Decimal("1500000.00"))
        self.assertEqual(before.data["summary"]["cancelled_orders_excluded"], 0)

        # 4. Cancel o_led_2 (3 items, 600,000 so'm) -> MUST immediately disappear from sales KPIs!
        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")):
            cancel_res = self.admin_client.post(
                f"/api/v1/orders/admin/orders/{o_led_2.data['id']}/change-status/",
                {"status": OrderStatus.CANCELLED, "comment": "Mijoz rad etdi"},
                format="json",
            )
        self.assertEqual(cancel_res.status_code, 200)

        after = self.admin_client.get(
            f"{analytics_url}?preset=today&source=instagram&campaign=led"
        )
        self.assertEqual(after.status_code, 200)
        self.assertEqual(after.data["summary"]["total_orders"], 2)
        self.assertEqual(after.data["summary"]["total_items"], 3)
        self.assertEqual(Decimal(after.data["summary"]["total_revenue"]), Decimal("900000.00"))
        self.assertEqual(after.data["summary"]["cancelled_orders_excluded"], 1)

        # LED campaign drill-down excludes cancelled order completely from orders list & revenue
        led_detail = after.data["selected_campaign_detail"]
        self.assertIsNotNone(led_detail)
        self.assertEqual(led_detail["orders_count"], 1)
        self.assertEqual(led_detail["items_count"], 2)
        self.assertEqual(Decimal(led_detail["revenue"]), Decimal("400000.00"))
        self.assertEqual(led_detail["cancelled_orders_excluded"], 1)
        self.assertEqual(len(led_detail["orders"]), 1)
        self.assertEqual(led_detail["orders"][0]["id"], o_led_1.data["id"])
