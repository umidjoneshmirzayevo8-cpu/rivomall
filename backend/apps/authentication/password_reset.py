"""Telegram-username 6-digit OTP password reset views."""
import hmac
import secrets
import uuid

from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.services import send_telegram_message

from .models import CustomUser, UserRole
from .serializers import UserSerializer, issue_jwt_tokens_for_user
from .telegram_register import (
    MAX_OTP_ATTEMPTS,
    REG_OTP_TTL,
    _get_bot_username,
    _normalize_tg_username,
)


def _reset_otp_key(challenge_id: str) -> str:
    return f"pwd_reset_otp:{challenge_id}"


class PasswordResetSendCodeSerializer(serializers.Serializer):
    telegram_username = serializers.CharField(max_length=100)

    def validate_telegram_username(self, value: str) -> str:
        clean = _normalize_tg_username(value)
        if not clean or len(clean) < 5 or not clean.replace("_", "").isalnum():
            raise serializers.ValidationError(
                "To‘g‘ri Telegram username kiriting (masalan: @username)."
            )
        return clean


class PasswordResetConfirmSerializer(serializers.Serializer):
    challenge_id = serializers.UUIDField()
    code = serializers.RegexField(regex=r"^\d{6}$")
    new_password = serializers.CharField(write_only=True, min_length=8)
    new_password_confirm = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs: dict) -> dict:
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError(
                {"new_password_confirm": "Parollar bir-biriga mos emas."}
            )
        validate_password(attrs["new_password"])
        return attrs


class PasswordResetSendCodeView(APIView):
    """Send a 6-digit OTP to a registered user's Telegram username for password reset."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Send 6-digit password reset OTP via Telegram",
        request=PasswordResetSendCodeSerializer,
        responses={200: OpenApiResponse(description="6-digit reset code sent via Telegram")},
    )
    def post(self, request):
        serializer = PasswordResetSendCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = serializer.validated_data["telegram_username"]
        bot_username = _get_bot_username()

        user = CustomUser.objects.filter(
            telegram_username__iexact=username,
            telegram_id__isnull=False,
            role=UserRole.CUSTOMER,
            is_active=True,
        ).first()
        if not user:
            return Response(
                {
                    "detail": (
                        f"@{username} Telegram username bilan ro‘yxatdan o‘tgan "
                        "faol hisob topilmadi."
                    )
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        code = f"{secrets.randbelow(900000) + 100000}"
        message = (
            "🔐 <b>RivoMall — Parolni tiklash</b>\n\n"
            f"Tasdiqlash kodi: <code>{code}</code>\n"
            "⏳ Kod 5 daqiqa amal qiladi."
        )
        ok, _ = send_telegram_message(user.telegram_id, message)
        if not ok:
            return Response(
                {
                    "detail": (
                        f"@{username} ga kod yuborib bo‘lmadi. "
                        f"@{bot_username} botini bloklamaganingizni tekshiring."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        challenge_id = str(uuid.uuid4())
        cache.set(
            _reset_otp_key(challenge_id),
            {
                "code": code,
                "user_id": user.id,
                "telegram_username": user.telegram_username or username,
                "attempts": 0,
            },
            timeout=REG_OTP_TTL,
        )
        return Response(
            {
                "challenge_id": challenge_id,
                "telegram_username": user.telegram_username or username,
                "expires_in": REG_OTP_TTL,
                "detail": f"6 xonali kod Telegram (@{user.telegram_username or username}) ga yuborildi.",
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    """Verify the 6-digit Telegram OTP, set new password, and log the user in."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Verify Telegram OTP, reset password, and return JWT tokens",
        request=PasswordResetConfirmSerializer,
        responses={200: UserSerializer},
    )
    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        challenge_id = str(serializer.validated_data["challenge_id"])
        code = serializer.validated_data["code"]
        key = _reset_otp_key(challenge_id)
        entry = cache.get(key)

        if not entry:
            return Response(
                {"detail": "Kod muddati tugagan yoki topilmadi. Qaytadan kod so‘rang."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        attempts = int(entry.get("attempts", 0)) + 1
        if attempts > MAX_OTP_ATTEMPTS:
            cache.delete(key)
            return Response(
                {"detail": "Juda ko‘p noto‘g‘ri urinish. Yangi kod so‘rang."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if not hmac.compare_digest(str(entry.get("code", "")), code):
            entry["attempts"] = attempts
            cache.set(key, entry, timeout=REG_OTP_TTL)
            return Response(
                {"detail": "Tasdiqlash kodi noto‘g‘ri."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = CustomUser.objects.filter(id=entry["user_id"], is_active=True).first()
        if not user:
            cache.delete(key)
            return Response(
                {"detail": "Foydalanuvchi topilmadi yoki faol emas."},
                status=status.HTTP_404_NOT_FOUND,
            )

        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        cache.delete(key)

        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user, context={"request": request}).data,
                **tokens,
            },
            status=status.HTTP_200_OK,
        )
