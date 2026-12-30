"""Custom user and profile models for RivoMall."""
from decimal import Decimal
import uuid

from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.db import models
from django.utils import timezone

from apps.common.models import TimeStampedModel
from apps.common.validators import normalize_phone_number, validate_phone_number


class UserRole(models.TextChoices):
    """Supported platform user roles."""

    CUSTOMER = "CUSTOMER", "Customer"
    COURIER = "COURIER", "Courier"
    OPERATOR = "OPERATOR", "Operator"
    TARGETOLOG = "TARGETOLOG", "Targetolog"
    ADMIN = "ADMIN", "Admin"
    SUPERADMIN = "SUPERADMIN", "Super Admin"


class CustomUserManager(BaseUserManager):
    """Manager for CustomUser using normalized phone_number as username."""

    use_in_migrations = True

    def _create_user(
        self, phone_number: str | None = None, password: str | None = None, **extra_fields
    ) -> "CustomUser":
        if phone_number:
            normalized_phone: str | None = normalize_phone_number(phone_number)
            validate_phone_number(normalized_phone)
        else:
            if not extra_fields.get("telegram_id"):
                raise ValueError("Telefon raqami yoki Telegram ID kiritilishi shart.")
            normalized_phone = None

        email = extra_fields.get("email")
        if email:
            extra_fields["email"] = self.normalize_email(email).lower()
        else:
            extra_fields["email"] = None

        username = extra_fields.get("username")
        extra_fields["username"] = username.strip() if username and username.strip() else None

        user = self.model(phone_number=normalized_phone, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_user(
        self, phone_number: str | None = None, password: str | None = None, **extra_fields
    ) -> "CustomUser":
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        extra_fields.setdefault("role", UserRole.CUSTOMER)
        return self._create_user(phone_number, password, **extra_fields)

    def create_superuser(
        self, phone_number: str, password: str | None = None, **extra_fields
    ) -> "CustomUser":
        if not phone_number:
            raise ValueError("Superuser uchun telefon raqami kiritilishi shart.")
        if not password:
            raise ValueError("Superuser uchun parol kiritilishi shart.")

        extra_fields["is_staff"] = True
        extra_fields["is_superuser"] = True
        extra_fields["is_active"] = True
        extra_fields["role"] = UserRole.SUPERADMIN
        return self._create_user(phone_number, password, **extra_fields)


class CustomUser(AbstractBaseUser, PermissionsMixin):
    """Unified user entity for Customer Web, Admin Dashboard, Courier App, and Telegram Bot."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
        db_index=True,
    )
    phone_number = models.CharField(
        max_length=20,
        unique=True,
        null=True,
        blank=True,
        validators=[validate_phone_number],
        db_index=True,
    )
    email = models.EmailField(blank=True, null=True, unique=True)
    full_name = models.CharField(max_length=150)
    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.CUSTOMER,
        db_index=True,
    )
    telegram_id = models.BigIntegerField(
        null=True, blank=True, db_index=True
    )
    telegram_username = models.CharField(max_length=100, blank=True, default="")
    assigned_region = models.CharField(
        max_length=100, blank=True, default="", db_index=True
    )
    assigned_campaigns = models.TextField(blank=True, default="")
    commission_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("0.00")
    )
    avatar = models.ImageField(upload_to="avatars/%Y/%m/", null=True, blank=True)

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    objects = CustomUserManager()

    USERNAME_FIELD = "phone_number"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        db_table = "users"
        verbose_name = "User"
        verbose_name_plural = "Users"
        ordering = ["-date_joined"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(role__in=UserRole.values),
                name="valid_user_role",
            ),
            models.UniqueConstraint(
                fields=["telegram_id", "role"],
                condition=models.Q(telegram_id__isnull=False),
                name="unique_telegram_id_per_role",
            ),
            models.UniqueConstraint(
                fields=["assigned_region"],
                condition=models.Q(role=UserRole.OPERATOR) & ~models.Q(assigned_region=""),
                name="unique_operator_per_region",
            ),
        ]

    def save(self, *args, **kwargs) -> None:
        if self.phone_number:
            self.phone_number = normalize_phone_number(self.phone_number)
        else:
            self.phone_number = None
        if not self.username or not self.username.strip():
            self.username = None
        else:
            self.username = self.username.strip()
        if not self.email:
            self.email = None
        else:
            self.email = self.email.strip().lower()
        if self.telegram_username:
            self.telegram_username = self.telegram_username.lstrip("@").strip()
        if self.role in (UserRole.ADMIN, UserRole.SUPERADMIN) or self.is_superuser:
            self.is_staff = True
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        ident = self.phone_number or (
            f"@{self.telegram_username}" if self.telegram_username else str(self.telegram_id or self.id)
        )
        return f"{self.full_name} ({ident}) [{self.role}]"

    @property
    def is_customer(self) -> bool:
        return self.role == UserRole.CUSTOMER

    @property
    def is_courier(self) -> bool:
        return self.role == UserRole.COURIER

    @property
    def is_operator(self) -> bool:
        return self.role == UserRole.OPERATOR

    @property
    def is_targetolog(self) -> bool:
        return self.role == UserRole.TARGETOLOG

    @property
    def campaign_list(self) -> list[str]:
        if not self.assigned_campaigns:
            return []
        out: list[str] = []
        seen: set[str] = set()
        for raw in self.assigned_campaigns.split(","):
            slug = raw.strip().lower()
            if slug and slug not in seen:
                seen.add(slug)
                out.append(slug)
        return out

    @property
    def is_admin_role(self) -> bool:
        return self.role in (UserRole.ADMIN, UserRole.SUPERADMIN) or self.is_superuser


class CustomerProfile(TimeStampedModel):
    """Extended customer delivery details."""

    user = models.OneToOneField(
        CustomUser,
        on_delete=models.CASCADE,
        related_name="customer_profile",
    )
    default_address = models.TextField(blank=True, default="")
    landmark = models.CharField(max_length=255, blank=True, default="")
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "customer_profiles"
        verbose_name = "Customer Profile"
        verbose_name_plural = "Customer Profiles"

    def __str__(self) -> str:
        return f"CustomerProfile: {self.user.phone_number}"


class CourierVehicleType(models.TextChoices):
    """Supported courier transport types."""

    FOOT = "FOOT", "Piyoda"
    BICYCLE = "BICYCLE", "Velosiped"
    MOTORCYCLE = "MOTORCYCLE", "Mototsikl / Skuter"
    CAR = "CAR", "Avtomobil"


class CourierProfile(TimeStampedModel):
    """Extended courier metadata and availability status."""

    VehicleType = CourierVehicleType

    user = models.OneToOneField(
        CustomUser,
        on_delete=models.CASCADE,
        related_name="courier_profile",
    )
    vehicle_type = models.CharField(
        max_length=20,
        choices=CourierVehicleType.choices,
        default=CourierVehicleType.CAR,
    )
    vehicle_number = models.CharField(max_length=30, blank=True, default="")
    is_available = models.BooleanField(default=True)
    last_active_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "courier_profiles"
        verbose_name = "Courier Profile"
        verbose_name_plural = "Courier Profiles"
        constraints = [
            models.CheckConstraint(
                condition=models.Q(vehicle_type__in=CourierVehicleType.values),
                name="valid_courier_vehicle_type",
            )
        ]

    def __str__(self) -> str:
        return f"CourierProfile: {self.user.full_name} ({self.vehicle_type})"


class TelegramContact(models.Model):
    """Stores Telegram user ID <-> username pairs seen by the bot for OTP delivery."""

    telegram_id = models.BigIntegerField(unique=True, db_index=True)
    telegram_username = models.CharField(
        max_length=100, blank=True, default="", db_index=True
    )
    full_name = models.CharField(max_length=150, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "telegram_contacts"
        verbose_name = "Telegram Contact"
        verbose_name_plural = "Telegram Contacts"

    def save(self, *args, **kwargs) -> None:
        if self.telegram_username:
            self.telegram_username = self.telegram_username.lstrip("@").strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        uname = f"@{self.telegram_username}" if self.telegram_username else "no-username"
        return f"{uname} ({self.telegram_id})"
