"""Tests for serving the Next.js static export, media, and deployment helpers."""
import os
from pathlib import Path
import shutil
import tempfile
from unittest.mock import patch

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase, override_settings

from apps.authentication.models import CustomUser, UserRole
from config.settings.base import _build_database_config


class NextJsFrontendServingTests(SimpleTestCase):
    def setUp(self):
        self.temp_out = Path(tempfile.mkdtemp())
        (self.temp_out / "_next" / "static" / "chunks").mkdir(parents=True)
        (self.temp_out / "admin" / "products").mkdir(parents=True)
        (self.temp_out / "courier" / "scan").mkdir(parents=True)
        (self.temp_out / "products" / "_").mkdir(parents=True)
        (self.temp_out / "verify-order" / "_").mkdir(parents=True)

        (self.temp_out / "index.html").write_text("<html>home</html>", encoding="utf-8")
        (self.temp_out / "404.html").write_text("<html>not found</html>", encoding="utf-8")
        (self.temp_out / "admin" / "index.html").write_text("<html>admin</html>", encoding="utf-8")
        (self.temp_out / "admin" / "products" / "index.html").write_text(
            "<html>admin-products</html>", encoding="utf-8"
        )
        (self.temp_out / "courier" / "index.html").write_text("<html>courier</html>", encoding="utf-8")
        (self.temp_out / "courier" / "scan" / "index.html").write_text(
            "<html>courier-scan</html>", encoding="utf-8"
        )
        (self.temp_out / "products" / "index.html").write_text(
            "<html>products</html>", encoding="utf-8"
        )
        (self.temp_out / "products" / "_" / "index.html").write_text(
            "<html>product-detail</html>", encoding="utf-8"
        )
        (self.temp_out / "products" / "_" / "index.txt").write_text(
            "0:{}", encoding="utf-8"
        )
        (self.temp_out / "verify-order" / "_" / "index.html").write_text(
            "<html>verify-order</html>", encoding="utf-8"
        )
        (self.temp_out / "verify-order" / "_" / "index.txt").write_text(
            "0:{}", encoding="utf-8"
        )
        (self.temp_out / "_next" / "static" / "chunks" / "app.js").write_text(
            "console.log('ok');", encoding="utf-8"
        )

    def tearDown(self):
        shutil.rmtree(self.temp_out, ignore_errors=True)

    def test_serves_root_and_app_routes(self):
        with override_settings(FRONTEND_OUT_DIR=self.temp_out):
            home = self.client.get("/")
            self.assertEqual(home.status_code, 200)
            self.assertIn("text/html", home["Content-Type"])
            self.assertEqual(home["Cache-Control"], "no-cache")
            self.assertEqual(b"".join(home.streaming_content), b"<html>home</html>")

            for route, expected in [
                ("/admin/", b"<html>admin</html>"),
                ("/admin/products/", b"<html>admin-products</html>"),
                ("/courier/", b"<html>courier</html>"),
                ("/courier/scan/", b"<html>courier-scan</html>"),
                ("/products/", b"<html>products</html>"),
            ]:
                resp = self.client.get(route)
                self.assertEqual(resp.status_code, 200, route)
                self.assertEqual(b"".join(resp.streaming_content), expected)

    def test_redirects_missing_trailing_slash_preserving_query(self):
        with override_settings(FRONTEND_OUT_DIR=self.temp_out):
            resp = self.client.get("/products?category=phones")
            self.assertEqual(resp.status_code, 302)
            self.assertEqual(resp["Location"], "/products/?category=phones")

            admin_resp = self.client.get("/admin")
            self.assertEqual(admin_resp.status_code, 302)
            self.assertEqual(admin_resp["Location"], "/admin/")

    def test_serves_dynamic_route_shells_and_rsc_payloads(self):
        with override_settings(FRONTEND_OUT_DIR=self.temp_out):
            prod_html = self.client.get("/products/macbook-air-m3/")
            self.assertEqual(prod_html.status_code, 200)
            self.assertEqual(
                b"".join(prod_html.streaming_content), b"<html>product-detail</html>"
            )

            prod_txt = self.client.get("/products/macbook-air-m3/index.txt")
            self.assertEqual(prod_txt.status_code, 200)
            self.assertEqual(b"".join(prod_txt.streaming_content), b"0:{}")

            qr_html = self.client.get("/verify-order/abc.def/")
            self.assertEqual(qr_html.status_code, 200)
            self.assertEqual(
                b"".join(qr_html.streaming_content), b"<html>verify-order</html>"
            )

            qr_redir = self.client.get("/verify-order/abc.def")
            self.assertEqual(qr_redir.status_code, 302)
            self.assertEqual(qr_redir["Location"], "/verify-order/abc.def/")

    def test_serves_static_chunks_with_immutable_cache(self):
        with override_settings(FRONTEND_OUT_DIR=self.temp_out):
            asset = self.client.get("/_next/static/chunks/app.js")
            self.assertEqual(asset.status_code, 200)
            self.assertIn("javascript", asset["Content-Type"])
            self.assertEqual(asset["Cache-Control"], "public, max-age=31536000, immutable")
            self.assertEqual(b"".join(asset.streaming_content), b"console.log('ok');")

    def test_blocks_path_traversal_and_reserved_prefixes(self):
        with override_settings(FRONTEND_OUT_DIR=self.temp_out):
            traversal = self.client.get("/../manage.py")
            self.assertEqual(traversal.status_code, 404)

            api_missing = self.client.get("/api/v1/does-not-exist/")
            self.assertEqual(api_missing.status_code, 404)
            self.assertNotIn(b"<html>", api_missing.content)

            unknown = self.client.get("/non-existent-page/")
            self.assertEqual(unknown.status_code, 404)
            self.assertEqual(b"".join(unknown.streaming_content), b"<html>not found</html>")

    def test_returns_503_when_frontend_build_is_missing(self):
        missing_dir = self.temp_out / "missing"
        with override_settings(FRONTEND_OUT_DIR=missing_dir):
            resp = self.client.get("/")
            self.assertEqual(resp.status_code, 503)
            self.assertIn(b"npm run build", resp.content)


