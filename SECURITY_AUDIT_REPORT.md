# RivoMall — Production Security Audit & Hardening Report

**Date:** 2027-01-02  
**Domain:** `https://rivomall.uz` (Railway production)  
**Architecture:** Django 5.2 + DRF (PostgreSQL / Neon) serving API + Next.js 15 static export frontend, Aiogram 3 Telegram Bot.

---

## 1. Executive Summary

A full defensive security audit was performed on the RivoMall codebase following the ImmuniWeb A-grade report. All code-level issues that could be safely resolved without breaking existing customer, courier, operator, targetolog, or admin workflows were fixed and verified with automated tests.

**Key outcomes:**
- Enforced `Content-Security-Policy` (no `'unsafe-eval'`), `Permissions-Policy`, `Cross-Origin-Resource-Policy`, and auth `Cache-Control: no-store` via a dedicated Django middleware.
- Closed two **cross-region operator IDOR / data exposure gaps** in product order history and courier finance/scan endpoints.
- Added strict server-side image upload validation (extension allowlist, MIME type, 5 MB cap, Pillow integrity check) across all `ImageField` serializers.
- Added a dedicated `checkout` rate-limit throttle (`20/min`) alongside existing `auth` (`10/min`), `anon` (`60/min`), and `user` (`200/min`) throttles.
- Added a Uzbek **Maxfiylik siyosati (Privacy Policy)** page at `/privacy` and linked it from the site footer.
- Disabled `X-Powered-By` and production browser source maps in Next.js.
- Preserved all existing PostgreSQL data, migrations, and business logic intact.

---

## 2. Original Vulnerabilities & Findings

| # | Finding | Severity | Source | Status |
|---|---------|----------|--------|--------|
| 1 | Missing `Content-Security-Policy` (CSP) and `Permissions-Policy` HTTP headers | **Medium** | ImmuniWeb + Audit | **Fixed** (enforced via `SecurityHeadersMiddleware`) |
| 2 | Cross-region Operator IDOR on `GET /api/v1/catalog/admin/products/{id}/orders/` (leaked customer PII from all regions) | **High** | Code Audit | **Fixed** (strictly scoped to `operator.assigned_region`) |
| 3 | Cross-region Operator IDOR on courier finance, payment, and scan history endpoints (`/api/v1/courier/admin/*`) | **High** | Code Audit | **Fixed** (strictly scoped to `operator.assigned_region`, `403` on cross-region access) |
| 4 | Missing strict image upload validation (size, extension, MIME, magic-byte/Pillow verification) | **Medium** | Code Audit | **Fixed** (`validate_uploaded_image` wired into all image serializers + 10 MB upload cap) |
| 5 | Outdated/vulnerable build-time `postcss <= 8.5.22` nested inside `next@15.x` (`GHSA-qx2v-qp2m-jg93`, `GHSA-6g55-p6wh-862q`, `GHSA-fxqj-rqcc-2cmp`, `GHSA-r28c-9q8g-f849`) | **Medium** (build-time only; `npm audit` reports `high`) | ImmuniWeb + `npm audit` | **Documented** (major upgrade `next@16.5.3` deferred to avoid breaking changes) |
| 6 | Missing Privacy Policy page (GDPR / data transparency) | **Low–Medium** | ImmuniWeb + Audit | **Fixed** (`/privacy` page + footer link added; legal review flagged) |
| 7 | Auth API responses lacked explicit `Cache-Control: no-store` | **Low** | Code Audit | **Fixed** |
| 8 | Checkout endpoint lacked its own throttle scope | **Low** | Code Audit | **Fixed** (`checkout: 20/min`) |
| 9 | Missing DNSSEC signatures on `rivomall.uz` | **Low** | ImmuniWeb | **Manual Action** (requires domain registrar) |
| 10 | PCI DSS Requirement 6.4 (payment script integrity) | **Info / N/A** | ImmuniWeb | **Documented** (no online card processing on site) |
| 11 | No aggressive anti-scraping protection | **Low / Info** | ImmuniWeb | **Mitigated** (DRF throttling active; optional Cloudflare WAF recommended) |

