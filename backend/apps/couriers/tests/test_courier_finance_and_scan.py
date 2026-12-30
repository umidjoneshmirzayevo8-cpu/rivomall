"""Comprehensive tests for automated order statuses, QR/barcode scan engine, and courier debt accounting."""
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from apps.authentication.models import CustomUser, UserRole
from apps.orders.models import OrderItem, OrderItemStatus, OrderStatus
from apps.orders.services import assign_courier_to_order, create_order_from_items
from apps.products.models import Category, Product
from apps.settings_app.models import StoreSetting


class CourierFinanceAndScanTests(TestCase):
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
            phone_number="+998901111111",
            password="AdminPassword123!",
            full_name="Test Admin",
        )
        self.customer = CustomUser.objects.create_user(
            phone_number="+998902222222",
            password="CustomerPassword123!",
            full_name="Test Customer",
            role=UserRole.CUSTOMER,
        )
        self.courier = CustomUser.objects.create_user(
            phone_number="+998903333333",
            password="CourierPassword123!",
            full_name="Test Courier",
            role=UserRole.COURIER,
        )
        self.category = Category.objects.create(name="Kreslolar", slug="kreslolar")
        self.product = Product.objects.create(
            name="Ergonomic Chair",
            slug="ergonomic-chair",
            sku="CHR-100",
            category=self.category,
            price=Decimal("100000.00"),
            stock_quantity=200,
            is_active=True,
        )

        self.admin_client = APIClient()
        self.admin_client.force_authenticate(user=self.admin)

        self.courier_client = APIClient()
        self.courier_client.force_authenticate(user=self.courier)

    def test_full_lifecycle_print_dispatch_partial_return_payment_and_double_scan_guard(self):
        # 1. Create order: 100 units x 100,000 = 10,000,000 so'm
        order = create_order_from_items(
            user=self.customer,
            items_payload=[{"product_id": self.product.id, "quantity": 100}],
            customer_name="Alisher",
            customer_phone="+998909998877",
            delivery_address="Toshkent, Chilonzor 5",
        )
        self.assertEqual(order.status, OrderStatus.NEW)
        item = order.items.first()
        self.assertIsNotNone(item.barcode_code)
        self.assertTrue(item.barcode_code.startswith("ITM-"))
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 100)

        # 2. Print receipt -> auto transitions NEW -> PREPARING
        print_res = self.admin_client.post(
            "/api/v1/orders/admin/mark-printed/",
            {"order_ids": [str(order.id)]},
            format="json",
        )
        self.assertEqual(print_res.status_code, 200)
        self.assertEqual(print_res.data["changed_count"], 1)
        order.refresh_from_db()
        self.assertEqual(order.status, OrderStatus.PREPARING)
        self.assertIsNotNone(order.receipt_printed_at)

        # 3. Assign courier -> initial debt is 10,000,000 so'm
        assign_courier_to_order(order=order, courier_id=self.courier.id, actor=self.admin)
        fin_res = self.courier_client.get("/api/v1/courier/finance/")
        self.assertEqual(fin_res.status_code, 200)
        self.assertEqual(fin_res.data["summary"]["assigned_quantity"], 100)
        self.assertEqual(Decimal(fin_res.data["summary"]["current_debt"]), Decimal("10000000.00"))

        # 4. Courier scans item barcode (dispatch) -> auto ON_THE_WAY ("Yetkazilmoqda")
        scan_res = self.courier_client.post(
            "/api/v1/courier/verify-qr/",
            {"qr_token": item.barcode_code, "action": "dispatch"},
            format="json",
        )
        self.assertEqual(scan_res.status_code, 200)
        self.assertEqual(scan_res.data["order"]["status"], OrderStatus.ON_THE_WAY)
        self.assertEqual(scan_res.data["item_summary"]["product_name"], "Ergonomic Chair")
        self.assertEqual(scan_res.data["item_summary"]["courier_name"], "Test Courier")

        # 5. Courier returns 50 units via barcode scan -> debt drops to 5,000,000 & stock +50
        ret_res = self.courier_client.post(
            "/api/v1/courier/verify-qr/",
            {"qr_token": item.barcode_code, "action": "return", "return_quantity": 50},
            format="json",
        )
        self.assertEqual(ret_res.status_code, 200)
        self.assertEqual(ret_res.data["quantity_affected"], 50)
        self.assertEqual(Decimal(ret_res.data["amount_affected"]), Decimal("5000000.00"))
        self.assertEqual(
            Decimal(ret_res.data["courier_finance"]["current_debt"]),
            Decimal("5000000.00"),
        )
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 150)

        # 6. Trying to return 60 more (only 50 left) must fail!
        bad_ret = self.courier_client.post(
            "/api/v1/courier/verify-qr/",
            {"qr_token": item.barcode_code, "action": "return", "return_quantity": 60},
            format="json",
        )
        self.assertEqual(bad_ret.status_code, 400)

        # 7. Deliver remaining 50 units -> sold_quantity = 50, debt remains 5,000,000
        del_res = self.courier_client.post(
            "/api/v1/courier/verify-qr/",
            {"qr_token": order.order_number, "action": "deliver"},
            format="json",
        )
        self.assertEqual(del_res.status_code, 200)
        item.refresh_from_db()
        self.assertEqual(item.sold_quantity, 50)
        self.assertEqual(item.returned_quantity, 50)
        self.assertEqual(item.item_status, OrderItemStatus.SOLD)

        # 8. Admin records 2,000,000 so'm payment -> remaining debt = 3,000,000 so'm
        pay_res = self.admin_client.post(
            "/api/v1/courier/admin/payments/",
            {
                "courier_id": str(self.courier.id),
                "amount": "2000000.00",
                "payment_method": "CASH",
                "comment": "Qisman naqd to‘lov",
            },
            format="json",
        )
        self.assertEqual(pay_res.status_code, 201)
        self.assertEqual(
            Decimal(pay_res.data["summary"]["paid_amount"]),
            Decimal("2000000.00"),
        )
        self.assertEqual(
            Decimal(pay_res.data["summary"]["current_debt"]),
            Decimal("3000000.00"),
        )

        # 9. Verify double-scan return after returning remaining 50 units is blocked
        ret_rest = self.courier_client.post(
            "/api/v1/courier/verify-qr/",
            {"qr_token": item.barcode_code, "action": "return", "return_quantity": 50},
            format="json",
        )
        self.assertEqual(ret_rest.status_code, 200)
        dup_ret = self.courier_client.post(
            "/api/v1/courier/verify-qr/",
            {"qr_token": item.barcode_code, "action": "return"},
            format="json",
        )
        self.assertEqual(dup_ret.status_code, 400)
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock_quantity, 200)

        # 10. Scan history captured all scans
        hist_res = self.courier_client.get("/api/v1/courier/scan-history/")
        self.assertEqual(hist_res.status_code, 200)
        self.assertGreaterEqual(len(hist_res.data), 4)
