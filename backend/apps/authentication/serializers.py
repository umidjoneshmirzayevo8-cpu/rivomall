"""Serializers for authentication, user profiles, and admin user management."""
import re

from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.common.validators import normalize_phone_number, validate_phone_number
from apps.notifications.services import send_telegram_message
from apps.orders.region_parser import normalize_canonical_region

def courier_verified_key(verification_token: str) -> str:
    return f"courier_verified:{verification_token}"


def operator_verified_key(verification_token: str) -> str:
    return f"operator_verified:{verification_token}"


def targetolog_verified_key(verification_token: str) -> str:
    return f"targetolog_verified:{verification_token}"

from .models import CourierProfile, CustomerProfile, CustomUser, UserRole


class CustomerProfileSerializer(serializers.ModelSerializer):
    """Serializer for customer delivery profile details."""

    class Meta:
        model = CustomerProfile
        fields = (
            "id",
            "default_address",
            "landmark",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")


class CourierProfileSerializer(serializers.ModelSerializer):
    """Serializer for courier metadata and availability."""

    class Meta:
        model = CourierProfile
        fields = (
            "id",
            "vehicle_type",
            "vehicle_number",
            "is_available",
            "last_active_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "last_active_at", "created_at", "updated_at")


class UserSerializer(serializers.ModelSerializer):
    """Unified user serializer returning role-specific profile data."""

    customer_profile = serializers.SerializerMethodField()
    courier_profile = serializers.SerializerMethodField()

    class Meta:
        model = CustomUser
        fields = (
            "id",
            "username",
            "phone_number",
            "email",
            "full_name",
            "role",
            "telegram_id",
            "telegram_username",
            "assigned_region",
            "assigned_campaigns",
            "campaign_list",
            "commission_percent",
            "avatar",
            "is_active",
            "date_joined",
            "customer_profile",
            "courier_profile",
        )
        read_only_fields = fields

    def get_customer_profile(self, obj: CustomUser) -> dict | None:
        if obj.is_customer and hasattr(obj, "customer_profile"):
            return CustomerProfileSerializer(obj.customer_profile).data
        return None

    def get_courier_profile(self, obj: CustomUser) -> dict | None:
        if obj.is_courier and hasattr(obj, "courier_profile"):
            return CourierProfileSerializer(obj.courier_profile).data
        return None


def issue_jwt_tokens_for_user(user: CustomUser) -> dict[str, str]:
    """Generate a JWT access/refresh pair with standard RivoMall claims."""
    refresh = RefreshToken.for_user(user)
    refresh["role"] = user.role
    refresh["full_name"] = user.full_name
    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
    }


class CustomerRegisterSerializer(serializers.Serializer):
    """Public registration endpoint creating strictly CUSTOMER accounts."""

    phone_number = serializers.CharField(max_length=20)
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    default_address = serializers.CharField(required=False, allow_blank=True, default="")
    password = serializers.CharField(write_only=True, min_length=8)
    password_confirm = serializers.CharField(write_only=True, min_length=8)

    def validate_phone_number(self, value: str) -> str:
        normalized = normalize_phone_number(value)
        validate_phone_number(normalized)
        if CustomUser.objects.filter(phone_number=normalized).exists():
            raise serializers.ValidationError(
                "Ushbu telefon raqami bilan allaqachon ro‘yxatdan o‘tilgan."
            )
        return normalized

    def validate_email(self, value: str | None) -> str | None:
        if not value:
            return None
        cleaned = value.strip().lower()
        if CustomUser.objects.filter(email=cleaned).exists():
            raise serializers.ValidationError(
                "Ushbu email manzili allaqachon band."
            )
        return cleaned

    def validate(self, attrs: dict) -> dict:
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError(
                {"password_confirm": "Parollar bir-biriga mos emas."}
            )
        validate_password(attrs["password"])
        return attrs

    @transaction.atomic
    def create(self, validated_data: dict) -> CustomUser:
        validated_data.pop("password_confirm")
        default_address = validated_data.pop("default_address", "")
        password = validated_data.pop("password")

        user = CustomUser.objects.create_user(
            role=UserRole.CUSTOMER,
            password=password,
            **validated_data,
        )
        if default_address and hasattr(user, "customer_profile"):
            user.customer_profile.default_address = default_address
            user.customer_profile.save(update_fields=["default_address", "updated_at"])
        user.refresh_from_db()
        return user


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """JWT login serializer normalizing phone_number and returning user payload."""

    @classmethod
    def get_token(cls, user: CustomUser):
        token = super().get_token(user)
        token["role"] = user.role
        token["full_name"] = user.full_name
        return token

    def validate(self, attrs: dict) -> dict:
        raw_identifier = (attrs.get(self.username_field) or "").strip()
        password = attrs.get("password") or ""

        # 1) Allow login via explicit account username/login
        preferred_role = self.context.get("preferred_role")
        user = (
            CustomUser.objects.filter(username__iexact=raw_identifier).first()
            if raw_identifier
            else None
        )

        # 2) Or via Telegram username (with or without leading @)
        if user is None and (
            raw_identifier.startswith("@")
            or any(ch.isalpha() for ch in raw_identifier)
        ):
            clean_uname = raw_identifier.lstrip("@").strip()
            tg_qs = CustomUser.objects.filter(telegram_username__iexact=clean_uname)
            if preferred_role:
                user = tg_qs.filter(role=preferred_role).first() or tg_qs.first()
            else:
                user = tg_qs.first()

        if user is not None:
            if not user.is_active or not user.check_password(password):
                raise serializers.ValidationError(
                    {"detail": "Login yoki parol noto‘g‘ri."}
                )
            self.user = user
            refresh = self.get_token(user)
            return {
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "user": UserSerializer(user, context=self.context).data,
            }

        if raw_identifier.startswith("@") or any(ch.isalpha() for ch in raw_identifier):
            raise serializers.ValidationError(
                {"detail": "Login yoki parol noto‘g‘ri."}
            )

        attrs[self.username_field] = normalize_phone_number(raw_identifier)
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user, context=self.context).data
        return data


