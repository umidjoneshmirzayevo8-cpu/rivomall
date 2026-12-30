"""Comprehensive end-to-end backend tests for Cart, Orders, QR, Couriers, Settings, and Notifications."""
from decimal import Decimal
import shutil
import tempfile
from unittest.mock import patch

from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.authentication.models import CustomUser, UserRole
from apps.notifications.models import Notification
from apps.orders.models import Order, OrderStatus, PaymentMethod, PaymentStatus
from apps.orders.region_parser import parse_region_and_city
from apps.products.models import Category, Product
from apps.settings_app.models import StoreSetting


class OrdersCourierAndQRTests(APITestCase):
    def setUp(self):
        self.temp_media = tempfile.mkdtemp()
        self.admin = CustomUser.objects.create_user(
            phone_number="+998901110001",
            password="AdminPassword123!",
            full_name="Admin User",
            role=UserRole.ADMIN,
            telegram_id=100001,
        )
        self.customer = CustomUser.objects.create_user(
            phone_number="+998901110002",
            password="CustomerPassword123!",
            full_name="Mijoz Ali",
            role=UserRole.CUSTOMER,
            telegram_id=200001,
        )
        self.courier_a = CustomUser.objects.create_user(
            phone_number="+998901110003",
            password="CourierPassword123!",
            full_name="Kuryer A",
            role=UserRole.COURIER,
            telegram_id=300001,
        )
        self.courier_b = CustomUser.objects.create_user(
            phone_number="+998901110004",
            password="CourierPassword123!",
            full_name="Kuryer B",
            role=UserRole.COURIER,
        )

        self.category = Category.objects.create(name="Noutbuklar")
        self.product = Product.objects.create(
            name="MacBook Air M3",
            category=self.category,
            price=Decimal("12000000.00"),
            discount_price=Decimal("11000000.00"),
            stock_quantity=5,
        )
        self.cheap_item = Product.objects.create(
            name="USB-C Kabel",
            category=self.category,
            price=Decimal("100000.00"),
            stock_quantity=10,
        )

        StoreSetting.objects.update_or_create(
            pk=1,
            defaults={
                "delivery_base_fee": Decimal("25000.00"),
                "free_delivery_threshold": Decimal("500000.00"),
                "telegram_admin_chat_id": "-100999888",
                "telegram_notifications_enabled": True,
            },
        )

    def tearDown(self):
        shutil.rmtree(self.temp_media, ignore_errors=True)

    @patch("apps.notifications.services.send_telegram_message", return_value=(True, ""))
    def test_full_cart_checkout_qr_courier_and_snapshot_flow(self, mock_tg):
        with override_settings(MEDIA_ROOT=self.temp_media):
            self.client.force_authenticate(user=self.customer)

            # 1. Add product to cart (stock check enforced)
            bad_add = self.client.post(
                reverse("cart-add"),
                {"product_id": str(self.product.id), "quantity": 99},
                format="json",
            )
            self.assertEqual(bad_add.status_code, status.HTTP_400_BAD_REQUEST)

            add_resp = self.client.post(
                reverse("cart-add"),
                {"product_id": str(self.product.id), "quantity": 2},
                format="json",
            )
            self.assertEqual(add_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(add_resp.data["total_items"], 2)
            # Free delivery threshold removed -> default delivery fee (25,000) applies
            self.assertEqual(Decimal(add_resp.data["estimated_delivery_fee"]), Decimal("25000.00"))

            # 2. Checkout with CARD payment selection (no online gateway needed)
            with self.captureOnCommitCallbacks(execute=True):
                checkout_resp = self.client.post(
                    reverse("order-checkout"),
                    {
                        "customer_name": "Ali Valiyev",
                        "customer_phone": "901110002",
                        "customer_phone_secondary": "911110002",
                        "delivery_region": "Toshkent shahri",
                        "delivery_address": "Toshkent, Chilonzor 9-kvartal",
                        "delivery_latitude": "41.299500",
                        "delivery_longitude": "69.240100",
                        "payment_method": PaymentMethod.CARD,
                    },
                    format="json",
                )
            self.assertEqual(checkout_resp.status_code, status.HTTP_201_CREATED)
            order_id = checkout_resp.data["id"]
            qr_token = checkout_resp.data["qr_code_token"]
            self.assertEqual(checkout_resp.data["payment_method"], PaymentMethod.CARD)
            self.assertEqual(checkout_resp.data["payment_status"], PaymentStatus.PENDING)
            self.assertEqual(Decimal(checkout_resp.data["final_amount"]), Decimal("22025000.00"))
            self.assertTrue(checkout_resp.data["qr_code_image"])

            # Product stock decremented atomically
            self.product.refresh_from_db()
            self.assertEqual(self.product.stock_quantity, 3)

            # Change product price AFTER order -> historical snapshot stays 11,000,000!
            self.product.discount_price = Decimal("9500000.00")
            self.product.save()
            order_detail = self.client.get(reverse("customer-orders-detail", args=[order_id]))
            self.assertEqual(
                Decimal(order_detail.data["items"][0]["unit_price_snapshot"]),
                Decimal("11000000.00"),
            )

            # 3. Public QR scan hides PII
            self.client.force_authenticate(user=None)
            public_qr = self.client.get(reverse("order-verify-qr", args=[qr_token]))
            self.assertEqual(public_qr.status_code, status.HTTP_200_OK)
            self.assertEqual(public_qr.data["access_level"], "public")
            self.assertNotIn("customer_phone", public_qr.data["order"])
            self.assertNotIn("delivery_address", public_qr.data["order"])

            # 4. Admin assigns courier A -> sends Telegram alerts
            self.client.force_authenticate(user=self.admin)
            with self.captureOnCommitCallbacks(execute=True):
                assign_resp = self.client.post(
                    reverse("admin-orders-assign-courier", args=[order_id]),
                    {"courier_id": str(self.courier_a.id)},
                    format="json",
                )
            self.assertEqual(assign_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(assign_resp.data["status"], OrderStatus.ASSIGNED)

            # 5. Courier B cannot view or modify Courier A's order
            self.client.force_authenticate(user=self.courier_b)
            self.assertEqual(
                self.client.get(reverse("courier-orders-detail", args=[order_id])).status_code,
                status.HTTP_404_NOT_FOUND,
            )
            bad_qr = self.client.post(
                reverse("courier-verify-qr"),
                {"qr_token": qr_token, "confirm_delivery": True},
                format="json",
            )
            self.assertEqual(bad_qr.status_code, status.HTTP_403_FORBIDDEN)

            # 5b. Courier A clicks "Yo'lga chiqdi" (ON_THE_WAY) -> customer receives Telegram alert
            self.client.force_authenticate(user=self.courier_a)
            with self.captureOnCommitCallbacks(execute=True):
                otw_resp = self.client.post(
                    reverse("courier-orders-update-status", args=[order_id]),
                    {"status": OrderStatus.ON_THE_WAY},
                    format="json",
                )
            self.assertEqual(otw_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(otw_resp.data["status"], OrderStatus.ON_THE_WAY)
            self.assertTrue(
                Notification.objects.filter(
                    recipient=self.customer,
                    message__contains="yo\u02bclga chiqdi",
                ).exists()
            )

            # 6. Courier A confirms delivery by scanning QR URL -> marks DELIVERED & PAID, erases uniqueness QR ID
            with self.captureOnCommitCallbacks(execute=True):
                qr_deliver = self.client.post(
                    reverse("courier-verify-qr"),
                    {
                        "qr_token": f"http://localhost:3000/verify-order/{qr_token}",
                        "confirm_delivery": True,
                        "mark_paid": True,
                    },
                    format="json",
                )
            self.assertEqual(qr_deliver.status_code, status.HTTP_200_OK)
            self.assertEqual(qr_deliver.data["order"]["status"], OrderStatus.DELIVERED)
            self.assertEqual(qr_deliver.data["order"]["payment_status"], PaymentStatus.PAID)
            self.assertIsNone(qr_deliver.data["order"]["qr_code_token"])

            # Delivered order disappears from active orders for courier & customer and old QR fails
            active_courier = self.client.get(reverse("courier-orders-list") + "?active_only=true")
            self.assertEqual(active_courier.data["count"], 0)
            self.client.force_authenticate(user=self.customer)
            active_customer = self.client.get(reverse("customer-orders-list") + "?active_only=true")
            self.assertEqual(active_customer.data["count"], 0)
            self.assertEqual(
                self.client.get(reverse("order-verify-qr", args=[qr_token])).status_code,
                status.HTTP_404_NOT_FOUND,
            )

            # 7. Admin dashboard stats accurately reflect revenue & completed orders
            self.client.force_authenticate(user=self.admin)
            stats_resp = self.client.get(reverse("admin-stats"))
            self.assertEqual(stats_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(Decimal(stats_resp.data["total_revenue"]), Decimal("22025000.00"))
            self.assertEqual(stats_resp.data["completed_orders"], 1)
            self.assertTrue(Notification.objects.exists())
            self.assertTrue(mock_tg.called)

    def test_buy_now_and_customer_cancel_restores_stock(self):
        with override_settings(MEDIA_ROOT=self.temp_media):
            self.client.force_authenticate(user=self.customer)
            # Buy Now with 1 cheap item (100k < 500k -> delivery_fee 25k added)
            resp = self.client.post(
                reverse("order-checkout"),
                {
                    "customer_name": "Mijoz Ali",
                    "customer_phone": "+998901110002",
                    "customer_phone_secondary": "+998911110002",
                    "delivery_region": "Samarqand viloyati",
                    "delivery_address": "Samarqand, Rudakiy 10",
                    "delivery_latitude": "39.654200",
                    "delivery_longitude": "66.959700",
                    "payment_method": PaymentMethod.CASH,
                    "items": [{"product_id": str(self.cheap_item.id), "quantity": 2}],
                },
                format="json",
            )
            self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
            self.assertEqual(Decimal(resp.data["delivery_fee"]), Decimal("25000.00"))
            self.assertEqual(Decimal(resp.data["final_amount"]), Decimal("225000.00"))
            self.cheap_item.refresh_from_db()
            self.assertEqual(self.cheap_item.stock_quantity, 8)

            # Cancel while NEW restores stock
            cancel_resp = self.client.post(
                reverse("customer-orders-cancel", args=[resp.data["id"]])
            )
            self.assertEqual(cancel_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(cancel_resp.data["status"], OrderStatus.CANCELLED)
            self.cheap_item.refresh_from_db()
            self.assertEqual(self.cheap_item.stock_quantity, 10)
            self.assertEqual(self.cheap_item.sales_count, 0)

    @patch("apps.notifications.services.send_telegram_message", return_value=(True, ""))
    def test_courier_return_order_and_monthly_statistics(self, mock_tg):
        with override_settings(MEDIA_ROOT=self.temp_media):
            self.client.force_authenticate(user=self.customer)
            # Order 1: delivered
            o1 = self.client.post(
                reverse("order-checkout"),
                {
                    "customer_name": "Mijoz 1",
                    "customer_phone": "+998901110002",
                    "customer_phone_secondary": "+998911110002",
                    "delivery_region": "Toshkent shahri",
                    "delivery_address": "Toshkent",
                    "payment_method": PaymentMethod.CASH,
                    "items": [{"product_id": str(self.cheap_item.id), "quantity": 2}],
                },
                format="json",
            )
            self.assertEqual(o1.status_code, status.HTTP_201_CREATED)
            # Order 2: returned by courier
            o2 = self.client.post(
                reverse("order-checkout"),
                {
                    "customer_name": "Mijoz 2",
                    "customer_phone": "+998901110002",
                    "customer_phone_secondary": "+998911110002",
                    "delivery_region": "Toshkent shahri",
                    "delivery_address": "Toshkent",
                    "payment_method": PaymentMethod.CASH,
                    "items": [{"product_id": str(self.cheap_item.id), "quantity": 3}],
                },
                format="json",
            )
            self.assertEqual(o2.status_code, status.HTTP_201_CREATED)

            self.client.force_authenticate(user=self.admin)
            for oid in (o1.data["id"], o2.data["id"]):
                self.client.post(
                    reverse("admin-orders-assign-courier", args=[oid]),
                    {"courier_id": str(self.courier_a.id)},
                    format="json",
                )

            self.client.force_authenticate(user=self.courier_a)
            # Order 1 -> ON_THE_WAY -> DELIVERED (requires QR code or order ID)
            self.client.post(
                reverse("courier-orders-update-status", args=[o1.data["id"]]),
                {"status": OrderStatus.ON_THE_WAY},
                format="json",
            )
            missing_code_resp = self.client.post(
                reverse("courier-orders-update-status", args=[o1.data["id"]]),
                {"status": OrderStatus.DELIVERED, "mark_paid": True},
                format="json",
            )
            self.assertEqual(missing_code_resp.status_code, status.HTTP_400_BAD_REQUEST)

            wrong_code_resp = self.client.post(
                reverse("courier-orders-update-status", args=[o1.data["id"]]),
                {
                    "status": OrderStatus.DELIVERED,
                    "mark_paid": True,
                    "verification_code": "RM-WRONGCODE",
                },
                format="json",
            )
            self.assertEqual(wrong_code_resp.status_code, status.HTTP_400_BAD_REQUEST)

            deliv_resp = self.client.post(
                reverse("courier-orders-update-status", args=[o1.data["id"]]),
                {
                    "status": OrderStatus.DELIVERED,
                    "mark_paid": True,
                    "verification_code": o1.data["order_number"],
                },
                format="json",
            )
            self.assertEqual(deliv_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(deliv_resp.data["status"], OrderStatus.DELIVERED)
            # Order 2 -> ON_THE_WAY -> RETURNED
            self.client.post(
                reverse("courier-orders-update-status", args=[o2.data["id"]]),
                {"status": OrderStatus.ON_THE_WAY},
                format="json",
            )
            # Verify-qr endpoint also works with Order ID (#RM-...) for preview
            preview_by_id = self.client.post(
                reverse("courier-verify-qr"),
                {"qr_token": f"#{o2.data['order_number']}", "confirm_delivery": False},
                format="json",
            )
            self.assertEqual(preview_by_id.status_code, status.HTTP_200_OK)
            self.assertEqual(preview_by_id.data["order"]["id"], o2.data["id"])

            ret_resp = self.client.post(
                reverse("courier-orders-update-status", args=[o2.data["id"]]),
                {"status": OrderStatus.RETURNED},
                format="json",
            )
            self.assertEqual(ret_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(ret_resp.data["status"], OrderStatus.RETURNED)
            self.assertEqual(ret_resp.data["payment_status"], PaymentStatus.PENDING)
            self.assertIsNone(ret_resp.data["qr_code_token"])

            # Stock restored for the returned 3 units (10 - 2 delivered = 8 remaining)
            self.cheap_item.refresh_from_db()
            self.assertEqual(self.cheap_item.stock_quantity, 8)

            # Admin monthly statistics shows both delivered & returned counts
            self.client.force_authenticate(user=self.admin)
            stat_resp = self.client.get(reverse("admin-statistics"))
            self.assertEqual(stat_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(len(stat_resp.data["months"]), 1)
            month_data = stat_resp.data["months"][0]
            self.assertEqual(month_data["dispatched_quantity"], 5)
            self.assertEqual(month_data["delivered_quantity"], 2)
            self.assertEqual(month_data["returned_orders_count"], 1)
            self.assertEqual(month_data["returned_quantity"], 3)
            self.assertEqual(month_data["products"][0]["returned_count"], 1)
            self.assertEqual(month_data["products"][0]["delivered_quantity"], 2)

    def test_store_settings_public_vs_admin(self):
        # Public settings hides telegram_admin_chat_id
        pub_resp = self.client.get(reverse("settings-public"))
        self.assertEqual(pub_resp.status_code, status.HTTP_200_OK)
        self.assertNotIn("telegram_admin_chat_id", pub_resp.data)

        # Customer forbidden on admin settings
        self.client.force_authenticate(user=self.customer)
        self.assertEqual(
            self.client.patch(
                reverse("settings-admin"), {"store_name": "Hacked"}
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin updates delivery fee
        self.client.force_authenticate(user=self.admin)
        upd = self.client.patch(
            reverse("settings-admin"),
            {"delivery_base_fee": "30000.00"},
            format="json",
        )
        self.assertEqual(upd.status_code, status.HTTP_200_OK)
        self.assertEqual(Decimal(upd.data["delivery_base_fee"]), Decimal("30000.00"))

    @override_settings(BOT_API_SECRET="test-bot-secret")
    @patch("apps.notifications.services.send_telegram_message", return_value=(True, ""))
    def test_telegram_bot_admin_inline_assign_and_cancel(self, mock_tg):
        with override_settings(MEDIA_ROOT=self.temp_media):
            self.client.force_authenticate(user=self.customer)
            with self.captureOnCommitCallbacks(execute=True):
                o1 = self.client.post(
                    reverse("order-checkout"),
                    {
                        "customer_name": "Mijoz Bot 1",
                        "customer_phone": "+998901110002",
                        "customer_phone_secondary": "+998911110002",
                        "delivery_region": "Toshkent shahri",
                        "delivery_address": "Toshkent",
                        "payment_method": PaymentMethod.CASH,
                        "items": [{"product_id": str(self.cheap_item.id), "quantity": 1}],
                    },
                    format="json",
                )
                o2 = self.client.post(
                    reverse("order-checkout"),
                    {
                        "customer_name": "Mijoz Bot 2",
                        "customer_phone": "+998901110002",
                        "customer_phone_secondary": "+998911110002",
                        "delivery_region": "Toshkent shahri",
                        "delivery_address": "Toshkent",
                        "payment_method": PaymentMethod.CASH,
                        "items": [{"product_id": str(self.cheap_item.id), "quantity": 2}],
                    },
                    format="json",
                )
            self.assertEqual(o1.status_code, status.HTTP_201_CREATED)
            self.assertEqual(o2.status_code, status.HTTP_201_CREATED)

            # Verify new-order notification includes inline keyboard with couriers & Bekor qilish
            admin_calls = [
                c for c in mock_tg.call_args_list
                if c.kwargs.get("reply_markup")
            ]
            self.assertTrue(len(admin_calls) >= 2)
            keyboard = admin_calls[0].kwargs["reply_markup"]["inline_keyboard"]
            button_texts = [btn["text"] for row in keyboard for btn in row]
            self.assertIn("🚚 Kuryer A", button_texts)
            self.assertIn("🚚 Kuryer B", button_texts)
            self.assertIn("❌ Bekor qilish", button_texts)

            # Unauthorized telegram_id is rejected
            self.client.force_authenticate(user=None)
            unauth = self.client.post(
                reverse("bot-admin-assign"),
                {
                    "order_number": o1.data["order_number"],
                    "courier_id": self.courier_a.id.hex,
                    "telegram_id": 999999999,
                },
                format="json",
                HTTP_X_BOT_SECRET="test-bot-secret",
            )
            self.assertEqual(unauth.status_code, status.HTTP_403_FORBIDDEN)

            # Admin assigns courier via bot endpoint
            with self.captureOnCommitCallbacks(execute=True):
                assign_resp = self.client.post(
                    reverse("bot-admin-assign"),
                    {
                        "order_number": o1.data["order_number"],
                        "courier_id": self.courier_a.id.hex,
                        "telegram_id": self.admin.telegram_id,
                    },
                    format="json",
                    HTTP_X_BOT_SECRET="test-bot-secret",
                )
            self.assertEqual(assign_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(assign_resp.data["status"], OrderStatus.ASSIGNED)
            self.assertEqual(assign_resp.data["courier_name"], self.courier_a.full_name)

            # Admin cancels order via bot endpoint -> restores stock & notifies customer
            with self.captureOnCommitCallbacks(execute=True):
                cancel_resp = self.client.post(
                    reverse("bot-admin-cancel"),
                    {
                        "order_number": o2.data["order_number"],
                        "telegram_id": self.admin.telegram_id,
                    },
                    format="json",
                    HTTP_X_BOT_SECRET="test-bot-secret",
                )
            self.assertEqual(cancel_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(cancel_resp.data["status"], OrderStatus.CANCELLED)
            self.cheap_item.refresh_from_db()
            self.assertEqual(self.cheap_item.stock_quantity, 9)
            self.assertTrue(
                Notification.objects.filter(
                    recipient=self.customer,
                    order_number=o2.data["order_number"],
                    event_type="ORDER_CANCELLED",
                ).exists()
            )

    def test_region_parser_and_batch_receipts_grouping(self):
        # 1) Unit checks for automatic region & city detection (Latin, Cyrillic, English)
        self.assertEqual(
            parse_region_and_city("Toshkent shahri, Sergeli tumani, Markaz"),
            ("Toshkent shahri", "Sergeli tumani"),
        )
        self.assertEqual(
            parse_region_and_city("Сурхондарё вилояти, Денов шаҳар"),
            ("Surxondaryo viloyati", "Denov"),
        )
        self.assertEqual(
            parse_region_and_city("Toshkent viloyati, Chirchiq shahri"),
            ("Toshkent viloyati", "Chirchiq"),
        )
        self.assertEqual(
            parse_region_and_city("Chilonzor 9-kvartal"),
            ("Toshkent shahri", "Chilonzor tumani"),
        )

        # 2) Create orders across regions & products
        self.client.force_authenticate(user=self.customer)
        with patch("apps.notifications.services.send_telegram_message", return_value=(True, "")):
            r1 = self.client.post(
                reverse("order-checkout"),
                {
                    "customer_name": "Temur Sergeli",
                    "customer_phone": "+998509998394",
                    "customer_phone_secondary": "+998901110002",
                    "delivery_region": "Toshkent shahri",
                    "delivery_address": "Toshkent shahri, Sergeli tumani, Markaz",
                    "notes": "Oladi",
                    "payment_method": PaymentMethod.CASH,
                    "items": [{"product_id": str(self.cheap_item.id), "quantity": 1}],
                },
                format="json",
            )
            r2 = self.client.post(
                reverse("order-checkout"),
                {
                    "customer_name": "Ali Chilonzor",
                    "customer_phone": "+998901110099",
                    "customer_phone_secondary": "+998901110002",
                    "delivery_region": "Toshkent shahri",
                    "delivery_address": "Toshkent shahri, Chilonzor 5",
                    "payment_method": PaymentMethod.CASH,
                    "items": [{"product_id": str(self.cheap_item.id), "quantity": 2}],
                },
                format="json",
            )
            r3 = self.client.post(
                reverse("order-checkout"),
                {
                    "customer_name": "Bekzod Surxon",
                    "customer_phone": "+998937778899",
                    "customer_phone_secondary": "+998901110002",
                    "delivery_region": "Surxondaryo viloyati",
                    "delivery_address": "Surxondaryo viloyati, Denov tumani",
                    "payment_method": PaymentMethod.CARD,
                    "items": [{"product_id": str(self.product.id), "quantity": 1}],
                },
                format="json",
            )
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(r2.status_code, status.HTTP_201_CREATED)
        self.assertEqual(r3.status_code, status.HTTP_201_CREATED)
        self.assertEqual(r1.data["delivery_region"], "Toshkent shahri")
        self.assertEqual(r1.data["delivery_city"], "Sergeli tumani")

        batch_url = reverse("admin-batch-receipts")

        # Customer forbidden
        self.assertEqual(self.client.get(batch_url).status_code, status.HTTP_403_FORBIDDEN)

        # Operator assigned to Toshkent shahri sees only Toshkent orders
        operator = CustomUser.objects.create_user(
            phone_number="+998901110055",
            password="OperatorPassword123!",
            full_name="Operator 1",
            role=UserRole.OPERATOR,
            assigned_region="Toshkent shahri",
        )
        self.client.force_authenticate(user=operator)
        op_resp = self.client.get(batch_url)
        self.assertEqual(op_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(op_resp.data["summary"]["filtered_orders_count"], 2)

        # Admin sees ALL orders across all regions
        self.client.force_authenticate(user=self.admin)
        all_resp = self.client.get(batch_url)
        self.assertEqual(all_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(all_resp.data["summary"]["all_regions_orders_count"], 3)
        self.assertEqual(all_resp.data["summary"]["filtered_orders_count"], 3)

        # Region summary checks
        regions_by_name = {r["region"]: r for r in all_resp.data["regions"]}
        self.assertEqual(regions_by_name["Toshkent shahri"]["orders_count"], 2)
        self.assertEqual(regions_by_name["Surxondaryo viloyati"]["orders_count"], 1)

        # Products summary checks
        products_by_name = {p["product_name"]: p for p in all_resp.data["products"]}
        self.assertEqual(products_by_name["USB-C Kabel"]["orders_count"], 2)
        self.assertEqual(products_by_name["USB-C Kabel"]["total_quantity"], 3)
        self.assertEqual(Decimal(products_by_name["USB-C Kabel"]["unit_price"]), Decimal("100000.00"))
        self.assertEqual(Decimal(products_by_name["USB-C Kabel"]["total_amount"]), Decimal("300000.00"))

        # Filter by region -> returns only Toshkent orders, preserving all_regions_orders_count
        tosh_resp = self.client.get(batch_url, {"region": "Toshkent shahri"})
        self.assertEqual(tosh_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(tosh_resp.data["summary"]["filtered_orders_count"], 2)
        self.assertEqual(tosh_resp.data["summary"]["all_regions_orders_count"], 3)

        # Filter by region + city -> returns only Sergeli order
        sergeli_resp = self.client.get(
            batch_url, {"region": "Toshkent shahri", "city": "Sergeli tumani"}
        )
        self.assertEqual(sergeli_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(sergeli_resp.data["summary"]["filtered_orders_count"], 1)
        self.assertEqual(sergeli_resp.data["orders"][0]["customer_name"], "Temur Sergeli")

        # Filter by product_key -> returns only MacBook Air M3 order in Surxondaryo
        prod_resp = self.client.get(batch_url, {"product_key": str(self.product.id)})
        self.assertEqual(prod_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(prod_resp.data["summary"]["filtered_orders_count"], 1)
        self.assertEqual(prod_resp.data["orders"][0]["delivery_region"], "Surxondaryo viloyati")
