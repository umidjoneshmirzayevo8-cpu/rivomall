"""Telegram-username OTP verification and registration views."""
import hmac
import json
import logging
import secrets
import uuid
from urllib.error import URLError
from urllib.request import urlopen

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.db import transaction
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.services import send_telegram_message

from .models import CustomUser, TelegramContact, UserRole
from .permissions import IsBotService
from .serializers import UserSerializer, issue_jwt_tokens_for_user

logger = logging.getLogger(__name__)

REG_OTP_TTL = 300
REG_VERIFIED_TTL = 600
MAX_OTP_ATTEMPTS = 5
BOT_USERNAME_CACHE_KEY = "rivomall_telegram_bot_username"


def _reg_otp_key(challenge_id: str) -> str:
    return f"reg_otp:{challenge_id}"


def _reg_verified_key(verification_token: str) -> str:
    return f"reg_verified:{verification_token}"


def _normalize_tg_username(raw: str) -> str:
    return raw.strip().lstrip("@").strip()


def _get_bot_username() -> str:
    """Fetch and cache the configured Telegram bot's username."""
    cached = cache.get(BOT_USERNAME_CACHE_KEY)
    if cached:
        return cached
    bot_token = getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip()
    if not bot_token:
        return "rivomal_bot"
    try:
        with urlopen(f"https://api.telegram.org/bot{bot_token}/getMe", timeout=4) as resp:  # noqa: S310
            data = json.loads(resp.read().decode("utf-8"))
            uname = data.get("result", {}).get("username")
            if uname:
                cache.set(BOT_USERNAME_CACHE_KEY, uname, timeout=3600)
                return uname
    except (URLError, TimeoutError, OSError, ValueError) as exc:
        logger.debug("Failed to fetch bot username: %s", exc)
    return "rivomal_bot"


def _sync_updates_from_telegram() -> None:
    """Scan recent unconfirmed bot updates (when polling is inactive) into TelegramContact."""
    bot_token = getattr(settings, "TELEGRAM_BOT_TOKEN", "").strip()
    if not bot_token:
        return
    try:
        with urlopen(
            f"https://api.telegram.org/bot{bot_token}/getUpdates?limit=100",
            timeout=5,
        ) as resp:  # noqa: S310
            data = json.loads(resp.read().decode("utf-8"))
    except (URLError, TimeoutError, OSError, ValueError) as exc:
        logger.debug("Telegram getUpdates skipped: %s", exc)
        return

    if not data.get("ok"):
        return

    for item in data.get("result", []):
        sender = (
            (item.get("message") or {}).get("from")
            or (item.get("edited_message") or {}).get("from")
            or (item.get("callback_query") or {}).get("from")
            or (item.get("my_chat_member") or {}).get("from")
        )
        if not sender or sender.get("is_bot"):
            continue
        tg_id = sender.get("id")
        tg_username = _normalize_tg_username(sender.get("username") or "")
        if not tg_id or not tg_username:
            continue
        full_name = f"{sender.get('first_name') or ''} {sender.get('last_name') or ''}".strip()
        TelegramContact.objects.update_or_create(
            telegram_id=tg_id,
            defaults={"telegram_username": tg_username, "full_name": full_name[:150]},
        )


def _resolve_telegram_id(username: str) -> int | None:
    """Resolve a Telegram @username to its numeric chat ID."""
    clean = _normalize_tg_username(username)
    if not clean:
        return None

    user = CustomUser.objects.filter(
        telegram_username__iexact=clean, telegram_id__isnull=False
    ).first()
    if user:
        return user.telegram_id

    contact = TelegramContact.objects.filter(telegram_username__iexact=clean).first()
    if contact:
        return contact.telegram_id

    _sync_updates_from_telegram()
    contact = TelegramContact.objects.filter(telegram_username__iexact=clean).first()
    return contact.telegram_id if contact else None


class RegisterSendCodeSerializer(serializers.Serializer):
    telegram_username = serializers.CharField(max_length=100)

    def validate_telegram_username(self, value: str) -> str:
        clean = _normalize_tg_username(value)
        if not clean or len(clean) < 5 or not clean.replace("_", "").isalnum():
            raise serializers.ValidationError(
                "To‘g‘ri Telegram username kiriting (masalan: @username)."
            )
        return clean


class RegisterVerifyCodeSerializer(serializers.Serializer):
    challenge_id = serializers.UUIDField()
    code = serializers.RegexField(regex=r"^\d{6}$")


class RegisterCompleteSerializer(serializers.Serializer):
    verification_token = serializers.UUIDField()
    full_name = serializers.CharField(min_length=2, max_length=150)
    password = serializers.CharField(write_only=True, min_length=8)
    password_confirm = serializers.CharField(write_only=True, min_length=8)

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Ism-familiyangizni kiriting.")
        return cleaned

    def validate(self, attrs: dict) -> dict:
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError(
                {"password_confirm": "Parollar bir-biriga mos emas."}
            )
        validate_password(attrs["password"])
        return attrs


class BotContactSyncSerializer(serializers.Serializer):
    telegram_id = serializers.IntegerField()
    telegram_username = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    full_name = serializers.CharField(
        max_length=150, required=False, allow_blank=True, default=""
    )


