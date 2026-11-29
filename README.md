# RivoMall — Full-Stack E-Commerce Platform & Telegram Bot

Zamonaviy, modulli va production-ready online savdo ekotizimi:
1. **Customer Website** (`frontend/`) — Next.js, TypeScript, Tailwind CSS, Framer Motion, Lucide Icons
2. **Admin Dashboard** (`frontend/src/app/admin/`) — Statistika, Mahsulotlar (multi-image), Buyurtmalar, Kuryerlar, Mijozlar, Do‘kon sozlamalari
3. **Courier Dashboard** (`frontend/src/app/courier/`) — Kuryerga biriktirilgan buyurtmalar, status yangilash, QR kod tekshirish
4. **Telegram Bot** (`bot/`) — Aiogram 3, katalog, savat, buyurtma berish (Naqd/Karta), status bildirishnomalari
5. **Unified Backend + Frontend Host** (`backend/`) — Django, Django REST Framework, SimpleJWT, `drf-spectacular` Swagger, QR Code Engine va Next.js static export'ni yagona `http://127.0.0.1:8000/` manzilda taqdim etadi

---

## 1. Yagona Serverni Ishga Tushirish (Frontend + Backend — `127.0.0.1:8000`)

Endi ham frontend, ham backend bitta `python manage.py runserver` komandasi bilan ishlaydi:

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py createsuperuser
.\.venv\Scripts\python.exe manage.py runserver
```

Asosiy manzillar:
- Customer Website: `http://127.0.0.1:8000/`
- Admin Dashboard: `http://127.0.0.1:8000/admin/`
- Courier Dashboard: `http://127.0.0.1:8000/courier/`
- API Docs (Swagger UI): `http://127.0.0.1:8000/api/docs/`
- Health Check: `http://127.0.0.1:8000/api/v1/health/`
- Django Admin: `http://127.0.0.1:8000/django-admin/`

---

## 2. Frontendni Qayta Build Qilish (faqat frontend kodi o‘zgartirilganda)

Frontend `frontend/out/` papkasiga static export qilinadi va Django uni to‘g‘ridan-to‘g‘ri uzatadi:

```powershell
cd frontend
npm run build
```

Alohida hot-reload rejimida ishlatish uchun ixtiyoriy ravishda `npm run dev` (`http://localhost:3000`) ham ishlayveradi.

---

## 3. Telegram Botni Ishga Tushirish (Aiogram 3)

1. `bot/.env` va `backend/.env` fayllariga BotFather'dan olingan `TELEGRAM_BOT_TOKEN` ni va bir xil `BOT_API_SECRET` kalitini kiriting.
2. Botni ishga tushiring:
   ```powershell
   cd bot
   .\.venv\Scripts\python.exe main.py
   ```

---

## 4. Docker Compose orqali ishga tushirish

```bash
docker compose up --build -d
```
