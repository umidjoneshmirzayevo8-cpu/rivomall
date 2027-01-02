"""Shared domain validators and formatters."""
from pathlib import Path
import re

from django.core.exceptions import ValidationError
from PIL import Image, UnidentifiedImageError

PHONE_E164_REGEX = re.compile(r"^\+[1-9]\d{8,14}$")
ALLOWED_IMAGE_EXTENSIONS = frozenset({".jpg", ".jpeg", ".png", ".webp"})
ALLOWED_IMAGE_CONTENT_TYPES = frozenset(
    {"image/jpeg", "image/png", "image/webp"}
)
ALLOWED_PIL_FORMATS = frozenset({"JPEG", "PNG", "WEBP"})
MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


def normalize_phone_number(value: str) -> str:
    """Normalize phone strings into clean E.164 format (defaults 9-digit UZ numbers to +998)."""
    if not value:
        return ""

    cleaned = re.sub(r"[\s\-\(\)]", "", str(value).strip())
    if cleaned.startswith("00"):
        cleaned = "+" + cleaned[2:]
    elif cleaned.startswith("998") and len(cleaned) == 12 and cleaned.isdigit():
        cleaned = "+" + cleaned
    elif len(cleaned) == 9 and cleaned.isdigit():
        cleaned = "+998" + cleaned
    elif not cleaned.startswith("+") and cleaned.isdigit():
        cleaned = "+" + cleaned

    return cleaned


def validate_phone_number(value: str) -> None:
    """Ensure phone number conforms to normalized E.164 format."""
    normalized = normalize_phone_number(value)
    if not PHONE_E164_REGEX.match(normalized):
        raise ValidationError(
            "Telefon raqami noto‘g‘ri formatda. Masalan: +998901234567"
        )


def validate_uploaded_image(file_obj, max_bytes: int = MAX_IMAGE_UPLOAD_BYTES) -> None:
    """Validate uploaded image extension, size, MIME type, and actual image integrity."""
    if not file_obj:
        return

    name = str(getattr(file_obj, "name", "") or "")
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValidationError(
            "Faqat JPG, JPEG, PNG yoki WEBP formatidagi rasmlarga ruxsat etiladi."
        )

    size = getattr(file_obj, "size", 0) or 0
    if size > max_bytes:
        max_mb = max_bytes // (1024 * 1024)
        raise ValidationError(
            f"Rasm hajmi {max_mb} MB dan oshmasligi kerak."
        )

    content_type = (getattr(file_obj, "content_type", "") or "").split(";")[0].strip().lower()
    if content_type and content_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise ValidationError(
            "Yuklangan fayl turi ruxsat etilgan rasm formatiga mos kelmadi."
        )

    pos = None
    try:
        if hasattr(file_obj, "tell"):
            pos = file_obj.tell()
        if hasattr(file_obj, "seek"):
            file_obj.seek(0)
        with Image.open(file_obj) as img:
            img_format = (img.format or "").upper()
            if img_format not in ALLOWED_PIL_FORMATS:
                raise ValidationError(
                    "Rasm tarkibi qo‘llab-quvvatlanadigan formatga mos emas."
                )
            img.verify()
    except ValidationError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise ValidationError(
            "Yuklangan fayl buzilgan yoki haqiqiy rasm emas."
        ) from exc
    finally:
        if pos is not None and hasattr(file_obj, "seek"):
            file_obj.seek(pos)
