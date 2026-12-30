"""Role-based and service permissions for RivoMall."""
import hmac

from django.conf import settings
from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """Allow access only to active Admin or SuperAdmin users."""

    message = "Faqat administratorlar uchun ruxsat etilgan."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.is_admin_role
        )


class IsCourierRole(BasePermission):
    """Allow access only to active Courier users."""

    message = "Faqat kuryerlar uchun ruxsat etilgan."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.is_courier
        )


class IsOperatorRole(BasePermission):
    """Allow access only to active Operator users."""

    message = "Faqat operatorlar uchun ruxsat etilgan."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.is_operator
        )


class IsTargetologRole(BasePermission):
    """Allow access only to active Targetolog users."""

    message = "Faqat targetologlar uchun ruxsat etilgan."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.is_targetolog
        )


class IsAdminOrOperator(BasePermission):
    """Allow access to active Admin or Operator users."""

    message = "Faqat administrator yoki operatorlar uchun ruxsat etilgan."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.is_admin_role or user.is_operator)
        )


class IsCustomerRole(BasePermission):
    """Allow access only to active Customer users."""

    message = "Faqat mijozlar uchun ruxsat etilgan."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.is_customer
        )


class IsAdminOrCourier(BasePermission):
    """Allow access to active Admin or Courier users."""

    message = "Faqat administrator yoki kuryerlar uchun ruxsat etilgan."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.is_admin_role or user.is_courier)
        )


class IsOwnerOrAdmin(BasePermission):
    """Object-level permission checking ownership or Admin privileges."""

    def has_object_permission(self, request, view, obj) -> bool:
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        if user.is_admin_role:
            return True
        if obj == user:
            return True
        return getattr(obj, "user_id", None) == user.id


class IsBotService(BasePermission):
    """Authenticate internal Telegram Bot service requests using X-Bot-Secret."""

    message = "Bot xizmati autentifikatsiyasi muvaffaqiyatsiz."

    def has_permission(self, request, view) -> bool:
        expected_secret = getattr(settings, "BOT_API_SECRET", "")
        provided_secret = request.headers.get("X-Bot-Secret", "")
        if not expected_secret or not provided_secret:
            return False
        return hmac.compare_digest(expected_secret, provided_secret)