class LogoutSerializer(serializers.Serializer):
    """Blacklist a refresh token upon logout."""

    refresh = serializers.CharField()

    def save(self, **kwargs) -> None:
        try:
            token = RefreshToken(self.validated_data["refresh"])
            token.blacklist()
        except TokenError as exc:
            raise serializers.ValidationError(
                {"refresh": "Token yaroqsiz yoki muddati tugagan."}
            ) from exc


class ProfileUpdateSerializer(serializers.Serializer):
    """Allow authenticated users to update their own profile fields safely."""

    full_name = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    avatar = serializers.ImageField(required=False, allow_null=True)

    # Customer profile fields
    default_address = serializers.CharField(required=False, allow_blank=True)
    landmark = serializers.CharField(max_length=255, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)

    # Courier profile fields
    vehicle_type = serializers.ChoiceField(
        choices=CourierProfile.VehicleType.choices, required=False
    )
    vehicle_number = serializers.CharField(max_length=30, required=False, allow_blank=True)
    is_available = serializers.BooleanField(required=False)

    def validate_email(self, value: str | None) -> str | None:
        if not value:
            return None
        cleaned = value.strip().lower()
        user = self.context["request"].user
        if CustomUser.objects.filter(email=cleaned).exclude(id=user.id).exists():
            raise serializers.ValidationError("Ushbu email manzili allaqachon band.")
        return cleaned

    @transaction.atomic
    def update(self, instance: CustomUser, validated_data: dict) -> CustomUser:
        user_fields = []
        for field in ("full_name", "email", "avatar"):
            if field in validated_data:
                setattr(instance, field, validated_data[field])
                user_fields.append(field)
        if user_fields:
            instance.save()

        if instance.is_customer:
            profile, _ = CustomerProfile.objects.get_or_create(user=instance)
            profile_updated = False
            for field in ("default_address", "landmark", "notes"):
                if field in validated_data:
                    setattr(profile, field, validated_data[field])
                    profile_updated = True
            if profile_updated:
                profile.save()

        if instance.is_courier:
            profile, _ = CourierProfile.objects.get_or_create(user=instance)
            profile_updated = False
            for field in ("vehicle_type", "vehicle_number", "is_available"):
                if field in validated_data:
                    setattr(profile, field, validated_data[field])
                    profile_updated = True
            if profile_updated:
                profile.save()

        instance.refresh_from_db()
        return instance


