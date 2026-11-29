"""Two-step Telegram OTP + credential gate for the RivoMall admin panel."""
import hmac
import secrets
import uuid

from django.conf import settings
from django.core.cache import cache
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.services import send_telegram_message
from apps.settings_app.models import StoreSetting

from .models import CustomUser, UserRole
from .serializers import CustomTokenObtainPairSerializer

OTP_TTL_SECONDS = 300
GATE_TOKEN_TTL_SECONDS = 600
MAX_OTP_ATTEMPTS = 5


def _otp_cache_key(challenge_id: str) -> str:
    return f"admin_gate_otp:{challenge_id}"


def _gate_cache_key(gate_token: str) -> str:
    return f"admin_gate_verified:{gate_token}"


def _collect_admin_chat_ids() -> list[str]:
    """Collect unique Telegram chat IDs configured for store admins."""
    chat_ids: list[str] = []
    seen: set[str] = set()

    store_setting = StoreSetting.get_solo()
    primary_chat = (
        store_setting.telegram_admin_chat_id
        or getattr(settings, "TELEGRAM_ADMIN_CHAT_ID", "")
    ).strip()
    if primary_chat:
        seen.add(primary_chat)
        chat_ids.append(primary_chat)

    admin_users = CustomUser.objects.filter(
        role__in=[UserRole.ADMIN, UserRole.SUPERADMIN],
        is_active=True,
        telegram_id__isnull=False,
    )
    for admin_user in admin_users:
        chat_str = str(admin_user.telegram_id).strip()
        if chat_str and chat_str not in seen:
            seen.add(chat_str)
            chat_ids.append(chat_str)

    return chat_ids


class AdminGateVerifyCodeSerializer(serializers.Serializer):
    challenge_id = serializers.UUIDField()
    code = serializers.RegexField(regex=r"^\d{6}$")


class AdminGateLoginSerializer(serializers.Serializer):
    gate_token = serializers.UUIDField()
    # Accept either a phone number (+998...) or a plain username (e.g. RivoMalluz)
    login = serializers.CharField(help_text="Telefon raqami yoki login (username)")
    password = serializers.CharField(write_only=True)


class AdminGateSendCodeView(APIView):
    """Generate a 6-digit OTP and send it to the admin via Telegram bot."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Send 6-digit admin gate code via Telegram bot",
        responses={200: OpenApiResponse(description="OTP sent to admin Telegram")},
    )
    def post(self, request):
        chat_ids = _collect_admin_chat_ids()
        if not chat_ids:
            return Response(
                {"detail": "Admin Telegram chat ID sozlanmagan."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        code = f"{secrets.randbelow(900000) + 100000}"
        challenge_id = str(uuid.uuid4())
        message = (
            "🔐 <b>RivoMall Admin Panel</b>\n\n"
            f"Kirish uchun tasdiqlash kodi: <code>{code}</code>\n"
            "⏳ Kod 5 daqiqa amal qiladi."
        )

        sent_any = False
        for chat_id in chat_ids:
            ok, _ = send_telegram_message(chat_id, message)
            if ok:
                sent_any = True

        if not sent_any:
            return Response(
                {
                    "detail": (
                        "Telegram bot orqali kod yuborib bo‘lmadi. "
                        "Bot token va admin chat ID sozlamalarini tekshiring."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        cache.set(
            _otp_cache_key(challenge_id),
            {"code": code, "attempts": 0},
            timeout=OTP_TTL_SECONDS,
        )
        return Response(
            {
                "challenge_id": challenge_id,
                "expires_in": OTP_TTL_SECONDS,
                "detail": "6 xonali tasdiqlash kodi Telegram botga yuborildi.",
            },
            status=status.HTTP_200_OK,
        )


class AdminGateVerifyCodeView(APIView):
    """Verify the 6-digit Telegram OTP and issue a short-lived gate token."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Verify 6-digit admin gate OTP",
        request=AdminGateVerifyCodeSerializer,
        responses={200: OpenApiResponse(description="Gate token issued")},
    )
    def post(self, request):
        serializer = AdminGateVerifyCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        challenge_id = str(serializer.validated_data["challenge_id"])
        code = serializer.validated_data["code"]
        key = _otp_cache_key(challenge_id)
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
                {"detail": "Juda ko‘p noto‘g‘ri urinish. Yangi kod so‘rang."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if not hmac.compare_digest(str(entry.get("code", "")), code):
            entry["attempts"] = attempts
            cache.set(key, entry, timeout=OTP_TTL_SECONDS)
            return Response(
                {"detail": "Tasdiqlash kodi noto‘g‘ri."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cache.delete(key)
        gate_token = str(uuid.uuid4())
        cache.set(_gate_cache_key(gate_token), True, timeout=GATE_TOKEN_TTL_SECONDS)
        return Response(
            {
                "gate_token": gate_token,
                "expires_in": GATE_TOKEN_TTL_SECONDS,
                "detail": "Kod tasdiqlandi. Endi login va parolni kiriting.",
            },
            status=status.HTTP_200_OK,
        )


class AdminGateLoginView(APIView):
    """Authenticate an admin user only after Telegram OTP gate verification."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Admin login after Telegram OTP verification",
        request=AdminGateLoginSerializer,
        responses={200: OpenApiResponse(description="JWT tokens and admin user")},
    )
    def post(self, request):
        serializer = AdminGateLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        gate_token = str(serializer.validated_data["gate_token"])
        gate_key = _gate_cache_key(gate_token)
        if not cache.get(gate_key):
            return Response(
                {"detail": "Avval Telegram botdan kelgan 6 xonali kodni tasdiqlang."},
                status=status.HTTP_403_FORBIDDEN,
            )

        token_serializer = CustomTokenObtainPairSerializer(
            data={
                "phone_number": serializer.validated_data["login"],
                "password": serializer.validated_data["password"],
            },
            context={"request": request},
        )
        token_serializer.is_valid(raise_exception=True)
        user = token_serializer.user

        if user.role not in (UserRole.ADMIN, UserRole.SUPERADMIN):
            return Response(
                {"detail": "Ushbu hisobda admin paneliga kirish ruxsati yo‘q."},
                status=status.HTTP_403_FORBIDDEN,
            )

        cache.delete(gate_key)
        return Response(token_serializer.validated_data, status=status.HTTP_200_OK)
