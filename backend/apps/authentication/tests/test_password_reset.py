"""Tests for Telegram-username 6-digit OTP password reset flow."""
from unittest.mock import patch

from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.authentication.models import CustomUser, UserRole


class PasswordResetAPITests(APITestCase):
    def setUp(self):
        cache.clear()
        self.send_url = reverse("auth-password-reset-send-code")
        self.confirm_url = reverse("auth-password-reset-confirm")
        self.user = CustomUser.objects.create_user(
            phone_number=None,
            full_name="Azizbek Karimov",
            password="OldPassword123!",
            role=UserRole.CUSTOMER,
            telegram_id=777888999,
            telegram_username="azizbek_reset",
        )

    def tearDown(self):
        cache.clear()

    def test_forgot_password_otp_reset_and_auto_login(self):
        with patch(
            "apps.authentication.password_reset.send_telegram_message",
            return_value=(True, ""),
        ) as mock_send:
            send_resp = self.client.post(
                self.send_url,
                {"telegram_username": "@azizbek_reset"},
                format="json",
            )

        self.assertEqual(send_resp.status_code, status.HTTP_200_OK)
        challenge_id = send_resp.data["challenge_id"]
        self.assertEqual(send_resp.data["telegram_username"], "azizbek_reset")
        mock_send.assert_called_once()

        otp_entry = cache.get(f"pwd_reset_otp:{challenge_id}")
        self.assertIsNotNone(otp_entry)
        code = otp_entry["code"]
        self.assertEqual(len(code), 6)

        # Wrong code fails
        bad_resp = self.client.post(
            self.confirm_url,
            {
                "challenge_id": challenge_id,
                "code": "000000" if code != "000000" else "111111",
                "new_password": "NewStrongPassword123!",
                "new_password_confirm": "NewStrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Correct code updates password and returns JWT tokens
        confirm_resp = self.client.post(
            self.confirm_url,
            {
                "challenge_id": challenge_id,
                "code": code,
                "new_password": "NewStrongPassword123!",
                "new_password_confirm": "NewStrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(confirm_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", confirm_resp.data)
        self.assertIn("refresh", confirm_resp.data)
        self.assertEqual(confirm_resp.data["user"]["telegram_username"], "azizbek_reset")

        # User can now log in with the new password
        login_resp = self.client.post(
            reverse("auth-login"),
            {"phone_number": "@azizbek_reset", "password": "NewStrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_resp.data)

    def test_unknown_username_returns_404(self):
        resp = self.client.post(
            self.send_url,
            {"telegram_username": "@nonexistent_user_99"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)
