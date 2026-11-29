"""API tests for JWT auth, profile updates, bot sync, and role permissions."""
from unittest.mock import patch

from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.authentication.models import CustomUser, TelegramContact, UserRole


class AuthAndPermissionsAPITests(APITestCase):
    def setUp(self):
        self.register_url = reverse("auth-register")
        self.login_url = reverse("auth-login")
        self.refresh_url = reverse("auth-refresh")
        self.logout_url = reverse("auth-logout")
        self.me_url = reverse("auth-me")
        self.change_pw_url = reverse("auth-change-password")
        self.bot_sync_url = reverse("auth-bot-sync")
        self.admin_couriers_url = reverse("admin-couriers-list")
        self.admin_customers_url = reverse("admin-customers-list")

        self.admin_user = CustomUser.objects.create_user(
            phone_number="+998900000001",
            password="AdminPassword123!",
            full_name="Store Admin",
            role=UserRole.ADMIN,
        )

    def _authenticate(self, user: CustomUser) -> None:
        self.client.force_authenticate(user=user)

    def test_customer_registration_and_login_flow(self):
        payload = {
            "phone_number": "901234567",
            "full_name": "Dilshod Rahimov",
            "email": "dilshod@example.com",
            "default_address": "Toshkent, Yunusobod 4-mavze",
            "password": "StrongPassword123!",
            "password_confirm": "StrongPassword123!",
        }
        reg_resp = self.client.post(self.register_url, payload, format="json")
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)
        self.assertIn("access", reg_resp.data)
        self.assertIn("refresh", reg_resp.data)
        self.assertEqual(reg_resp.data["user"]["role"], UserRole.CUSTOMER)
        self.assertEqual(reg_resp.data["user"]["phone_number"], "+998901234567")
        self.assertEqual(
            reg_resp.data["user"]["customer_profile"]["default_address"],
            "Toshkent, Yunusobod 4-mavze",
        )

        # Login with non-prefixed local format works via phone normalization
        login_resp = self.client.post(
            self.login_url,
            {"phone_number": "998901234567", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        access_token = login_resp.data["access"]
        refresh_token = login_resp.data["refresh"]

        # Access /me/ with Bearer token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access_token}")
        me_resp = self.client.get(self.me_url)
        self.assertEqual(me_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(me_resp.data["full_name"], "Dilshod Rahimov")

        # Update /me/ profile
        patch_resp = self.client.patch(
            self.me_url,
            {"full_name": "Dilshod R.", "landmark": "Mega Planet yaqini"},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_resp.data["full_name"], "Dilshod R.")
        self.assertEqual(
            patch_resp.data["customer_profile"]["landmark"], "Mega Planet yaqini"
        )

        # Logout blacklists refresh token
        logout_resp = self.client.post(
            self.logout_url, {"refresh": refresh_token}, format="json"
        )
        self.assertEqual(logout_resp.status_code, status.HTTP_204_NO_CONTENT)

        # Refreshing with blacklisted token fails
        refresh_resp = self.client.post(
            self.refresh_url, {"refresh": refresh_token}, format="json"
        )
        self.assertEqual(refresh_resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_role_separation_prevents_customer_from_admin_endpoints(self):
        customer = CustomUser.objects.create_user(
            phone_number="+998901234568",
            password="StrongPassword123!",
            full_name="Oddiy Mijoz",
            role=UserRole.CUSTOMER,
        )
        self._authenticate(customer)
        self.assertEqual(
            self.client.get(self.admin_couriers_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(self.admin_customers_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_admin_can_create_edit_and_toggle_courier(self):
        self._authenticate(self.admin_user)
        create_resp = self.client.post(
            self.admin_couriers_url,
            {
                "phone_number": "911234567",
                "full_name": "Jasur Kuryer",
                "password": "CourierPassword123!",
                "vehicle_type": "MOTORCYCLE",
                "vehicle_number": "01A777AA",
            },
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        courier_id = create_resp.data["id"]
        self.assertEqual(create_resp.data["role"], UserRole.COURIER)
        self.assertEqual(
            create_resp.data["courier_profile"]["vehicle_type"], "MOTORCYCLE"
        )

        # Edit courier details
        detail_url = reverse("admin-couriers-detail", args=[courier_id])
        patch_resp = self.client.patch(
            detail_url,
            {"vehicle_type": "CAR", "vehicle_number": "01B888BB", "is_available": False},
            format="json",
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_resp.data["courier_profile"]["vehicle_type"], "CAR")
        self.assertEqual(
            patch_resp.data["courier_profile"]["vehicle_number"], "01B888BB"
        )
        self.assertFalse(patch_resp.data["courier_profile"]["is_available"])

        # Toggle active status
        toggle_url = reverse("admin-couriers-toggle-active", args=[courier_id])
        toggle_resp = self.client.post(toggle_url)
        self.assertEqual(toggle_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(toggle_resp.data["is_active"])

        # Courier cannot access admin endpoints
        courier_user = CustomUser.objects.get(id=courier_id)
        courier_user.is_active = True
        courier_user.save()
        self._authenticate(courier_user)
        self.assertEqual(
            self.client.get(self.admin_customers_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    @override_settings(BOT_API_SECRET="test-bot-secret-123")
    def test_bot_sync_endpoint_requires_secret_and_links_existing_customer(self):
        # Without secret -> 403
        no_secret_resp = self.client.post(
            self.bot_sync_url,
            {
                "phone_number": "+998907778899",
                "full_name": "Bot User",
                "telegram_id": 123456789,
            },
            format="json",
        )
        self.assertEqual(no_secret_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Valid secret creates user
        create_resp = self.client.post(
            self.bot_sync_url,
            {
                "phone_number": "907778899",
                "full_name": "Malika Bot",
                "telegram_id": 987654321,
                "telegram_username": "@malika_uz",
                "default_address": "Samarqand, Registon 12",
            },
            format="json",
            HTTP_X_BOT_SECRET="test-bot-secret-123",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        self.assertTrue(create_resp.data["created"])
        self.assertEqual(create_resp.data["user"]["telegram_id"], 987654321)
        self.assertEqual(create_resp.data["user"]["telegram_username"], "malika_uz")
        self.assertIn("access", create_resp.data)

        # Second sync with same phone updates/links without duplicating
        sync_again_resp = self.client.post(
            self.bot_sync_url,
            {
                "phone_number": "+998907778899",
                "full_name": "Malika Bot",
                "telegram_id": 987654321,
                "telegram_username": "malika_new",
            },
            format="json",
            HTTP_X_BOT_SECRET="test-bot-secret-123",
        )
        self.assertEqual(sync_again_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(sync_again_resp.data["created"])
        self.assertEqual(
            sync_again_resp.data["user"]["telegram_username"], "malika_new"
        )

        # Fetch session solely by telegram_id (used when bot restarts)
        session_resp = self.client.post(
            reverse("auth-bot-session"),
            {"telegram_id": 987654321},
            format="json",
            HTTP_X_BOT_SECRET="test-bot-secret-123",
        )
        self.assertEqual(session_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", session_resp.data)
        self.assertEqual(session_resp.data["user"]["telegram_id"], 987654321)

    def test_change_password(self):
        user = CustomUser.objects.create_user(
            phone_number="+998905556677",
            password="OldPassword123!",
            full_name="Password Tester",
        )
        self._authenticate(user)
        resp = self.client.post(
            self.change_pw_url,
            {
                "old_password": "OldPassword123!",
                "new_password": "NewStrongPassword456!",
                "new_password_confirm": "NewStrongPassword456!",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertTrue(user.check_password("NewStrongPassword456!"))

    def test_health_check_and_openapi_schema(self):
        health_resp = self.client.get(reverse("api-health"))
        self.assertEqual(health_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(health_resp.data["status"], "ok")

        schema_resp = self.client.get(reverse("api-schema"))
        self.assertEqual(schema_resp.status_code, status.HTTP_200_OK)

    def test_admin_courier_telegram_otp_onboarding_login_and_delete(self):
        cache.clear()
        TelegramContact.objects.create(
            telegram_id=777888999,
            telegram_username="temur_kuryer",
            full_name="Temur",
        )
        self._authenticate(self.admin_user)

        with patch(
            "apps.authentication.courier_onboarding.send_telegram_message",
            return_value=(True, ""),
        ) as mock_otp_send:
            send_resp = self.client.post(
                reverse("admin-couriers-send-code"),
                {"telegram_username": "@temur_kuryer"},
                format="json",
            )
        self.assertEqual(send_resp.status_code, status.HTTP_200_OK)
        mock_otp_send.assert_called_once()
        challenge_id = send_resp.data["challenge_id"]
        code = cache.get(f"courier_otp:{challenge_id}")["code"]

        verify_resp = self.client.post(
            reverse("admin-couriers-verify-code"),
            {"challenge_id": challenge_id, "code": code},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)
        verification_token = verify_resp.data["verification_token"]

        with patch(
            "apps.authentication.serializers.send_telegram_message",
            return_value=(True, ""),
        ) as mock_welcome:
            with self.captureOnCommitCallbacks(execute=True):
                create_resp = self.client.post(
                    self.admin_couriers_url,
                    {
                        "verification_token": verification_token,
                        "username": "kuryer_temur",
                        "full_name": "Temur Aliyev",
                        "phone_number": "909998877",
                        "password": "CourierPassword123!",
                        "vehicle_type": "CAR",
                        "vehicle_number": "01K123AA",
                    },
                    format="json",
                )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        courier_id = create_resp.data["id"]
        self.assertEqual(create_resp.data["username"], "kuryer_temur")
        self.assertEqual(create_resp.data["telegram_id"], 777888999)
        self.assertEqual(create_resp.data["telegram_username"], "temur_kuryer")
        mock_welcome.assert_called_once()

        # Courier logs in using username + password
        self.client.force_authenticate(user=None)
        login_resp = self.client.post(
            self.login_url,
            {"phone_number": "kuryer_temur", "password": "CourierPassword123!"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(login_resp.data["user"]["role"], UserRole.COURIER)

        # Admin deletes courier account
        self._authenticate(self.admin_user)
        del_resp = self.client.delete(
            reverse("admin-couriers-detail", args=[courier_id])
        )
        self.assertEqual(del_resp.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(CustomUser.objects.filter(id=courier_id).exists())

    def test_admin_can_promote_existing_telegram_customer_to_courier(self):
        cache.clear()
        customer = CustomUser.objects.create_user(
            phone_number="+998901112244",
            full_name="Mijoz Sardor",
            role=UserRole.CUSTOMER,
            telegram_id=555666777,
            telegram_username="sardor_tg",
        )
        self._authenticate(self.admin_user)

        with patch(
            "apps.authentication.courier_onboarding.send_telegram_message",
            return_value=(True, ""),
        ) as mock_otp_send:
            send_resp = self.client.post(
                reverse("admin-couriers-send-code"),
                {"telegram_username": "@sardor_tg"},
                format="json",
            )
        self.assertEqual(send_resp.status_code, status.HTTP_200_OK)
        mock_otp_send.assert_called_once()
        challenge_id = send_resp.data["challenge_id"]
        code = cache.get(f"courier_otp:{challenge_id}")["code"]

        verify_resp = self.client.post(
            reverse("admin-couriers-verify-code"),
            {"challenge_id": challenge_id, "code": code},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(
            verify_resp.data["existing_user"]["phone_number"], "+998901112244"
        )
        verification_token = verify_resp.data["verification_token"]

        with patch(
            "apps.authentication.serializers.send_telegram_message",
            return_value=(True, ""),
        ):
            with self.captureOnCommitCallbacks(execute=True):
                create_resp = self.client.post(
                    self.admin_couriers_url,
                    {
                        "verification_token": verification_token,
                        "username": "sardor_kuryer",
                        "full_name": "Sardor Kuryer",
                        "phone_number": "+998901112244",
                        "password": "CourierPassword123!",
                        "vehicle_type": "CAR",
                        "vehicle_number": "01S555SS",
                    },
                    format="json",
                )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        customer.refresh_from_db()
        self.assertEqual(customer.role, UserRole.COURIER)
        self.assertEqual(customer.username, "sardor_kuryer")
        self.assertEqual(customer.courier_profile.vehicle_number, "01S555SS")

        # Duplicate send-code should now fail since user is already a courier
        dup_resp = self.client.post(
            reverse("admin-couriers-send-code"),
            {"telegram_username": "@sardor_tg"},
            format="json",
        )
        self.assertEqual(dup_resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_courier_login_endpoint_allows_courier_and_rejects_customer_and_admin(self):
        courier = CustomUser.objects.create_user(
            phone_number="+998901112255",
            username="kuryer_login_test",
            full_name="Test Kuryer",
            role=UserRole.COURIER,
            password="CourierPassword123!",
        )
        customer = CustomUser.objects.create_user(
            phone_number="+998901112266",
            full_name="Oddiy Mijoz",
            role=UserRole.CUSTOMER,
            password="CustomerPassword123!",
        )
        url = reverse("auth-courier-login")

        # 1) Courier can log in via username
        ok_resp = self.client.post(
            url,
            {"login": courier.username, "password": "CourierPassword123!"},
            format="json",
        )
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_resp.data["user"]["role"], UserRole.COURIER)
        self.assertIn("access", ok_resp.data)

        # 2) Regular customer must be rejected with 403
        cust_resp = self.client.post(
            url,
            {"login": customer.phone_number, "password": "CustomerPassword123!"},
            format="json",
        )
        self.assertEqual(cust_resp.status_code, status.HTTP_403_FORBIDDEN)

        # 3) Admin must also be rejected with 403 on courier-only endpoint
        admin_resp = self.client.post(
            url,
            {"login": self.admin_user.phone_number, "password": "AdminPassword123!"},
            format="json",
        )
        self.assertEqual(admin_resp.status_code, status.HTTP_403_FORBIDDEN)
