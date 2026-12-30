"""Production settings for RivoMall (Railway / Docker)."""
import os

from django.core.exceptions import ImproperlyConfigured

from .base import *  # noqa: F401, F403

DEBUG = False

if SECRET_KEY.startswith("django-insecure-") or len(SECRET_KEY) < 32:  # noqa: F405
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY must be set to a strong secret (at least 32 characters) in production."
    )

_is_build_step = os.getenv("DJANGO_BUILD_PHASE", "").lower() in ("true", "1", "yes")
if not _is_build_step and len(BOT_API_SECRET) < 16:  # noqa: F405
    raise ImproperlyConfigured(
        "BOT_API_SECRET must be set to a strong secret (at least 16 characters) in production."
    )

# Strictly enforce PostgreSQL in production (never fall back to SQLite)
if not _is_build_step and DATABASES["default"]["ENGINE"] != "django.db.backends.postgresql":  # noqa: F405
    raise ImproperlyConfigured(
        "Production requires PostgreSQL. Set DATABASE_URL (or POSTGRES_HOST/POSTGRES_PASSWORD)."
    )

STATIC_ROOT.mkdir(parents=True, exist_ok=True)  # noqa: F405
MEDIA_ROOT.mkdir(parents=True, exist_ok=True)  # noqa: F405

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = os.getenv("DJANGO_SECURE_SSL_REDIRECT", "True").lower() in (
    "true",
    "1",
    "yes",
)
# Exempt internal healthcheck endpoint so Railway HTTP probes always receive 200 OK
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/$"]
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"
SECURE_HSTS_SECONDS = int(os.getenv("DJANGO_SECURE_HSTS_SECONDS", "31536000"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
X_FRAME_OPTIONS = "DENY"

# Hide interactive API docs/schema in production unless explicitly enabled
EXPOSE_API_DOCS = os.getenv("EXPOSE_API_DOCS", "False").lower() in ("true", "1", "yes")