---

## 3. Existing Strong Controls Confirmed

- **Production Django settings** (`config/settings/production.py`): `DEBUG = False`, strong `SECRET_KEY` (>=32 chars) and `BOT_API_SECRET` (>=16 chars) enforced, PostgreSQL enforced, `SECURE_SSL_REDIRECT = True`, `SECURE_HSTS_SECONDS = 31536000` (with `includeSubDomains` + `preload`), `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `SESSION_COOKIE_HTTPONLY`, `CSRF_COOKIE_HTTPONLY`, `X_FRAME_OPTIONS = "DENY"`, `SECURE_CONTENT_TYPE_NOSNIFF = True`, `SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"`, `SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"`.
- **SQL Injection:** Zero unsafe raw SQL queries found across `backend/apps/` and `backend/config/` (only `SELECT 1` in `HealthCheckView`). All filtering and search use parameterized Django ORM.
- **XSS:** Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, `mark_safe`, or `format_html` sinks found.
- **JWT & 2FA:** Access tokens expire in 60 min, refresh tokens rotate and blacklist after rotation. Admin, Operator, Courier, and Targetolog gates enforce 2-step Telegram OTP authentication.
- **Public QR verification:** Returns order metadata only with zero customer PII.
- **Static frontend serving:** `serve_nextjs()` enforces `Path.resolve().is_relative_to(out_root)` against directory traversal.
- **API Docs:** OpenAPI/Swagger UI disabled in production unless `EXPOSE_API_DOCS=True`.

---

## 4. Files Modified / Added

- `backend/apps/common/middleware.py` — Implemented `SecurityHeadersMiddleware` (CSP, Permissions-Policy, CORP, auth `no-store`, `/media/` non-image `Content-Disposition: attachment`).
- `backend/config/settings/base.py` — Registered `SecurityHeadersMiddleware`, added `DATA_UPLOAD_MAX_MEMORY_SIZE` / `FILE_UPLOAD_MAX_MEMORY_SIZE` (10 MB), added `checkout` (`20/min`) and `otp` (`8/min`) throttle rates, added `CONTENT_SECURITY_POLICY_REPORT_ONLY` toggle.
- `backend/apps/common/validators.py` — Added `validate_uploaded_image()` (`.jpg/.jpeg/.png/.webp`, 5 MB max, MIME check, Pillow `verify()`).
- `backend/apps/authentication/serializers.py` — Validated `avatar` uploads.
- `backend/apps/products/serializers.py` — Validated `Brand.logo`, `Category.image`, `AdminProductWriteSerializer.uploaded_images`, `MultiProductImageUploadSerializer.images`.
- `backend/apps/settings_app/serializers.py` — Validated `StoreSetting.store_logo`.
- `backend/apps/products/views.py` — Scoped `AdminProductViewSet.orders()` to `operator.assigned_region`.
- `backend/apps/couriers/views.py` — Scoped `AdminCouriersFinanceSummaryView`, `AdminCourierFinanceDetailView`, `AdminRecordCourierPaymentView`, and `AdminScanHistoryView` to `operator.assigned_region`.
- `backend/apps/orders/views.py` — Added `throttle_scope = "checkout"` to `CheckoutView`.
- `frontend/next.config.mjs` — Added `poweredByHeader: false` and `productionBrowserSourceMaps: false`.
- `frontend/src/app/(shop)/privacy/page.tsx` — Added Uzbek Privacy Policy page.
- `frontend/src/components/shop/Footer.tsx` — Added link to `/privacy`.
- `backend/apps/common/tests/__init__.py` & `backend/apps/common/tests/test_security_audit.py` — Added automated non-destructive security audit tests.

---

## 5. Content-Security-Policy (CSP) Notes

Implemented CSP header:
```
default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https://mt0.google.com https://mt1.google.com https://mt2.google.com https://mt3.google.com;
font-src 'self' data:;
connect-src 'self' https://geocode.arcgis.com https://photon.komoot.io https://ipwho.is;
media-src 'self' blob:;
worker-src 'self' blob:;
object-src 'none';
base-uri 'self';
frame-ancestors 'none';
form-action 'self';
upgrade-insecure-requests
```

- `'unsafe-eval'` is **NOT** allowed.
- `'unsafe-inline'` in `script-src` is required because **Next.js 15 static HTML export** emits inline hydration scripts (`self.__next_f.push(...)`) without per-request nonces. Removing it in static export mode would break client hydration across the entire site.
- If you ever want to test CSP without enforcing it first, set `CONTENT_SECURITY_POLICY_REPORT_ONLY=True` in Railway environment variables.
- `Permissions-Policy: camera=(self), geolocation=(self), microphone=(), payment=(), usb=()` preserves the courier QR/barcode scanner (`camera`) and checkout map location picker (`geolocation`).

---

## 6. Dependencies & Vulnerability Scan

### Frontend (`npm audit --omit=dev`)
| Package | Installed Range | Advisory | Severity | Action |
|---------|-----------------|----------|----------|--------|
| `postcss` (nested in `next`) | `<=8.5.22` | `GHSA-qx2v-qp2m-jg93` (XSS in CSS stringify), `GHSA-6g55-p6wh-862q` / `GHSA-fxqj-rqcc-2cmp` / `GHSA-r28c-9q8g-f849` (build-time `sourceMappingURL` `.map` file read) | High (build-time only) | Deferred — fix requires major `next@16.5.3` upgrade (potential breaking changes with Next.js 15 static export). Not exposed to user-supplied CSS at runtime. |
| `next` | `15.5.29` (transitive via `postcss`) | Transitive only | Moderate | Plan scheduled upgrade to Next.js 16 on staging before production. |

### Backend (installed versions in `.venv`)
- `Django==5.2.19`
- `djangorestframework==3.16.1`
- `djangorestframework-simplejwt==5.5.1`
- `django-cors-headers==4.9.0`
- `django-filter==25.2`
- `drf-spectacular==0.29.0`
- `pillow==12.3.0`
- `psycopg==3.3.9` / `psycopg-binary==3.3.9`
- `PyJWT==2.15.1`
- `whitenoise==6.12.0`
- `qrcode==8.2`
- `redis==8.2.0`

*Note:* `pip-audit` was not installed in the local `.venv`. Run `uvx pip-audit -r backend/requirements.txt` in CI or locally when convenient for continuous CVE monitoring.

---

## 7. Payment Architecture & PCI DSS Note

RivoMall **does not** currently process or store online bank card payments (no card input forms, no card numbers, no CVV/CVC, no third-party payment gateway scripts loaded in the browser). Payments are collected upon delivery (**Naqd pul** or **Karta orqali** via the courier).

- Do **not** claim PCI DSS certification.
- If online card payments (e.g., Payme, Click, Uzum) are added later, use hosted redirect/checkout pages or the provider's official tokenized SDK and re-evaluate PCI DSS Req. 6.4 (SRI/script inventory) and CSP `script-src`/`frame-src`.

---

## 8. Tests Performed & Verification

- **Django System Check:** `manage.py check --settings=config.settings.local` → **`System check identified no issues (0 silenced).`**
- **Django Automated Security & Regression Suite:**
  - Command: `manage.py test apps.common.tests apps.authentication apps.orders.tests.test_regional_routing apps.orders.tests.test_targetolog --settings=config.settings.local`
  - Result: **`Ran 45 tests — OK` (0 failures, 0 errors)**
  - Covered:
    - Security headers (`Content-Security-Policy`, `Permissions-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy`, no `unsafe-eval`)
    - Auth endpoint `Cache-Control: no-store`
    - Unauthenticated & invalid JWT rejection (`401`)
    - Customer-to-customer IDOR isolation (`404`/`403`)
    - Operator cross-region IDOR protection on product orders & courier finance/payments (`200` scoped / `403` blocked)
    - Public QR verification PII hiding
    - Uploaded image validation (rejects `.php`, `.svg`, `.html`, fake JPEG bytes, >5 MB; accepts valid PNG)
    - SQLi-like search input safety & path traversal protection
    - All existing authentication, regional routing, and Targetolog tests
- **Next.js Production Build:** `npm run build` → **Succeeded (`39/39` static pages, including `/privacy`)**
- **Frontend Dependency Audit:** `npm audit --omit=dev` → 2 advisories documented (`postcss <= 8.5.22` nested inside `next@15.5.29`, build-time only).

---

## 9. Remaining Risks & Manual Actions Required

1. **DNSSEC (`rivomall.uz`):** Enable DNSSEC in your domain registrar / DNS provider panel (cannot be changed from code).
2. **Anti-scraping / Bot Protection:** Optionally place `rivomall.uz` behind Cloudflare (Free/Pro tier) for managed WAF rules, bot fight mode, and DDoS absorption without impacting legitimate customers.
3. **JWT Storage (`localStorage`):** Tokens are currently stored in `localStorage` for static-export cross-page compatibility. This is why strict CSP, zero `dangerouslySetInnerHTML`, and image upload validation are critical. A future architectural option is moving tokens to `HttpOnly` cookies (requires CORS/CSRF refactor).
4. **Next.js 16 Upgrade:** Schedule a separate staging upgrade to `next@16.5.3+` to clear the build-time `postcss` advisory cleanly.
5. **Privacy Policy Legal Review:** Add your registered business entity name, STIR/INN (if applicable), and confirm compliance with Uzbekistan's Law on Personal Data (`ZRU-547`).
6. **Public Footer Links:** The storefront footer currently links to `/kuryermanagement`, `/operatormanagement`, and `/rivomallmanagementadmin/gate`. They are protected by 2FA Telegram OTP, so access is secure, though removing direct public links to the admin gate from the footer is an optional hardening improvement.
7. **Media Storage Persistence:** On Railway, ensure `MEDIA_ROOT` is mounted on a persistent Volume (or migrated to S3/R2 object storage) so uploaded product images survive redeploys.

---

## 10. Railway Environment Variables Checklist

Confirm these variables are set in Railway (never commit values to Git):

| Variable | Recommended Value |
|----------|-------------------|
| `DJANGO_SECRET_KEY` | Strong random secret (≥ 50 chars) |
| `DJANGO_DEBUG` | `False` |
| `DJANGO_ALLOWED_HOSTS` | `rivomall.uz,www.rivomall.uz` |
| `CORS_ALLOWED_ORIGINS` | `https://rivomall.uz,https://www.rivomall.uz` |
| `CSRF_TRUSTED_ORIGINS` | `https://rivomall.uz,https://www.rivomall.uz` |
| `DATABASE_URL` | Neon PostgreSQL connection string (`?sslmode=require`) |
| `BOT_API_SECRET` | Strong random secret (≥ 32 chars) |
| `EXPOSE_API_DOCS` | `False` |
| `DJANGO_SECURE_SSL_REDIRECT` | `True` |
| `CONTENT_SECURITY_POLICY_REPORT_ONLY` | `False` (or `True` temporarily to test) |
| `REDIS_URL` | Optional (recommended for multi-worker shared rate-limit/OTP cache) |

---

## 11. Deployment Instructions

1. Review the diff (`git status`, `git diff`).
2. Commit and push to `main` (triggers automatic Railway redeploy).
3. After deploy, verify in browser:
   - Homepage, product detail page, cart, checkout map picker (`LocationPickerMap`), `/privacy`.
   - Courier QR scanner (`camera` permission still works).
   - Response headers on `https://rivomall.uz/` include `Content-Security-Policy` and `Permissions-Policy` without console errors.