class ChangePasswordSerializer(serializers.Serializer):
    """Validate old password and update to a strong new password."""

    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    new_password_confirm = serializers.CharField(write_only=True, min_length=8)

    def validate_old_password(self, value: str) -> str:
        user = self.context["request"].user
        if user.has_usable_password() and not user.check_password(value):
            raise serializers.ValidationError("Joriy parol noto‘g‘ri.")
        return value

    def validate(self, attrs: dict) -> dict:
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError(
                {"new_password_confirm": "Yangi parollar bir-biriga mos emas."}
            )
        validate_password(attrs["new_password"], self.context["request"].user)
        return attrs

    def save(self, **kwargs) -> CustomUser:
        user = self.context["request"].user
        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])
        return user


class BotAuthSyncSerializer(serializers.Serializer):
    """Sync or register a Telegram Bot user with the unified RivoMall database."""

    phone_number = serializers.CharField(max_length=20)
    full_name = serializers.CharField(max_length=150)
    telegram_id = serializers.IntegerField(min_value=1)
    telegram_username = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    default_address = serializers.CharField(required=False, allow_blank=True, default="")
    landmark = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )

    def validate_phone_number(self, value: str) -> str:
        normalized = normalize_phone_number(value)
        validate_phone_number(normalized)
        return normalized

    @transaction.atomic
    def sync_user(self) -> tuple[CustomUser, bool]:
        data = self.validated_data
        phone = data["phone_number"]
        tg_id = data["telegram_id"]
        tg_username = data.get("telegram_username", "").lstrip("@").strip()

        user_by_tg = (
            CustomUser.objects.filter(telegram_id=tg_id, role=UserRole.CUSTOMER).first()
            or CustomUser.objects.filter(telegram_id=tg_id).first()
        )
        user_by_phone = CustomUser.objects.filter(phone_number=phone).first()

        if user_by_tg and user_by_phone and user_by_tg.id != user_by_phone.id:
            raise serializers.ValidationError(
                "Ushbu Telegram akkaunti va telefon raqami turli foydalanuvchilarga tegishli."
            )

        user = user_by_phone or user_by_tg
        created = False

        if user is None:
            user = CustomUser.objects.create_user(
                phone_number=phone,
                full_name=data["full_name"],
                role=UserRole.CUSTOMER,
                telegram_id=tg_id,
                telegram_username=tg_username,
            )
            created = True
        else:
            updated_fields = []
            if user.telegram_id != tg_id:
                user.telegram_id = tg_id
                updated_fields.append("telegram_id")
            if tg_username and user.telegram_username != tg_username:
                user.telegram_username = tg_username
                updated_fields.append("telegram_username")
            if not user.full_name and data["full_name"]:
                user.full_name = data["full_name"]
                updated_fields.append("full_name")
            if updated_fields:
                user.save()

        if user.is_customer:
            profile, _ = CustomerProfile.objects.get_or_create(user=user)
            profile_changed = False
            if data.get("default_address"):
                profile.default_address = data["default_address"]
                profile_changed = True
            if data.get("landmark"):
                profile.landmark = data["landmark"]
                profile_changed = True
            if profile_changed:
                profile.save()

        user.refresh_from_db()
        return user, created


def _validate_login_username(
    value: str | None, exclude_user_id=None, *, check_unique: bool = True
) -> str | None:
    """Validate optional account login identifier for allowed characters and optional uniqueness."""
    if value is None or not value.strip():
        return None
    cleaned = value.strip()
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,64}", cleaned):
        raise serializers.ValidationError(
            "Login kamida 3 ta harf/raqamdan iborat bo‘lishi kerak (faqat lotin harflari, raqamlar, _, ., -)."
        )
    if check_unique:
        qs = CustomUser.objects.filter(username__iexact=cleaned)
        if exclude_user_id is not None:
            qs = qs.exclude(id=exclude_user_id)
        if qs.exists():
            raise serializers.ValidationError("Ushbu login allaqachon band.")
    return cleaned


