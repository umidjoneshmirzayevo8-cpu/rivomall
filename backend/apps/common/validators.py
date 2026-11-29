"""Shared domain validators and formatters."""
import re

from django.core.exceptions import ValidationError

PHONE_E164_REGEX = re.compile(r"^\+[1-9]\d{8,14}$")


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
