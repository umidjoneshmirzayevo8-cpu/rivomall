"""Idempotent management command to bootstrap the initial store SuperAdmin from env vars."""
import os

from django.core.management.base import BaseCommand

from apps.authentication.models import CustomUser, UserRole
from apps.settings_app.models import StoreSetting


class Command(BaseCommand):
    help = "Ensure initial SUPERADMIN user and StoreSetting exist when configured via env vars."

    def handle(self, *args, **options) -> None:
        setting = StoreSetting.get_solo()
        admin_chat = os.getenv("TELEGRAM_ADMIN_CHAT_ID", "").strip()
        if admin_chat and not setting.telegram_admin_chat_id:
            setting.telegram_admin_chat_id = admin_chat
            setting.save(update_fields=["telegram_admin_chat_id", "updated_at"])

        if CustomUser.objects.filter(
            role__in=[UserRole.ADMIN, UserRole.SUPERADMIN], is_active=True
        ).exists():
            self.stdout.write("Admin account already exists; skipping bootstrap.")
            return

        login = os.getenv("INITIAL_ADMIN_LOGIN", "RivoMalluz").strip()
        phone = os.getenv("INITIAL_ADMIN_PHONE", "+998900000001").strip()
        password = os.getenv("INITIAL_ADMIN_PASSWORD", "").strip()
        full_name = os.getenv("INITIAL_ADMIN_NAME", "RivoMall Admin").strip()
        telegram_id_raw = os.getenv("INITIAL_ADMIN_TELEGRAM_ID", "").strip()

        if not password:
            self.stdout.write(
                self.style.WARNING(
                    "INITIAL_ADMIN_PASSWORD not set; skipping automatic admin creation."
                )
            )
            return

        telegram_id = int(telegram_id_raw) if telegram_id_raw.isdigit() else None
        CustomUser.objects.create_superuser(
            phone_number=phone,
            username=login,
            full_name=full_name,
            password=password,
            telegram_id=telegram_id,
        )
        self.stdout.write(
            self.style.SUCCESS(f"Created initial SUPERADMIN account: {login}")
        )