class _BaseAdminStaffCreateSerializer(serializers.Serializer):
    """Shared admin serializer to onboard a staff member (Courier or Operator)."""

    target_role: str = ""
    role_label: str = ""
    welcome_title: str = ""
    welcome_body: str = ""
    verified_key_fn = staticmethod(courier_verified_key)

    verification_token = serializers.UUIDField(required=False, allow_null=True)
    username = serializers.CharField(
        max_length=64, required=False, allow_blank=True, allow_null=True
    )
    phone_number = serializers.CharField(max_length=20)
    full_name = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, min_length=8)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    telegram_id = serializers.IntegerField(required=False, allow_null=True)
    telegram_username = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    is_active = serializers.BooleanField(default=True)

    def validate_username(self, value: str | None) -> str | None:
        return _validate_login_username(value, check_unique=False)

    def validate_phone_number(self, value: str) -> str:
        normalized = normalize_phone_number(value)
        validate_phone_number(normalized)
        return normalized

    def validate_email(self, value: str | None) -> str | None:
        if not value:
            return None
        return value.strip().lower()

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate(self, attrs: dict) -> dict:
        token = attrs.get("verification_token")
        if token is not None:
            verified = cache.get(self.verified_key_fn(str(token)))
            if not verified:
                raise serializers.ValidationError(
                    {"verification_token": "Telegram tasdiqlash muddati tugagan. Qaytadan kod tasdiqlang."}
                )
            attrs["telegram_id"] = verified["telegram_id"]
            attrs["telegram_username"] = verified["telegram_username"]

        tg_id = attrs.get("telegram_id")
        promote_user: CustomUser | None = None
        if tg_id is not None:
            existing_tg_user = CustomUser.objects.filter(telegram_id=tg_id).first()
            if existing_tg_user is not None:
                if existing_tg_user.role in (UserRole.ADMIN, UserRole.SUPERADMIN):
                    raise serializers.ValidationError(
                        {"telegram_id": "Ushbu Telegram hisob administratorga biriktirilgan."}
                    )
                if existing_tg_user.role == self.target_role:
                    raise serializers.ValidationError(
                        {"telegram_id": f"Ushbu Telegram hisob allaqachon {self.role_label} sifatida ro‘yxatdan o‘tgan."}
                    )
                if existing_tg_user.role in (UserRole.COURIER, UserRole.OPERATOR, UserRole.TARGETOLOG):
                    other_labels = {
                        UserRole.COURIER: "kuryer",
                        UserRole.OPERATOR: "operator",
                        UserRole.TARGETOLOG: "targetolog",
                    }
                    other = other_labels[existing_tg_user.role]
                    raise serializers.ValidationError(
                        {"telegram_id": f"Ushbu Telegram hisob allaqachon {other} sifatida ro‘yxatdan o‘tgan."}
                    )
                promote_user = existing_tg_user

        exclude_id = promote_user.id if promote_user is not None else None
        phone_qs = CustomUser.objects.filter(phone_number=attrs["phone_number"])
        if exclude_id is not None:
            phone_qs = phone_qs.exclude(id=exclude_id)
        if phone_qs.exists():
            raise serializers.ValidationError(
                {"phone_number": "Ushbu telefon raqami allaqachon mavjud."}
            )

        username = attrs.get("username")
        if username:
            uname_qs = CustomUser.objects.filter(username__iexact=username)
            if exclude_id is not None:
                uname_qs = uname_qs.exclude(id=exclude_id)
            if uname_qs.exists():
                raise serializers.ValidationError(
                    {"username": "Ushbu login allaqachon band."}
                )

        email = attrs.get("email")
        if email:
            email_qs = CustomUser.objects.filter(email=email)
            if exclude_id is not None:
                email_qs = email_qs.exclude(id=exclude_id)
            if email_qs.exists():
                raise serializers.ValidationError(
                    {"email": "Ushbu email allaqachon mavjud."}
                )

        attrs["_promote_user"] = promote_user
        return attrs

    def _create_staff_user(self, validated_data: dict) -> CustomUser:
        verification_token = validated_data.pop("verification_token", None)
        promote_user: CustomUser | None = validated_data.pop("_promote_user", None)
        password = validated_data.pop("password")

        if promote_user is not None:
            for field in (
                "username",
                "phone_number",
                "full_name",
                "email",
                "telegram_id",
                "telegram_username",
                "assigned_region",
                "assigned_campaigns",
                "commission_percent",
                "is_active",
            ):
                if field in validated_data:
                    setattr(promote_user, field, validated_data[field])
            promote_user.role = self.target_role
            promote_user.set_password(password)
            promote_user.save()
            user = promote_user
        else:
            user = CustomUser.objects.create_user(
                role=self.target_role,
                password=password,
                **validated_data,
            )

        if verification_token is not None:
            cache.delete(self.verified_key_fn(str(verification_token)))

        if user.telegram_id:
            login_hint = user.username or user.phone_number
            welcome_title = self.welcome_title
            welcome_body = self.welcome_body
            region_line = (
                f"\n📍 Viloyat: <b>{user.assigned_region}</b>"
                if user.assigned_region
                else ""
            )
            transaction.on_commit(
                lambda: send_telegram_message(
                    user.telegram_id,
                    (
                        f"{welcome_title}\n\n"
                        f"👤 Ism-familiya: <b>{user.full_name}</b>\n"
                        f"🔑 Login: <code>{login_hint}</code>\n"
                        f"📞 Telefon: <code>{user.phone_number}</code>{region_line}\n\n"
                        f"{welcome_body}"
                    ),
                )
            )
        return user