class DeploymentReadinessTests(TestCase):
    def test_database_url_parsing_for_postgres(self):
        with patch.dict(
            os.environ,
            {
                "DATABASE_URL": "postgresql://postgres:s3cr3t%40pw@db.railway.internal:5432/railway?sslmode=require"
            },
            clear=False,
        ):
            cfg = _build_database_config()
            self.assertEqual(cfg["ENGINE"], "django.db.backends.postgresql")
            self.assertEqual(cfg["NAME"], "railway")
            self.assertEqual(cfg["USER"], "postgres")
            self.assertEqual(cfg["PASSWORD"], "s3cr3t@pw")
            self.assertEqual(cfg["HOST"], "db.railway.internal")
            self.assertEqual(cfg["PORT"], "5432")
            self.assertEqual(cfg["OPTIONS"]["sslmode"], "require")

    def test_ensure_superuser_bootstraps_once(self):
        with patch.dict(
            os.environ,
            {
                "INITIAL_ADMIN_LOGIN": "RivoMalluz",
                "INITIAL_ADMIN_PHONE": "+998901234500",
                "INITIAL_ADMIN_PASSWORD": "StrongAdminPassword123!",
            },
            clear=False,
        ):
            call_command("ensure_superuser")
            admin = CustomUser.objects.filter(username="RivoMalluz").first()
            self.assertIsNotNone(admin)
            self.assertEqual(admin.role, UserRole.SUPERADMIN)
            self.assertTrue(admin.check_password("StrongAdminPassword123!"))

            # Running a second time is idempotent
            call_command("ensure_superuser")
            self.assertEqual(CustomUser.objects.filter(username="RivoMalluz").count(), 1)

    def test_healthcheck_exempt_from_ssl_redirect(self):
        with override_settings(
            SECURE_SSL_REDIRECT=True,
            SECURE_REDIRECT_EXEMPT=[r"^api/v1/health/$"],
        ):
            resp = self.client.get("/api/v1/health/")
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.json()["status"], "ok")
