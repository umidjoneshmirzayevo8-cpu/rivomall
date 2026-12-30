"""SEO endpoints: dynamic robots.txt and sitemap.xml for Google Search Console."""
from xml.sax.saxutils import escape

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.views.decorators.http import require_GET

from apps.products.models import Product


def _site_base_url(request: HttpRequest) -> str:
    configured = (getattr(settings, "FRONTEND_BASE_URL", "") or "").strip().rstrip("/")
    if configured and not configured.startswith(("http://127.0.0.1", "http://localhost")):
        return configured
    return f"{request.scheme}://{request.get_host()}".rstrip("/")


@require_GET
def robots_txt(request: HttpRequest) -> HttpResponse:
    """Serve robots.txt instructing search engines what to index and where the sitemap lives."""
    base_url = _site_base_url(request)
    lines = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /api/",
        "Disallow: /django-admin/",
        "Disallow: /rivomallmanagementadmin/",
        "Disallow: /operator/",
        "Disallow: /operatormanagement/",
        "Disallow: /courier/",
        "Disallow: /kuryermanagement/",
        "Disallow: /delivermanagement/",
        "Disallow: /target/",
        "Disallow: /targetmanagement/",
        "Disallow: /verify-order/",
        "Disallow: /cart/",
        "Disallow: /checkout/",
        "Disallow: /orders/",
        "Disallow: /profile/",
        "Disallow: /login/",
        "Disallow: /register/",
        "",
        f"Sitemap: {base_url}/sitemap.xml",
        "",
    ]
    return HttpResponse("\n".join(lines), content_type="text/plain; charset=utf-8")


@require_GET
def sitemap_xml(request: HttpRequest) -> HttpResponse:
    """Generate a live XML sitemap including public pages and all active products."""
    base_url = _site_base_url(request)

    static_pages = [
        ("/", "daily", "1.0"),
        ("/products/", "daily", "0.9"),
        ("/categories/", "weekly", "0.8"),
        ("/about/", "monthly", "0.5"),
        ("/contact/", "monthly", "0.5"),
    ]

    urls_xml: list[str] = []
    for path, changefreq, priority in static_pages:
        loc = escape(f"{base_url}{path}")
        urls_xml.append(
            f"  <url>\n"
            f"    <loc>{loc}</loc>\n"
            f"    <changefreq>{changefreq}</changefreq>\n"
            f"    <priority>{priority}</priority>\n"
            f"  </url>"
        )

    active_products = (
        Product.objects.filter(is_active=True)
        .only("slug", "updated_at")
        .order_by("-updated_at")[:5000]
    )
    for prod in active_products:
        loc = escape(f"{base_url}/products/{prod.slug}/")
        lastmod = prod.updated_at.strftime("%Y-%m-%d") if prod.updated_at else ""
        lastmod_tag = f"    <lastmod>{lastmod}</lastmod>\n" if lastmod else ""
        urls_xml.append(
            f"  <url>\n"
            f"    <loc>{loc}</loc>\n"
            f"{lastmod_tag}"
            f"    <changefreq>weekly</changefreq>\n"
            f"    <priority>0.8</priority>\n"
            f"  </url>"
        )

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(urls_xml)
        + "\n</urlset>\n"
    )
    return HttpResponse(xml, content_type="application/xml; charset=utf-8")
