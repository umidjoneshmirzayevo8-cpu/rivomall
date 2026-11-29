"""Cryptographic QR code token generation, PNG rendering, and verification."""
import hashlib
import hmac
from io import BytesIO
import secrets

from django.conf import settings
from django.core.files.base import ContentFile
import qrcode


def _sign_payload(nonce: str, order_id_str: str) -> str:
    secret = settings.SECRET_KEY.encode("utf-8")
    msg = f"{order_id_str}:{nonce}".encode("utf-8")
    return hmac.new(secret, msg, hashlib.sha256).hexdigest()[:24]


def generate_secure_qr_token(order_id) -> str:
    """Create a tamper-evident token containing zero customer PII."""
    nonce = secrets.token_hex(12)
    sig = _sign_payload(nonce, str(order_id))
    return f"{nonce}.{sig}"


def verify_qr_token_signature(order_id, token: str) -> bool:
    """Verify that the QR token signature matches the given order ID."""
    if not token or "." not in token:
        return False
    try:
        nonce, provided_sig = token.split(".", 1)
    except ValueError:
        return False
    expected_sig = _sign_payload(nonce, str(order_id))
    return hmac.compare_digest(expected_sig, provided_sig)


def attach_qr_code_to_order(order) -> None:
    """Generate/refresh the secure QR token and save its PNG QR image onto the order."""
    token = generate_secure_qr_token(order.id)
    verify_url = f"{settings.FRONTEND_BASE_URL}/verify-order/{token}"

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=3,
    )
    qr.add_data(verify_url)
    qr.make(fit=True)

    img = qr.make_image(fill_color="#0f172a", back_color="white")
    buffer = BytesIO()
    img.save(buffer, format="PNG")
    buffer.seek(0)

    filename = f"qr-{order.order_number}.png"
    order.qr_code_token = token
    if order.qr_code_image:
        order.qr_code_image.delete(save=False)
    order.qr_code_image.save(filename, ContentFile(buffer.read()), save=False)
    order.save(update_fields=["qr_code_token", "qr_code_image", "updated_at"])
