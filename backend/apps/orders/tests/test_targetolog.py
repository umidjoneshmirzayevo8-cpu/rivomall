"""Tests for Targetolog role, isolated analytics, ad spend, commission, and admin oversight."""
from decimal import Decimal
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authentication.models import CustomUser, TelegramContact, UserRole
from apps.orders.models import OrderStatus
from apps.orders.services import create_order_from_items
from apps.products.models import Category, Product
from apps.settings_app.models import StoreSetting


class TargetologPanelTests(TestCase):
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
            phone_number="+998908000001",
            password="AdminPassword123!",
            full_name="Main Admin",
        )
        self.customer = CustomUser.objects.create_user(
            phone_number="+998908000002",
            password="CustomerPassword123!",
            full_name="Customer",
            role=UserRole.CUSTOMER,
        )
        self.cat = Category.objects.create(name="Texnika", slug="texnika")
        self.led = Product.objects.create(
            name="LED Lamp",
            slug="led-lamp",
            sku="LED-99",
            category=self.cat,
            price=Decimal("200000.00"),
            stock_quantity=100,
            is_active=True,
        )
        self.watch = Product.objects.create(
            name="Watch Pro",
            slug="watch-pro",
            sku="WTC-99",
            category=self.cat,
            price=Decimal("500000.00"),
            stock_quantity=100,
            is_active=True,
        )

        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)

    def test_targetolog_lifecycle_isolation_spend_and_commission(self):
        # 1. Admin creates Targetolog A without assigned_campaigns (10% commission)
        res_a = self.admin_client.post(
            "/api/v1/auth/admin/targetologs/",
            {
                "full_name": "Target A",
                "phone_number": "+998908100001",
                "username": "target_a",
                "password": "StrongPassword123!",
                "commission_percent": "10.00",
            },
            format="json",
        )
        self.assertEqual(res_a.status_code, 201)

        # 2. Admin creates Targetolog B without assigned_campaigns (5% commission)
        res_b = self.admin_client.post(
            "/api/v1/auth/admin/targetologs/",
            {
                "full_name": "Target B",
                "phone_number": "+998908100002",
                "username": "target_b",
                "password": "StrongPassword123!",
                "commission_percent": "5.00",
            },
            format="json",
        )
        self.assertEqual(res_b.status_code, 201)

        # 4. Storefront login rejects TARGETOLOG, /target-gate/login/ accepts
        anon = APIClient()
        self.assertEqual(
            anon.post(
                "/api/v1/auth/login/",
                {"phone_number": "target_a", "password": "StrongPassword123!"},
                format="json",
            ).status_code,
            403,
        )
        login_a = anon.post(
            "/api/v1/auth/target-gate/login/",
            {"phone_number": "target_a", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_a.status_code, 200)
        client_a = APIClient()
        client_a.credentials(HTTP_AUTHORIZATION=f"Bearer {login_a.data['access']}")

        # 5. Create orders: 2 LED (1 valid = 400k, 1 cancelled = 200k), 1 Watch (500k)
        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")):
            o_led_ok = create_order_from_items(
                user=self.customer,
                items_payload=[{"product_id": self.led.id, "quantity": 2}],
                customer_name="Ali",
                customer_phone="+998908200001",
                delivery_region="Toshkent shahri",
                delivery_address="Chilonzor",
                utm_source="instagram",
                utm_campaign="led",
            )
            o_led_cancel = create_order_from_items(
                user=self.customer,
                items_payload=[{"product_id": self.led.id, "quantity": 1}],
                customer_name="Vali",
                customer_phone="+998908200002",
                delivery_region="Toshkent shahri",
                delivery_address="Sergeli",
                utm_source="instagram",
                utm_campaign="led",
            )
            create_order_from_items(
                user=self.customer,
                items_payload=[{"product_id": self.watch.id, "quantity": 1}],
                customer_name="Sardor",
                customer_phone="+998908200003",
                delivery_region="Samarqand viloyati",
                delivery_address="Registon",
                utm_source="instagram",
                utm_campaign="watch",
            )
            self.admin_client.post(
                f"/api/v1/orders/admin/orders/{o_led_ok.id}/change-status/",
                {"status": OrderStatus.DELIVERED, "mark_paid": True},
                format="json",
            )
            self.admin_client.post(
                f"/api/v1/orders/admin/orders/{o_led_cancel.id}/change-status/",
                {"status": OrderStatus.CANCELLED},
                format="json",
            )

        # 6. Targetolog A can record spend for ANY campaign
        today_str = timezone.localdate().isoformat()
        sp_ok = client_a.post(
            "/api/v1/orders/targetolog/spends/",
            {"utm_campaign": "led", "spend_date": today_str, "amount": "50000.00", "note": "Meta Ads"},
            format="json",
        )
        self.assertEqual(sp_ok.status_code, 201)

        # 7. Targetolog A dashboard sees ALL campaigns (led + watch):
        # 3 total orders, 2 valid (400k + 500k = 900k), 1 delivered, 1 cancelled, 10% commission = 90k
        dash = client_a.get("/api/v1/orders/targetolog/dashboard/?preset=today")
        self.assertEqual(dash.status_code, 200)
        s = dash.data["summary"]
        self.assertEqual(s["total_orders"], 3)
        self.assertEqual(s["sold_orders"], 2)
        self.assertEqual(s["delivered_orders"], 1)
        self.assertEqual(s["cancelled_orders"], 1)
        self.assertEqual(s["sold_items"], 3)
        self.assertEqual(Decimal(s["sold_revenue"]), Decimal("900000.00"))
        self.assertEqual(Decimal(s["ad_spend"]), Decimal("50000.00"))
        self.assertEqual(Decimal(s["commission_earned"]), Decimal("90000.00"))
        self.assertEqual(len(dash.data["products"]), 2)
        self.assertEqual(len(dash.data["daily"]), 1)
        self.assertEqual(len(dash.data["monthly"]), 1)

        # 8. Admin overview sees BOTH targetologs
        ov = self.admin_client.get("/api/v1/orders/admin/targetologs-overview/?preset=today")
        self.assertEqual(ov.status_code, 200)
        self.assertEqual(len(ov.data["results"]), 2)

    def test_targetolog_telegram_otp_onboarding_flow(self):
        TelegramContact.objects.create(
            telegram_id=555666777,
            telegram_username="target_otp_user",
            full_name="Target OTP User",
        )
        sent_messages = []

        def fake_send(chat_id, text, reply_markup=None):
            sent_messages.append((chat_id, text))
            return True, ""

        with patch("apps.authentication.courier_onboarding.send_telegram_message", side_effect=fake_send), \
             patch("apps.authentication.serializers.send_telegram_message", side_effect=fake_send):
            # Step 1: Send OTP code to @target_otp_user
            s1 = self.admin_client.post(
                "/api/v1/auth/admin/targetologs/send-code/",
                {"telegram_username": "@target_otp_user"},
                format="json",
            )
            self.assertEqual(s1.status_code, 200)
            challenge_id = s1.data["challenge_id"]
            self.assertEqual(len(sent_messages), 1)

            # Extract 6-digit code from message
            import re
            match = re.search(r"<code>(\d{6})</code>", sent_messages[0][1])
            self.assertIsNotNone(match)
            code = match.group(1)

            # Step 2: Verify OTP code
            s2 = self.admin_client.post(
                "/api/v1/auth/admin/targetologs/verify-code/",
                {"challenge_id": challenge_id, "code": code},
                format="json",
            )
            self.assertEqual(s2.status_code, 200)
            token = s2.data["verification_token"]

            # Step 3: Create Targetolog with verification_token
            with self.captureOnCommitCallbacks(execute=True):
                s3 = self.admin_client.post(
                    "/api/v1/auth/admin/targetologs/",
                    {
                        "verification_token": token,
                        "full_name": "Target OTP User",
                        "phone_number": "+998908999999",
                        "username": "target_otp",
                        "password": "StrongPassword123!",
                        "assigned_campaigns": "cosmos",
                        "commission_percent": "7.50",
                    },
                    format="json",
                )
            self.assertEqual(s3.status_code, 201)
            self.assertEqual(s3.data["role"], UserRole.TARGETOLOG)
            self.assertEqual(s3.data["telegram_id"], 555666777)
            self.assertEqual(s3.data["telegram_username"], "target_otp_user")
            self.assertEqual(len(sent_messages), 2)

    def test_targetolog_2fa_login_gate_and_multi_role_same_telegram(self):
        import re

        shared_tg_id = 888999000
        TelegramContact.objects.create(
            telegram_id=shared_tg_id,
            telegram_username="multi_role_user",
            full_name="Multi Role Person",
        )
        sent_messages = []

        def fake_send(chat_id, text, reply_markup=None):
            sent_messages.append((chat_id, text))
            return True, ""

        def onboard_role(send_url, verify_url, create_url, extra_payload):
            sent_messages.clear()
            s1 = self.admin_client.post(
                send_url, {"telegram_username": "@multi_role_user"}, format="json"
            )
            self.assertEqual(s1.status_code, 200, s1.data)
            code = re.search(r"<code>(\d{6})</code>", sent_messages[0][1]).group(1)
            s2 = self.admin_client.post(
                verify_url,
                {"challenge_id": s1.data["challenge_id"], "code": code},
                format="json",
            )
            self.assertEqual(s2.status_code, 200, s2.data)
            with self.captureOnCommitCallbacks(execute=True):
                s3 = self.admin_client.post(
                    create_url,
                    {"verification_token": s2.data["verification_token"], **extra_payload},
                    format="json",
                )
            self.assertEqual(s3.status_code, 201, s3.data)
            return s3.data

        with patch("apps.authentication.courier_onboarding.send_telegram_message", side_effect=fake_send), \
             patch("apps.authentication.serializers.send_telegram_message", side_effect=fake_send), \
             patch("apps.authentication.staff_gate.send_telegram_message", side_effect=fake_send):
            # 1. Create Courier, Operator, AND Targetolog for the SAME Telegram account
            courier = onboard_role(
                "/api/v1/auth/admin/couriers/send-code/",
                "/api/v1/auth/admin/couriers/verify-code/",
                "/api/v1/auth/admin/couriers/",
                {
                    "full_name": "Multi Courier",
                    "phone_number": "+998901110001",
                    "username": "multi_courier",
                    "password": "StrongPassword123!",
                    "assigned_region": "Toshkent shahri",
                },
            )
            operator = onboard_role(
                "/api/v1/auth/admin/operators/send-code/",
                "/api/v1/auth/admin/operators/verify-code/",
                "/api/v1/auth/admin/operators/",
                {
                    "full_name": "Multi Operator",
                    "phone_number": "+998901110002",
                    "username": "multi_operator",
                    "password": "StrongPassword123!",
                    "assigned_region": "Samarqand viloyati",
                },
            )
            targetolog = onboard_role(
                "/api/v1/auth/admin/targetologs/send-code/",
                "/api/v1/auth/admin/targetologs/verify-code/",
                "/api/v1/auth/admin/targetologs/",
                {
                    "full_name": "Multi Targetolog",
                    "phone_number": "+998901110003",
                    "username": "multi_target",
                    "password": "StrongPassword123!",
                    "commission_percent": "5.00",
                },
            )
            self.assertEqual(courier["telegram_id"], shared_tg_id)
            self.assertEqual(operator["telegram_id"], shared_tg_id)
            self.assertEqual(targetolog["telegram_id"], shared_tg_id)

            # Duplicate same role for same Telegram must still be rejected
            dup = self.admin_client.post(
                "/api/v1/auth/admin/targetologs/send-code/",
                {"telegram_username": "@multi_role_user"},
                format="json",
            )
            self.assertEqual(dup.status_code, 400)

            # 2. Targetolog 2-step Telegram OTP login gate
            anon = APIClient()
            sent_messages.clear()
            req = anon.post(
                "/api/v1/auth/target-gate/request-code/",
                {"login": "multi_target", "password": "StrongPassword123!"},
                format="json",
            )
            self.assertEqual(req.status_code, 200, req.data)
            self.assertEqual(len(sent_messages), 1)
            self.assertEqual(sent_messages[0][0], shared_tg_id)
            otp = re.search(r"<code>(\d{6})</code>", sent_messages[0][1]).group(1)

            ver = anon.post(
                "/api/v1/auth/target-gate/verify-code/",
                {"challenge_id": req.data["challenge_id"], "code": otp},
                format="json",
            )
            self.assertEqual(ver.status_code, 200, ver.data)
            self.assertEqual(ver.data["user"]["role"], UserRole.TARGETOLOG)
            self.assertIn("access", ver.data)
            self.assertIn("refresh", ver.data)

            # 3. Wrong role rejected by target-gate
            bad_role = anon.post(
                "/api/v1/auth/target-gate/request-code/",
                {"login": "multi_courier", "password": "StrongPassword123!"},
                format="json",
            )
            self.assertEqual(bad_role.status_code, 403)

    def test_targetolog_commission_excludes_delivery_fee(self):
        StoreSetting.objects.update_or_create(
            id=1,
            defaults={
                "is_store_open": True,
                "cash_payment_enabled": True,
                "card_payment_enabled": True,
                "delivery_base_fee": Decimal("35000.00"),
                "free_delivery_threshold": Decimal("0.00"),
                "region_delivery_fees": {"Toshkent shahri": "35000"},
            },
        )
        target_res = self.admin_client.post(
            "/api/v1/auth/admin/targetologs/",
            {
                "full_name": "Commission Target",
                "phone_number": "+998908770001",
                "username": "comm_target",
                "password": "StrongPassword123!",
                "commission_percent": "10.00",
            },
            format="json",
        )
        self.assertEqual(target_res.status_code, 201)
        target_user = CustomUser.objects.get(id=target_res.data["id"])
        target_client = APIClient()
        target_client.force_authenticate(user=target_user)

        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")):
            # Product: 200,000; Delivery fee: 35,000; Total final_amount: 235,000
            order = create_order_from_items(
                user=self.customer,
                items_payload=[{"product_id": self.led.id, "quantity": 1}],
                customer_name="Ali",
                customer_phone="+998908770002",
                delivery_region="Toshkent shahri",
                delivery_address="Chilonzor 1",
                utm_source="instagram",
                utm_campaign="rivomall",
            )
        self.assertEqual(order.total_products_amount, Decimal("200000.00"))
        self.assertEqual(order.delivery_fee, Decimal("35000.00"))
        self.assertEqual(order.final_amount, Decimal("235000.00"))

        dash = target_client.get("/api/v1/orders/targetolog/dashboard/?preset=today")
        self.assertEqual(dash.status_code, 200)
        # 10% of 200,000 (product only) = 20,000.00 (NOT 23,500.00!)
        self.assertEqual(Decimal(dash.data["summary"]["commission_earned"]), Decimal("20000.00"))
        self.assertEqual(Decimal(dash.data["orders"][0]["commission_amount"]), Decimal("20000.00"))

