"""Two-step credential + Telegram OTP authentication gate for Operator and Courier panels."""
import hmac
import secrets
import uuid

from django.core.cache import cache
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.services import send_telegram_message

from .models import CustomUser, UserRole
from .serializers import (
    CustomTokenObtainPairSerializer,
    UserSerializer,
    issue_jwt_tokens_for_user,
)

OTP_TTL_SECONDS = 300
MAX_OTP_ATTEMPTS = 5


def staff_gate_otp_key(role: str, challenge_id: str) -> str:
    return f"staff_gate_otp:{role.lower()}:{challenge_id}"


class StaffGateCredentialsSerializer(serializers.Serializer):
    """Step 1 payload: login (username or phone) and password."""

    login = serializers.CharField(help_text="Telefon raqami yoki login (username)")
    password = serializers.CharField(write_only=True)


class StaffGateVerifyCodeSerializer(serializers.Serializer):
    """Step 2 payload: challenge_id and 6-digit Telegram OTP code."""

    challenge_id = serializers.UUIDField()
    code = serializers.RegexField(regex=r"^\d{6}$")


class BaseStaffGateRequestCodeView(APIView):
    """Verify login/password for a specific staff role and send a 6-digit OTP to their Telegram."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    target_role: str = ""
    panel_title: str = ""
    role_mismatch_detail: str = ""

    def post(self, request):
        serializer = StaffGateCredentialsSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token_serializer = CustomTokenObtainPairSerializer(
            data={
                "phone_number": serializer.validated_data["login"],
                "password": serializer.validated_data["password"],
            },
            context={"request": request, "preferred_role": self.target_role},
        )
        token_serializer.is_valid(raise_exception=True)
        user = token_serializer.user

        if user.role != self.target_role:
            return Response(
                {"detail": self.role_mismatch_detail},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not user.telegram_id:
            return Response(
                {
                    "detail": (
                        "Ushbu hisobga Telegram bot ulanmagan. "
                        "Administratorga murojaat qiling."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        code = f"{secrets.randbelow(900000) + 100000}"
        challenge_id = str(uuid.uuid4())
        message = (
            f"🔐 <b>{self.panel_title}</b>\n\n"
            f"👤 Xodim: <b>{user.full_name}</b>\n"
            f"Kirish uchun tasdiqlash kodi: <code>{code}</code>\n"
            "⏳ Kod 5 daqiqa amal qiladi."
        )
        ok, _ = send_telegram_message(user.telegram_id, message)
        if not ok:
            return Response(
                {
                    "detail": (
                        "Telegram bot orqali tasdiqlash kodi yuborib bo‘lmadi. "
                        "Botni bloklamaganingizni tekshiring."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        cache.set(
            staff_gate_otp_key(self.target_role, challenge_id),
            {
                "code": code,
                "user_id": str(user.id),
                "role": self.target_role,
                "attempts": 0,
            },
            timeout=OTP_TTL_SECONDS,
        )
        return Response(
            {
                "challenge_id": challenge_id,
                "expires_in": OTP_TTL_SECONDS,
                "telegram_username": user.telegram_username or "",
                "detail": "6 xonali tasdiqlash kodi Telegramingizga yuborildi.",
            },
            status=status.HTTP_200_OK,
        )


class BaseStaffGateVerifyCodeView(APIView):
    """Verify the 6-digit Telegram OTP and issue JWT tokens for the matched staff user."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    target_role: str = ""

    def post(self, request):
        serializer = StaffGateVerifyCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        challenge_id = str(serializer.validated_data["challenge_id"])
        code = serializer.validated_data["code"]
        key = staff_gate_otp_key(self.target_role, challenge_id)
        entry = cache.get(key)

        if not entry or entry.get("role") != self.target_role:
            return Response(
                {"detail": "Kod muddati tugagan yoki topilmadi. Qaytadan kiring."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        attempts = int(entry.get("attempts", 0)) + 1
        if attempts > MAX_OTP_ATTEMPTS:
            cache.delete(key)
            return Response(
                {"detail": "Juda ko‘p noto‘g‘ri urinish. Qaytadan login va parol kiriting."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if not hmac.compare_digest(str(entry.get("code", "")), code):
            entry["attempts"] = attempts
            cache.set(key, entry, timeout=OTP_TTL_SECONDS)
            return Response(
                {"detail": "Tasdiqlash kodi noto‘g‘ri."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = CustomUser.objects.filter(
            id=entry.get("user_id"),
            role=self.target_role,
            is_active=True,
        ).first()
        cache.delete(key)

        if not user:
            return Response(
                {"detail": "Hisob topilmadi yoki faol emas."},
                status=status.HTTP_403_FORBIDDEN,
            )

        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                **tokens,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


@extend_schema(
    tags=["Authentication"],
    summary="Operator Step 1: validate credentials & send Telegram OTP",
    request=StaffGateCredentialsSerializer,
    responses={200: OpenApiResponse(description="OTP sent to operator Telegram")},
)
class OperatorGateRequestCodeView(BaseStaffGateRequestCodeView):
    """Authenticate operator credentials and send 6-digit OTP to their Telegram."""

    target_role = UserRole.OPERATOR
    panel_title = "RivoMall Operator Paneli"
    role_mismatch_detail = (
        "Ushbu hisob operator sifatida ro‘yxatdan o‘tmagan. "
        "Faqat operator login va paroli qabul qilinadi."
    )


@extend_schema(
    tags=["Authentication"],
    summary="Operator Step 2: verify Telegram OTP & issue JWT",
    request=StaffGateVerifyCodeSerializer,
    responses={200: OpenApiResponse(description="JWT tokens and operator user")},
)
class OperatorGateVerifyCodeView(BaseStaffGateVerifyCodeView):
    """Verify operator Telegram OTP and return JWT session."""

    target_role = UserRole.OPERATOR


@extend_schema(
    tags=["Authentication"],
    summary="Courier Step 1: validate credentials & send Telegram OTP",
    request=StaffGateCredentialsSerializer,
    responses={200: OpenApiResponse(description="OTP sent to courier Telegram")},
)
class CourierGateRequestCodeView(BaseStaffGateRequestCodeView):
    """Authenticate courier credentials and send 6-digit OTP to their Telegram."""

    target_role = UserRole.COURIER
    panel_title = "RivoMall Kuryer Paneli"
    role_mismatch_detail = (
        "Ushbu hisob kuryer sifatida ro‘yxatdan o‘tmagan. "
        "Faqat kuryer login va paroli qabul qilinadi."
    )


@extend_schema(
    tags=["Authentication"],
    summary="Courier Step 2: verify Telegram OTP & issue JWT",
    request=StaffGateVerifyCodeSerializer,
    responses={200: OpenApiResponse(description="JWT tokens and courier user")},
)
class CourierGateVerifyCodeView(BaseStaffGateVerifyCodeView):
    """Verify courier Telegram OTP and return JWT session."""

    target_role = UserRole.COURIER


@extend_schema(
    tags=["Authentication"],
    summary="Targetolog Step 1: validate credentials & send Telegram OTP",
    request=StaffGateCredentialsSerializer,
    responses={200: OpenApiResponse(description="OTP sent to targetolog Telegram")},
)
class TargetologGateRequestCodeView(BaseStaffGateRequestCodeView):
    """Authenticate targetolog credentials and send 6-digit OTP to their Telegram."""

    target_role = UserRole.TARGETOLOG
    panel_title = "RivoMall Targetolog Paneli"
    role_mismatch_detail = (
        "Ushbu hisob targetolog sifatida ro‘yxatdan o‘tmagan. "
        "Faqat targetolog login va paroli qabul qilinadi."
    )


@extend_schema(
    tags=["Authentication"],
    summary="Targetolog Step 2: verify Telegram OTP & issue JWT",
    request=StaffGateVerifyCodeSerializer,
    responses={200: OpenApiResponse(description="JWT tokens and targetolog user")},
)
class TargetologGateVerifyCodeView(BaseStaffGateVerifyCodeView):
    """Verify targetolog Telegram OTP and return JWT session."""

    target_role = UserRole.TARGETOLOG
