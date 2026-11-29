"""AppConfig for store settings."""
from django.apps import AppConfig


class SettingsAppConfig(AppConfig):
    """Configuration for the settings_app."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.settings_app"
    verbose_name = "Store Settings"
