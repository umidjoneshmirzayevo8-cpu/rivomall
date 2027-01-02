"""Security headers and defensive response hardening middleware for RivoMall."""
from pathlib import PurePosixPath

from django.conf import settings

SAFE_INLINE_MEDIA_EXTENSIONS = frozenset({".jpg", ".jpeg", ".png", ".webp", ".gif"})

CSP_DIRECTIVES = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://mt0.google.com https://mt1.google.com https://mt2.google.com https://mt3.google.com",
    "font-src 'self' data:",
    "connect-src 'self' https://geocode.arcgis.com https://photon.komoot.io https://ipwho.is",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
]

PERMISSIONS_POLICY = (
    "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()"
)


def build_csp_header() -> str:
    """Build the Content-Security-Policy value compatible with the static Next.js frontend."""
    directives = list(CSP_DIRECTIVES)
    if not settings.DEBUG:
        directives.append("upgrade-insecure-requests")
    return "; ".join(directives)


class SecurityHeadersMiddleware:
    """Attach CSP, Permissions-Policy, CORP, and safe media/auth headers."""

    def __init__(self, get_response):
        self.get_response = get_response
        self._csp_value = build_csp_header()
        self._report_only = bool(
            getattr(settings, "CONTENT_SECURITY_POLICY_REPORT_ONLY", False)
        )

    def __call__(self, request):
        response = self.get_response(request)

        csp_header = (
            "Content-Security-Policy-Report-Only"
            if self._report_only
            else "Content-Security-Policy"
        )
        if csp_header not in response and "Content-Security-Policy" not in response:
            response[csp_header] = self._csp_value

        response.setdefault("Permissions-Policy", PERMISSIONS_POLICY)
        response.setdefault("X-Content-Type-Options", "nosniff")
        response.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.setdefault("Cross-Origin-Resource-Policy", "same-origin")

        path = request.path or ""
        if path.startswith("/api/v1/auth/"):
            response["Cache-Control"] = "no-store, private"
            response["Pragma"] = "no-cache"

        # Defense-in-depth: never render unexpected non-image uploads inline
        if path.startswith("/media/"):
            suffix = PurePosixPath(path).suffix.lower()
            if suffix and suffix not in SAFE_INLINE_MEDIA_EXTENSIONS:
                response["Content-Disposition"] = "attachment"

        return response
