"""WSGI config for RivoMall project."""
import os
from pathlib import Path

from django.core.wsgi import get_wsgi_application
from dotenv import load_dotenv

base_dir = Path(__file__).resolve().parent.parent
load_dotenv(base_dir / ".env")

env_name = os.getenv("DJANGO_ENV", "local").strip().lower()
os.environ.setdefault(
    "DJANGO_SETTINGS_MODULE",
    "config.settings.production" if env_name == "production" else "config.settings.local",
)

application = get_wsgi_application()