class BotContactSyncView(APIView):
    """Internal endpoint for the Telegram bot to record username <-> telegram_id."""

    authentication_classes = ()
    permission_classes = (IsBotService,)

    @extend_schema(
        tags=["Telegram Bot Integration"],
        summary="Record Telegram user contact for registration OTP lookup",
        request=BotContactSyncSerializer,
        responses={200: OpenApiResponse(description="Contact recorded")},
    )
    def post(self, request):
        serializer = BotContactSyncSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        tg_id = serializer.validated_data["telegram_id"]
        tg_username = _normalize_tg_username(
            serializer.validated_data.get("telegram_username", "")
        )
        full_name = serializer.validated_data.get("full_name", "").strip()[:150]

        TelegramContact.objects.update_or_create(
            telegram_id=tg_id,
            defaults={"telegram_username": tg_username, "full_name": full_name},
        )
        if tg_username:
            CustomUser.objects.filter(telegram_id=tg_id).exclude(
                telegram_username=tg_username
            ).update(telegram_username=tg_username)
        return Response({"ok": True}, status=status.HTTP_200_OK)


class RegisterSendCodeView(APIView):
    """Send a 6-digit OTP to a customer's Telegram username."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Send 6-digit registration OTP to Telegram username",
        request=RegisterSendCodeSerializer,
        responses={200: OpenApiResponse(description="6-digit code sent via Telegram")},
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
                        f"@{username} hisobi topilmadi. Avval Telegram’da "
                        f"@{bot_username} botiga kirib /start bosing, so‘ngra qayta urinib ko‘ring."
                    ),
                    "bot_username": bot_username,
                    "bot_url": f"https://t.me/{bot_username}",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if CustomUser.objects.filter(
            telegram_id=tg_id, role=UserRole.CUSTOMER
        ).exists():
            return Response(
                {
                    "detail": (
                        f"@{username} Telegram hisobi bilan mijoz akkaunti allaqachon ochilgan. "
                        "Kirish sahifasidan kiring yoki 'Parolni unutdim' orqali parolni yangilang."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        code = f"{secrets.randbelow(900000) + 100000}"
        message = (
            "🔐 <b>RivoMall — Ro‘yxatdan o‘tish</b>\n\n"
            f"Tasdiqlash kodi: <code>{code}</code>\n"
            "⏳ Kod 5 daqiqa amal qiladi."
        )
        ok, _ = send_telegram_message(tg_id, message)
        if not ok:
            return Response(
                {
                    "detail": (
                        f"@{username} ga kod yuborib bo‘lmadi. "
                        f"@{bot_username} botini bloklamaganingizni tekshiring."
                    ),
                    "bot_username": bot_username,
                    "bot_url": f"https://t.me/{bot_username}",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        challenge_id = str(uuid.uuid4())
        cache.set(
            _reg_otp_key(challenge_id),
            {
                "code": code,
                "telegram_id": tg_id,
                "telegram_username": username,
                "attempts": 0,
            },
            timeout=REG_OTP_TTL,
        )
        return Response(
            {
                "challenge_id": challenge_id,
                "telegram_username": username,
                "expires_in": REG_OTP_TTL,
                "detail": f"6 xonali kod Telegram (@{username}) ga yuborildi.",
            },
            status=status.HTTP_200_OK,
        )


class RegisterVerifyCodeView(APIView):
    """Verify the 6-digit Telegram OTP during customer registration."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Verify 6-digit Telegram registration OTP",
        request=RegisterVerifyCodeSerializer,
        responses={200: OpenApiResponse(description="Telegram verified")},
    )
    def post(self, request):
        serializer = RegisterVerifyCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        challenge_id = str(serializer.validated_data["challenge_id"])
        code = serializer.validated_data["code"]
        key = _reg_otp_key(challenge_id)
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

        cache.delete(key)
        verification_token = str(uuid.uuid4())
        cache.set(
            _reg_verified_key(verification_token),
            {
                "telegram_id": entry["telegram_id"],
                "telegram_username": entry["telegram_username"],
            },
            timeout=REG_VERIFIED_TTL,
        )
        return Response(
            {
                "verification_token": verification_token,
                "telegram_username": entry["telegram_username"],
                "expires_in": REG_VERIFIED_TTL,
                "detail": "Telegram hisobingiz muvaffaqiyatli ulandi.",
            },
            status=status.HTTP_200_OK,
        )


class RegisterCompleteView(APIView):
    """Create customer account with verified Telegram + name/phone/password (no address)."""

    permission_classes = (AllowAny,)
    throttle_scope = "auth"

    @extend_schema(
        tags=["Authentication"],
        summary="Complete Telegram-verified customer registration",
        request=RegisterCompleteSerializer,
        responses={201: UserSerializer},
    )
    def post(self, request):
        serializer = RegisterCompleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        v_token = str(serializer.validated_data["verification_token"])
        v_key = _reg_verified_key(v_token)
        verified = cache.get(v_key)
        if not verified:
            return Response(
                {"detail": "Telegram tasdiqlash muddati tugagan. Qaytadan tasdiqlang."},
                status=status.HTTP_403_FORBIDDEN,
            )

        tg_id = verified["telegram_id"]
        tg_username = verified["telegram_username"]
        if CustomUser.objects.filter(
            telegram_id=tg_id, role=UserRole.CUSTOMER
        ).exists():
            return Response(
                {
                    "detail": (
                        "Ushbu Telegram hisobi bilan mijoz akkaunti allaqachon ochilgan. "
                        "Kirish sahifasidan 'Parolni unutdim' orqali parolni yangilashingiz mumkin."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            user = CustomUser.objects.create_user(
                phone_number=None,
                full_name=serializer.validated_data["full_name"],
                password=serializer.validated_data["password"],
                role=UserRole.CUSTOMER,
                telegram_id=tg_id,
                telegram_username=tg_username,
            )
            user.refresh_from_db()

        cache.delete(v_key)
        tokens = issue_jwt_tokens_for_user(user)
        return Response(
            {
                "user": UserSerializer(user, context={"request": request}).data,
                **tokens,
            },
            status=status.HTTP_201_CREATED,
        )
