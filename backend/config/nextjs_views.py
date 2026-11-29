"""Serve the exported Next.js static frontend from Django."""
import mimetypes
from pathlib import Path

from django.conf import settings
from django.http import FileResponse, Http404, HttpRequest, HttpResponse, HttpResponseRedirect
from django.views.decorators.http import require_http_methods

RESERVED_PREFIXES = ("api/", "media/", "static/", "django-admin/")
RESERVED_EXACT = {"api", "media", "static", "django-admin"}
DYNAMIC_SHELL_PREFIXES = ("products", "verify-order", "rivomallmanagementadmin")

MIME_OVERRIDES = {
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
    ".webp": "image/webp",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
}


def _safe_resolve(out_root: Path, rel_path: str) -> Path | None:
    """Resolve rel_path strictly inside out_root to prevent directory traversal."""
    candidate = (out_root / rel_path).resolve()
    if not candidate.is_relative_to(out_root):
        return None
    return candidate


def _file_response(file_path: Path, status: int = 200) -> FileResponse:
    """Stream a static file with reliable Content-Type and caching headers."""
    suffix = file_path.suffix.lower()
    content_type = MIME_OVERRIDES.get(suffix) or mimetypes.guess_type(str(file_path))[0]
    response = FileResponse(
        file_path.open("rb"),
        status=status,
        content_type=content_type or "application/octet-stream",
    )
    if "_next" in file_path.parts and "static" in file_path.parts:
        response["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        response["Cache-Control"] = "no-cache"
    return response


def _redirect_with_trailing_slash(request: HttpRequest, rel: str) -> HttpResponseRedirect:
    qs = request.META.get("QUERY_STRING", "")
    location = f"/{rel}/"
    if qs:
        location = f"{location}?{qs}"
    return HttpResponseRedirect(location)


def _missing_build_response() -> HttpResponse:
    return HttpResponse(
        (
            "<!DOCTYPE html><html lang='uz'><head><meta charset='utf-8'>"
            "<title>RivoMall Frontend Build Required</title></head>"
            "<body style='font-family:system-ui,sans-serif;padding:2rem;max-width:640px;margin:auto;'>"
            "<h1>Frontend static build topilmadi</h1>"
            "<p>Frontend fayllarini yaratish uchun quyidagi buyruqni bajaring:</p>"
            "<pre style='background:#f4f4f5;padding:1rem;border-radius:8px;'>cd frontend && npm run build</pre>"
            "</body></html>"
        ),
        status=503,
        content_type="text/html; charset=utf-8",
    )


@require_http_methods(["GET", "HEAD"])
def serve_nextjs(request: HttpRequest, resource_path: str = "") -> HttpResponse:
    """Serve static Next.js pages, RSC payloads, assets, and dynamic route shells."""
    rel = resource_path.strip("/")

    if rel in RESERVED_EXACT or rel.startswith(RESERVED_PREFIXES):
        raise Http404("Not found")

    out_root = Path(settings.FRONTEND_OUT_DIR).resolve()
    root_index = out_root / "index.html"
    if not root_index.is_file():
        return _missing_build_response()

    if not rel:
        return _file_response(root_index)

    exact_file = _safe_resolve(out_root, rel)
    if exact_file and exact_file.is_file():
        return _file_response(exact_file)

    dir_index = _safe_resolve(out_root, f"{rel}/index.html")
    if dir_index and dir_index.is_file():
        if not request.path.endswith("/"):
            return _redirect_with_trailing_slash(request, rel)
        return _file_response(dir_index)

    html_file = _safe_resolve(out_root, f"{rel}.html")
    if html_file and html_file.is_file():
        return _file_response(html_file)

    parts = [part for part in rel.split("/") if part]
    if len(parts) >= 2 and parts[0] in DYNAMIC_SHELL_PREFIXES:
        shell_dir = _safe_resolve(out_root, f"{parts[0]}/_")
        if shell_dir and shell_dir.is_dir():
            if len(parts) == 2:
                shell_html = shell_dir / "index.html"
                if shell_html.is_file():
                    if not request.path.endswith("/"):
                        return _redirect_with_trailing_slash(request, rel)
                    return _file_response(shell_html)
            elif len(parts) == 3 and parts[2] == "index.txt":
                shell_txt = shell_dir / "index.txt"
                if shell_txt.is_file():
                    return _file_response(shell_txt)

    not_found_html = out_root / "404.html"
    if not_found_html.is_file():
        return _file_response(not_found_html, status=404)

    not_found_dir = out_root / "404" / "index.html"
    if not_found_dir.is_file():
        return _file_response(not_found_dir, status=404)

    raise Http404("Page not found")
