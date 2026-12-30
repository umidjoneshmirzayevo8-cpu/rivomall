# RivoMall — Railway ga joylashtirish qo‘llanmasi

Loyiha **Railway** da 3 ta servis sifatida ishlaydi:
1. **Postgres** (Railway PostgreSQL bazasi)
2. **Web (RivoMall Sayt + Backend API)** — repo ildizidagi `Dockerfile` va `railway.toml` orqali
3. **Telegram Bot** — `bot/` papkasidagi `bot/Dockerfile` va `bot/railway.toml` orqali

---

## 1-qadam: PostgreSQL qo‘shish
1. Railway loyihangizda **+ New → Database → Add PostgreSQL** ni tanlang.
2. Railway avtomatik ravishda `DATABASE_URL` o‘zgaruvchisini yaratadi.

---

## 2-qadam: Asosiy Web servisni (Sayt + Backend) ulash
1. **+ New → GitHub Repo** dan `rivomall` reposini tanlang (**Root Directory**: bo‘sh / `/`).
2. Railway `railway.toml` va `Dockerfile` ni avtomatik topadi (Next.js frontendni build qilib, Django + Gunicorn orqali bitta domen ostida ishga tushiradi).
3. **Variables** bo‘limiga quyidagilarni kiriting:
   - `DJANGO_ENV` = `production`
   - `DJANGO_SECRET_KEY` = kamida 50 belgili tasodifiy maxfiy kalit
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `BOT_API_SECRET` = kuchli maxfiy kalit (Bot bilan bir xil bo‘lishi shart)
   - `TELEGRAM_BOT_TOKEN` = `@BotFather` dan olingan bot tokeni
   - `TELEGRAM_ADMIN_CHAT_ID` = admin Telegram ID si (masalan: `123456789`)
   - `INITIAL_ADMIN_LOGIN` = `RivoMalluz`
   - `INITIAL_ADMIN_PASSWORD` = admin parolingiz (birinchi ishga tushganda bazada admin yaratadi)
   - `INITIAL_ADMIN_TELEGRAM_ID` = admin Telegram ID si
   - `MEDIA_ROOT` = `/app/media`
   - `NEXT_PUBLIC_SITE_URL` = `https://<sizning-domeningiz>` (Google Search Console va OpenGraph uchun)
   - `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` = `<GSC-tasdiqlash-kodi>` (Google Search Console dan olinadi)
4. **Volume qo‘shish (rasmlar o‘chib ketmasligi uchun):**
   - Service → **Settings / Volumes → Add Volume** → Mount Path: `/app/media`.
5. **Networking → Generate Domain** tugmasini bosing (masalan: `rivomall.up.railway.app`). Railway `RAILWAY_PUBLIC_DOMAIN` ni avtomatik uzatadi.

---

## 3-qadam: Telegram Bot servisini ulash
1. **+ New → GitHub Repo** dan yana `rivomall` reposini tanlang.
2. **Settings → Root Directory** ni `/bot` qilib belgilang.
3. **Variables** bo‘limiga kiriting:
   - `TELEGRAM_BOT_TOKEN` = xuddi shu bot tokeni
   - `BOT_API_SECRET` = Web servisdagi `BOT_API_SECRET` bilan **bir xil**
   - `BACKEND_API_URL` = `https://<sizning-web-domeningiz>.up.railway.app/api/v1` (yoki `http://${{<web-service-name>.RAILWAY_PRIVATE_DOMAIN}}:8080/api/v1`)
   - `WEB_STORE_URL` = `https://<sizning-web-domeningiz>.up.railway.app`

---

## 4-qadam: Google Search Console ga ulash
1. [Google Search Console](https://search.google.com/search-console) ga kiring va domeningizni qo‘shing.
2. **HTML tag** usulini tanlang, `content="..."` qiymatini Railway Web servisdagi `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` o‘zgaruvchisiga qo‘ying va qayta deploy qiling.
3. **Verify** tugmasini bosing.
4. **Sitemaps** bo‘limiga `sitemap.xml` ni yuboring (`https://<domen>/sitemap.xml`).

---

## Muhim URL lar (sayt ishga tushgandan so‘ng)
- Do‘kon: `https://<domen>/`
- Robots.txt: `https://<domen>/robots.txt`
- Sitemap.xml: `https://<domen>/sitemap.xml`
- Admin panelga kirish: `https://<domen>/rivomallmanagementadmin/gate/`
- Admin Target Analitika: `https://<domen>/rivomallmanagementadmin/target-analytics/`
- Admin Targetologlar: `https://<domen>/rivomallmanagementadmin/targetologs/`
- Targetolog paneliga kirish: `https://<domen>/targetmanagement/`
- Operator paneliga kirish: `https://<domen>/operatormanagement/`
- Kuryer paneliga kirish: `https://<domen>/kuryermanagement/`
- API Healthcheck: `https://<domen>/api/v1/health/`