class AdminCourierCreateSerializer(_BaseAdminStaffCreateSerializer):
    """Admin serializer to onboard a new courier."""

    target_role = UserRole.COURIER
    role_label = "kuryer"
    welcome_title = "🎉 <b>RivoMall — Kuryer akkauntingiz yaratildi!</b>"
    welcome_body = "Endi /kuryermanagement/ sahifasi orqali kirib o‘zingizga biriktirilgan buyurtmalarni boshqarishingiz mumkin."
    verified_key_fn = staticmethod(courier_verified_key)

    vehicle_type = serializers.ChoiceField(
        choices=CourierProfile.VehicleType.choices,
        default=CourierProfile.VehicleType.CAR,
    )
    vehicle_number = serializers.CharField(
        max_length=30, required=False, allow_blank=True, default=""
    )
    is_available = serializers.BooleanField(default=True)

    @transaction.atomic
    def create(self, validated_data: dict) -> CustomUser:
        vehicle_type = validated_data.pop("vehicle_type", CourierProfile.VehicleType.CAR)
        vehicle_number = validated_data.pop("vehicle_number", "")
        is_available = validated_data.pop("is_available", True)
        user = self._create_staff_user(validated_data)
        CourierProfile.objects.update_or_create(
            user=user,
            defaults={
                "vehicle_type": vehicle_type,
                "vehicle_number": vehicle_number,
                "is_available": is_available,
            },
        )
        user.refresh_from_db()
        return user


class AdminOperatorCreateSerializer(_BaseAdminStaffCreateSerializer):
    """Admin serializer to onboard a new regional operator (strictly one per region)."""

    target_role = UserRole.OPERATOR
    role_label = "operator"
    welcome_title = "🎉 <b>RivoMall — Operator akkauntingiz yaratildi!</b>"
    welcome_body = "Endi /operatormanagement/ sahifasi orqali kirib o‘z viloyatingiz buyurtmalarini boshqarishingiz mumkin."
    verified_key_fn = staticmethod(operator_verified_key)

    assigned_region = serializers.CharField(max_length=100, required=True, allow_blank=False)

    def validate_assigned_region(self, value: str) -> str:
        canonical = normalize_canonical_region(value)
        if not canonical:
            raise serializers.ValidationError("Iltimos, ro‘yxatdan viloyatni to‘g‘ri tanlang.")
        existing = CustomUser.objects.filter(
            role=UserRole.OPERATOR, assigned_region=canonical
        ).first()
        if existing is not None:
            raise serializers.ValidationError(
                f"«{canonical}» uchun operator allaqachon mavjud ({existing.full_name}). "
                "Yangi operator ochishdan oldin eskisini o‘chiring."
            )
        return canonical

    @transaction.atomic
    def create(self, validated_data: dict) -> CustomUser:
        user = self._create_staff_user(validated_data)
        user.refresh_from_db()
        return user


