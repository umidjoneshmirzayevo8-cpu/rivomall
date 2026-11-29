"""Admin-driven courier Telegram OTP onboarding endpoints."""
import hmac
import secrets
import uuid

from django.core.cache import cache
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.services import send_telegram_message

from .models import CustomUser, UserRole
from .permissions import IsAdminRole
from .telegram_register import (
    MAX_OTP_ATTEMPTS,
    RegisterSendCodeSerializer,
    RegisterVerifyCodeSerializer,
    _get_bot_username,
    _resolve_telegram_id,
)

COURIER_OTP_TTL = 300
COURIER_VERIFIED_TTL = 900


def courier_otp_key(challenge_id: str) -> str:
    return f"courier_otp:{challenge_id}"


def courier_verified_key(verification_token: str) -> str:
    return f"courier_verified:{verification_token}"


class AdminCourierSendCodeView(APIView):
    """Send a 6-digit Telegram OTP to verify a prospective courier's Telegram account."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        tags=["Admin - Couriers"],
        summary="Send 6-digit Telegram verification code for courier creation",
        request=RegisterSendCodeSerializer,
        responses={200: OpenApiResponse(description="6-digit code sent to courier Telegram")},
    )
    def post(self, request):
        serializer = RegisterSendCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = serializer.validated_data["telegram_username"]
        bot_username = _get_bot_username()

        tg_id = _resolve_telegram_id(username)
        if not tg_id:
            return Response(
                {
                    "detail": (
                        f"@{username} hisobi topilmadi. Kuryer avval Telegram’da "
                        f"@{bot_username} botiga kirib /start bosishi kerak."
                    ),
                    "bot_username": bot_username,
                    "bot_url": f"https://t.me/{bot_username}",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        existing_user = CustomUser.objects.filter(telegram_id=tg_id).first()
        if existing_user is not None:
            if existing_user.role in (UserRole.ADMIN, UserRole.SUPERADMIN):
                return Response(
                    {
                        "detail": (
                            f"@{username} Telegram hisobi administratorga biriktirilgan."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if existing_user.role == UserRole.COURIER:
                return Response(
                    {
                        "detail": (
                            f"@{username} Telegram hisobi allaqachon kuryer sifatida ro‘yxatdan o‘tgan."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        code = f"{secrets.randbelow(900000) + 100000}"
        message = (
            "🚚 <b>RivoMall — Kuryer hisobini tasdiqlash</b>\n\n"
            "Administrator siz uchun kuryer akkaunti ochmoqda.\n"
            f"Tasdiqlash kodi: <code>{code}</code>\n"
            "⏳ Kod 5 daqiqa amal qiladi. Uni administratorga taqdim eting."
        )
        ok, _ = send_telegram_message(tg_id, message)
        if not ok:
            return Response(
                {
                    "detail": (
                        f"@{username} ga kod yuborib bo‘lmadi. "
                        f"Kuryer @{bot_username} botini bloklamaganini tekshiring."
                    ),
                    "bot_username": bot_username,
                    "bot_url": f"https://t.me/{bot_username}",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        challenge_id = str(uuid.uuid4())
        cache.set(
            courier_otp_key(challenge_id),
            {
                "code": code,
                "telegram_id": tg_id,
                "telegram_username": username,
                "attempts": 0,
            },
            timeout=COURIER_OTP_TTL,
        )
        return Response(
            {
                "challenge_id": challenge_id,
                "telegram_username": username,
                "expires_in": COURIER_OTP_TTL,
                "detail": f"6 xonali tasdiqlash kodi @{username} ga yuborildi.",
            },
            status=status.HTTP_200_OK,
        )


class AdminCourierVerifyCodeView(APIView):
    """Verify the 6-digit Telegram OTP during admin courier account creation."""

    permission_classes = (IsAdminRole,)

    @extend_schema(
        tags=["Admin - Couriers"],
        summary="Verify courier 6-digit Telegram OTP",
        request=RegisterVerifyCodeSerializer,
        responses={200: OpenApiResponse(description="Courier Telegram verified")},
    )
    def post(self, request):
        serializer = RegisterVerifyCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        challenge_id = str(serializer.validated_data["challenge_id"])
        code = serializer.validated_data["code"]
        key = courier_otp_key(challenge_id)
        entry = cache.get(key)

        if not entry:
            return Response(
                {"detail": "Kod muddati tugagan yoki topilmadi. Qaytadan kod yuboring."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        attempts = int(entry.get("attempts", 0)) + 1
        if attempts > MAX_OTP_ATTEMPTS:
            cache.delete(key)
            return Response(
                {"detail": "Juda ko‘p noto‘g‘ri urinish. Yangi kod yuboring."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if not hmac.compare_digest(str(entry.get("code", "")), code):
            entry["attempts"] = attempts
            cache.set(key, entry, timeout=COURIER_OTP_TTL)
            return Response(
                {"detail": "Tasdiqlash kodi noto‘g‘ri."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cache.delete(key)
        verification_token = str(uuid.uuid4())
        cache.set(
            courier_verified_key(verification_token),
            {
                "telegram_id": entry["telegram_id"],
                "telegram_username": entry["telegram_username"],
            },
            timeout=COURIER_VERIFIED_TTL,
        )
        existing_customer = CustomUser.objects.filter(
            telegram_id=entry["telegram_id"], role=UserRole.CUSTOMER
        ).first()
        existing_user_data = (
            {
                "full_name": existing_customer.full_name,
                "phone_number": existing_customer.phone_number or "",
                "username": existing_customer.username or "",
            }
            if existing_customer
            else None
        )
        return Response(
            {
                "verification_token": verification_token,
                "telegram_id": entry["telegram_id"],
                "telegram_username": entry["telegram_username"],
                "existing_user": existing_user_data,
                "expires_in": COURIER_VERIFIED_TTL,
                "detail": "Kuryer Telegram hisobi tasdiqlandi. Endi ma’lumotlarni kiriting.",
            },
            status=status.HTTP_200_OK,
        )
