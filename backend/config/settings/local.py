"""Local development settings for RivoMall."""
import os

from .base import *  # noqa: F401, F403

DEBUG = os.getenv("DJANGO_DEBUG", "True").lower() in ("true", "1", "yes")
USE_X_FORWARDED_HOST = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

STATIC_ROOT.mkdir(parents=True, exist_ok=True)  # noqa: F405
STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
    },
}

# Optional SQLite fallback ONLY when explicitly requested for local CI/testing
# without a PostgreSQL password configured yet.
if os.getenv("DJANGO_USE_SQLITE", "False").lower() in ("true", "1", "yes"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",  # noqa: F405
            "OPTIONS": {"timeout": 20},
        }
    }

# Relax throttling during test runs while keeping production rates intact
if os.getenv("DJANGO_DISABLE_THROTTLING", "False").lower() in ("true", "1", "yes"):
    REST_FRAMEWORK["DEFAULT_THROTTLE_CLASSES"] = ()  # noqa: F405
