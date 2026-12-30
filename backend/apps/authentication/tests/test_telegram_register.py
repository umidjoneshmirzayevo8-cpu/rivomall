"""Tests for Telegram-username 6-digit OTP registration flow."""
from unittest.mock import patch

from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.authentication.models import CustomUser, TelegramContact, UserRole


class TelegramRegisterAPITests(APITestCase):
    def setUp(self):
        cache.clear()
        self.send_url = reverse("auth-register-send-code")
        self.verify_url = reverse("auth-register-verify-code")
        self.complete_url = reverse("auth-register-complete")
        self.bot_contact_url = reverse("auth-bot-contact")

    def tearDown(self):
        cache.clear()

    def test_full_telegram_otp_registration_without_address(self):
        TelegramContact.objects.create(
            telegram_id=555000111,
            telegram_username="azizbek_dev",
            full_name="Azizbek",
        )

        with patch(
            "apps.authentication.telegram_register.send_telegram_message",
            return_value=(True, ""),
        ) as mock_send:
            send_resp = self.client.post(
                self.send_url,
                {"telegram_username": "@azizbek_dev"},
                format="json",
            )

        self.assertEqual(send_resp.status_code, status.HTTP_200_OK)
        challenge_id = send_resp.data["challenge_id"]
        self.assertEqual(send_resp.data["telegram_username"], "azizbek_dev")
        mock_send.assert_called_once()

        otp_entry = cache.get(f"reg_otp:{challenge_id}")
        self.assertIsNotNone(otp_entry)
        code = otp_entry["code"]
        self.assertEqual(len(code), 6)
        self.assertTrue(code.isdigit())

        # Wrong code fails
        bad_verify = self.client.post(
            self.verify_url,
            {"challenge_id": challenge_id, "code": "000000" if code != "000000" else "111111"},
            format="json",
        )
        self.assertEqual(bad_verify.status_code, status.HTTP_400_BAD_REQUEST)

        # Correct code succeeds
        verify_resp = self.client.post(
            self.verify_url,
            {"challenge_id": challenge_id, "code": code},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)
        verification_token = verify_resp.data["verification_token"]

        # Complete registration without phone number or address/location
        complete_resp = self.client.post(
            self.complete_url,
            {
                "verification_token": verification_token,
                "full_name": "Azizbek Karimov",
                "password": "StrongPassword123!",
                "password_confirm": "StrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(complete_resp.status_code, status.HTTP_201_CREATED)
        self.assertIn("access", complete_resp.data)
        self.assertIn("refresh", complete_resp.data)
        self.assertEqual(complete_resp.data["user"]["telegram_id"], 555000111)
        self.assertEqual(complete_resp.data["user"]["telegram_username"], "azizbek_dev")
        self.assertIsNone(complete_resp.data["user"]["phone_number"])
        self.assertEqual(complete_resp.data["user"]["full_name"], "Azizbek Karimov")
        self.assertEqual(complete_resp.data["user"]["role"], UserRole.CUSTOMER)
        self.assertEqual(
            complete_resp.data["user"]["customer_profile"]["default_address"], ""
        )

        user = CustomUser.objects.get(telegram_id=555000111)
        self.assertIsNone(user.phone_number)
        self.assertEqual(user.telegram_username, "azizbek_dev")

        # User without phone_number can log in using their Telegram username
        login_resp = self.client.post(
            reverse("auth-login"),
            {"phone_number": "@azizbek_dev", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_resp.data)

    def test_unknown_username_returns_404_with_bot_link(self):
        with patch(
            "apps.authentication.telegram_register._sync_updates_from_telegram"
        ), patch(
            "apps.authentication.telegram_register._get_bot_username",
            return_value="rivomal_bot",
        ):
            resp = self.client.post(
                self.send_url,
                {"telegram_username": "unknown_user_99"},
                format="json",
            )
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(resp.data["bot_username"], "rivomal_bot")

    def test_staff_telegram_can_also_register_customer_and_error_is_clean(self):
        # 1) Create a COURIER with telegram_id=777111222
        CustomUser.objects.create_user(
            phone_number="+998901239900",
            username="kuryer_shared_tg",
            full_name="Shared TG Courier",
            role=UserRole.COURIER,
            telegram_id=777111222,
            telegram_username="shared_tg_user",
            password="CourierPassword123!",
        )
        TelegramContact.objects.create(
            telegram_id=777111222,
            telegram_username="shared_tg_user",
            full_name="Shared TG",
        )

        # 2) Storefront registration with the same Telegram account MUST succeed
        with patch(
            "apps.authentication.telegram_register.send_telegram_message",
            return_value=(True, ""),
        ):
            send_resp = self.client.post(
                self.send_url,
                {"telegram_username": "@shared_tg_user"},
                format="json",
            )
        self.assertEqual(send_resp.status_code, status.HTTP_200_OK)
        challenge_id = send_resp.data["challenge_id"]
        code = cache.get(f"reg_otp:{challenge_id}")["code"]

        verify_resp = self.client.post(
            self.verify_url,
            {"challenge_id": challenge_id, "code": code},
            format="json",
        )
        self.assertEqual(verify_resp.status_code, status.HTTP_200_OK)

        complete_resp = self.client.post(
            self.complete_url,
            {
                "verification_token": verify_resp.data["verification_token"],
                "full_name": "Shared TG Customer",
                "password": "CustomerPassword123!",
                "password_confirm": "CustomerPassword123!",
            },
            format="json",
        )
        self.assertEqual(complete_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(complete_resp.data["user"]["role"], UserRole.CUSTOMER)
        self.assertEqual(
            CustomUser.objects.filter(telegram_id=777111222).count(), 2
        )

        # 3) Storefront login with wrong password returns plain message (no ErrorDetail repr)
        bad_login = self.client.post(
            reverse("auth-login"),
            {"phone_number": "@shared_tg_user", "password": "WrongPassword123!"},
            format="json",
        )
        self.assertEqual(bad_login.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(bad_login.data["error"]["message"], "Login yoki parol noto‘g‘ri.")
        self.assertNotIn("ErrorDetail", bad_login.data["error"]["message"])

        # 4) Storefront login with correct password logs into the CUSTOMER account
        ok_login = self.client.post(
            reverse("auth-login"),
            {"phone_number": "@shared_tg_user", "password": "CustomerPassword123!"},
            format="json",
        )
        self.assertEqual(ok_login.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_login.data["user"]["role"], UserRole.CUSTOMER)
