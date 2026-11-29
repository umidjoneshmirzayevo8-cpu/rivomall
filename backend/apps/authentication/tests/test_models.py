"""Unit tests for CustomUser, profiles, and phone normalization."""
from django.core.exceptions import ValidationError
from django.test import TestCase

from apps.authentication.models import CourierProfile, CustomerProfile, CustomUser, UserRole
from apps.common.validators import normalize_phone_number, validate_phone_number


class PhoneValidatorTests(TestCase):
    def test_normalize_uzbek_phone_variants(self):
        self.assertEqual(normalize_phone_number("+998 90 123-45-67"), "+998901234567")
        self.assertEqual(normalize_phone_number("998901234567"), "+998901234567")
        self.assertEqual(normalize_phone_number("901234567"), "+998901234567")
        self.assertEqual(normalize_phone_number("+1 (415) 555-2671"), "+14155552671")

    def test_invalid_phone_raises_validation_error(self):
        with self.assertRaises(ValidationError):
            validate_phone_number("12345")
        with self.assertRaises(ValidationError):
            validate_phone_number("not-a-phone")


class CustomUserModelTests(TestCase):
    def test_create_customer_creates_customer_profile(self):
        user = CustomUser.objects.create_user(
            phone_number="901112233",
            password="StrongPassword123!",
            full_name="Azizbek Karimov",
        )
        self.assertEqual(user.phone_number, "+998901112233")
        self.assertEqual(user.role, UserRole.CUSTOMER)
        self.assertFalse(user.is_staff)
        self.assertTrue(user.check_password("StrongPassword123!"))
        self.assertTrue(CustomerProfile.objects.filter(user=user).exists())
        self.assertFalse(CourierProfile.objects.filter(user=user).exists())

    def test_create_courier_creates_courier_profile(self):
        courier = CustomUser.objects.create_user(
            phone_number="+998935554433",
            password="StrongPassword123!",
            full_name="Sardor Toshmatov",
            role=UserRole.COURIER,
        )
        self.assertTrue(courier.is_courier)
        self.assertFalse(courier.is_staff)
        self.assertTrue(CourierProfile.objects.filter(user=courier).exists())

    def test_create_superuser_sets_superadmin_and_staff(self):
        admin = CustomUser.objects.create_superuser(
            phone_number="+998998887766",
            password="SuperSecretPassword123!",
            full_name="Root Admin",
        )
        self.assertEqual(admin.role, UserRole.SUPERADMIN)
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)
        self.assertTrue(admin.is_admin_role)
