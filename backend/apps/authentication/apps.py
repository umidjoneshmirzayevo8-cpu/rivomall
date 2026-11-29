"""AppConfig for authentication."""
from django.apps import AppConfig


class AuthenticationConfig(AppConfig):
    """Configuration for the authentication app."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.authentication"
    verbose_name = "Authentication & Users"

    def ready(self) -> None:
        import apps.authentication.signals  # noqa: F401