class _BaseAdminStaffUpdateSerializer(serializers.Serializer):
    """Shared admin serializer to edit staff credentials and status."""

    username = serializers.CharField(
        max_length=64, required=False, allow_blank=True, allow_null=True
    )
    phone_number = serializers.CharField(max_length=20, required=False)
    full_name = serializers.CharField(max_length=150, required=False)
    password = serializers.CharField(write_only=True, min_length=8, required=False)
    email = serializers.EmailField(required=False, allow_blank=True, allow_null=True)
    telegram_id = serializers.IntegerField(required=False, allow_null=True)
    telegram_username = serializers.CharField(
        max_length=100, required=False, allow_blank=True
    )
    is_active = serializers.BooleanField(required=False)

    def validate_username(self, value: str | None) -> str | None:
        return _validate_login_username(value, exclude_user_id=self.instance.id)

    def validate_phone_number(self, value: str) -> str:
        normalized = normalize_phone_number(value)
        validate_phone_number(normalized)
        user = self.instance
        if CustomUser.objects.filter(phone_number=normalized).exclude(id=user.id).exists():
            raise serializers.ValidationError("Ushbu telefon raqami allaqachon mavjud.")
        return normalized

    def validate_email(self, value: str | None) -> str | None:
        if not value:
            return None
        cleaned = value.strip().lower()
        user = self.instance
        if CustomUser.objects.filter(email=cleaned).exclude(id=user.id).exists():
            raise serializers.ValidationError("Ushbu email allaqachon mavjud.")
        return cleaned

    def validate_telegram_id(self, value: int | None) -> int | None:
        user = self.instance
        if (
            value is not None
            and CustomUser.objects.filter(telegram_id=value).exclude(id=user.id).exists()
        ):
            raise serializers.ValidationError("Ushbu Telegram ID allaqachon biriktirilgan.")
        return value

    def validate_password(self, value: str) -> str:
        validate_password(value, self.instance)
        return value

    def _update_staff_user(self, instance: CustomUser, validated_data: dict) -> CustomUser:
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class AdminCourierUpdateSerializer(_BaseAdminStaffUpdateSerializer):
    """Admin serializer to edit courier info, status, and credentials."""

    vehicle_type = serializers.ChoiceField(
        choices=CourierProfile.VehicleType.choices, required=False
    )
    vehicle_number = serializers.CharField(
        max_length=30, required=False, allow_blank=True
    )
    is_available = serializers.BooleanField(required=False)

    @transaction.atomic
    def update(self, instance: CustomUser, validated_data: dict) -> CustomUser:
        profile_fields = {}
        for field in ("vehicle_type", "vehicle_number", "is_available"):
            if field in validated_data:
                profile_fields[field] = validated_data.pop(field)

        instance = self._update_staff_user(instance, validated_data)
        if profile_fields:
            CourierProfile.objects.update_or_create(
                user=instance,
                defaults=profile_fields,
            )
        instance.refresh_from_db()
        return instance


class AdminOperatorUpdateSerializer(_BaseAdminStaffUpdateSerializer):
    """Admin serializer to edit operator info, region, status, and credentials."""

    assigned_region = serializers.CharField(max_length=100, required=False, allow_blank=False)

    def validate_assigned_region(self, value: str) -> str:
        canonical = normalize_canonical_region(value)
        if not canonical:
            raise serializers.ValidationError("Iltimos, ro‘yxatdan viloyatni to‘g‘ri tanlang.")
        existing = (
            CustomUser.objects.filter(role=UserRole.OPERATOR, assigned_region=canonical)
            .exclude(id=self.instance.id)
            .first()
        )
        if existing is not None:
            raise serializers.ValidationError(
                f"«{canonical}» uchun operator allaqachon mavjud ({existing.full_name}). "
                "Avval eskisini o‘chiring."
            )
        return canonical

    @transaction.atomic
    def update(self, instance: CustomUser, validated_data: dict) -> CustomUser:
        instance = self._update_staff_user(instance, validated_data)
        instance.refresh_from_db()
        return instance


