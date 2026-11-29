"""AppConfig for couriers."""
from django.apps import AppConfig


class CouriersConfig(AppConfig):
    """Configuration for the couriers app."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.couriers"
    verbose_name = "Courier Operations"