def _normalize_campaigns_csv(raw: str | list[str]) -> str:
    """Normalize campaign list into unique lowercase comma-separated slugs."""
    if isinstance(raw, list):
        parts = [str(p) for p in raw]
    else:
        parts = str(raw or "").replace("\n", ",").split(",")
    cleaned: list[str] = []
    seen: set[str] = set()
    for part in parts:
        slug = part.strip().lower()
        if slug and slug not in seen:
            seen.add(slug)
            cleaned.append(slug)
    return ",".join(cleaned)


def _check_campaign_conflicts(campaigns_csv: str, exclude_user_id=None) -> None:
    if not campaigns_csv:
        return
    requested = set(campaigns_csv.split(","))
    qs = CustomUser.objects.filter(role=UserRole.TARGETOLOG)
    if exclude_user_id is not None:
        qs = qs.exclude(id=exclude_user_id)
    for other in qs:
        overlap = requested.intersection(other.campaign_list)
        if overlap:
            names = ", ".join(sorted(overlap))
            raise serializers.ValidationError(
                {
                    "assigned_campaigns": (
                        f"«{names}» UTM kampaniyasi allaqachon boshqa targetologga "
                        f"({other.full_name}) biriktirilgan."
                    )
                }
            )


class AdminTargetologCreateSerializer(_BaseAdminStaffCreateSerializer):
    """Admin serializer to onboard a Targetolog account via Telegram OTP verification."""

    target_role = UserRole.TARGETOLOG
    role_label = "targetolog"
    welcome_title = "🎉 <b>RivoMall — Targetolog akkauntingiz yaratildi!</b>"
    welcome_body = "Endi /targetmanagement/ sahifasi orqali kirib barcha reklama kampaniyalari statistikasini ko‘rishingiz mumkin."
    verified_key_fn = staticmethod(targetolog_verified_key)

    assigned_campaigns = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
    commission_percent = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=0, max_value=100, default=0
    )

    def validate_assigned_campaigns(self, value: str) -> str:
        return _normalize_campaigns_csv(value)

    @transaction.atomic
    def create(self, validated_data: dict) -> CustomUser:
        user = self._create_staff_user(validated_data)
        user.refresh_from_db()
        return user


class AdminTargetologUpdateSerializer(serializers.Serializer):
    """Admin serializer to edit Targetolog credentials, commission, and status."""

    username = serializers.CharField(max_length=64, required=False)
    phone_number = serializers.CharField(max_length=20, required=False)
    full_name = serializers.CharField(max_length=150, required=False)
    password = serializers.CharField(write_only=True, min_length=8, required=False)
    assigned_campaigns = serializers.CharField(required=False, allow_blank=True)
    commission_percent = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False
    )
    is_active = serializers.BooleanField(required=False)

    def validate_username(self, value: str) -> str:
        return _validate_login_username(value, exclude_user_id=self.instance.id)

    def validate_phone_number(self, value: str) -> str:
        normalized = normalize_phone_number(value)
        validate_phone_number(normalized)
        if (
            CustomUser.objects.filter(phone_number=normalized)
            .exclude(id=self.instance.id)
            .exists()
        ):
            raise serializers.ValidationError("Ushbu telefon raqami allaqachon mavjud.")
        return normalized

    def validate_password(self, value: str) -> str:
        validate_password(value, self.instance)
        return value

    def validate_assigned_campaigns(self, value: str) -> str:
        return _normalize_campaigns_csv(value)

    @transaction.atomic
    def update(self, instance: CustomUser, validated_data: dict) -> CustomUser:
        password = validated_data.pop("password", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        instance.refresh_from_db()
        return instance
