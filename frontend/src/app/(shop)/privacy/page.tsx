import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Maxfiylik siyosati",
  description:
    "RivoMall internet-do‘konida shaxsiy ma’lumotlarni yig‘ish, saqlash, himoya qilish va ulardan foydalanish tartibi.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-sm sm:p-10 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-600 dark:text-orange-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-zinc-900 sm:text-3xl dark:text-white">
              Maxfiylik siyosati
            </h1>
            <p className="text-xs text-zinc-500">
              Oxirgi yangilanish: 2027-yil 2-yanvar
            </p>
          </div>
        </div>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
          <section>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              1. Qanday ma’lumotlar yig‘iladi?
            </h2>
            <p className="mt-2">
              RivoMall platformasida buyurtma berish va xizmatlardan foydalanish
              jarayonida quyidagi ma’lumotlar qayta ishlanishi mumkin:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Ism va familiya;</li>
              <li>Asosiy va qo‘shimcha telefon raqami;</li>
              <li>Yetkazib berish viloyati, shahri, manzili va mo‘ljal;</li>
              <li>Ixtiyoriy ravishda tanlangan xarita koordinatalari (geolokatsiya);</li>
              <li>Telegram akkaunt identifikatori (ID) va foydalanuvchi nomi (agar bot orqali bog‘langan bo‘lsa);</li>
              <li>Buyurtmalar tarixi va tanlangan to‘lov usuli (naqd yoki yetkazib berishda karta);</li>
              <li>Reklama samaradorligini o‘lchash uchun UTM parametrlari (masalan, <code>utm_source</code>, <code>utm_campaign</code>).</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              2. Ma’lumotlardan foydalanish maqsadlari
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Buyurtmalarni qabul qilish, tasdiqlash va kuryer orqali yetkazib berish;</li>
              <li>Buyurtma holati bo‘yicha Telegram yoki telefon orqali xabardor qilish;</li>
              <li>Foydalanuvchi hisobiga kirishni himoya qilish va parolni tiklash;</li>
              <li>Xizmat sifatini yaxshilash va umumlashtirilgan reklama statistikasini yuritish;</li>
              <li>Mijozlarni qo‘llab-quvvatlash va murojaatlarga javob berish.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              3. To‘lov ma’lumotlari xavfsizligi
            </h2>
            <p className="mt-2">
              RivoMall veb-sayti foydalanuvchilarning bank karta raqamlari,
              CVV/CVC kodlari yoki PIN-kodlarini to‘plamaydi va saqlamaydi.
              To‘lovlar buyurtmani qabul qilish vaqtida naqd pul yoki kuryer
              orqali amalga oshiriladi.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              4. Uchinchi tomon xizmatlari
            </h2>
            <p className="mt-2">
              Platformaning barqaror ishlashi uchun quyidagi texnik xizmatlardan
              foydalaniladi:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Telegram Bot API (tasdiqlash kodlari va buyurtma bildirishnomalari uchun);</li>
              <li>Bulutli hosting va PostgreSQL ma’lumotlar bazasi infratuzilmasi;</li>
              <li>Xarita va manzil qidiruv xizmatlari (Google Maps, ArcGIS, Photon/OpenStreetMap).</li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              5. Ma’lumotlarni saqlash muddati va himoya choralari
            </h2>
            <p className="mt-2">
              Shaxsiy ma’lumotlar faqat buyurtmalarni bajarish, hisob-kitob va
              qonuniy majburiyatlarni ado etish uchun zarur bo‘lgan muddatda
              saqlanadi. Barcha aloqa HTTPS shifrlash protokoli orqali himoyalanadi,
              parollar esa xavfsiz xesh algoritmlari bilan saqlanadi.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              6. Foydalanuvchi huquqlari
            </h2>
            <p className="mt-2">
              Siz o‘zingizga tegishli shaxsiy ma’lumotlarni ko‘rish, tuzatish
              yoki o‘chirishni so‘rash huquqiga egasiz. Buning uchun qo‘llab-quvvatlash
              xizmatimizga murojaat qiling.
            </p>
          </section>

          <section>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              7. Bog‘lanish
            </h2>
            <p className="mt-2">
              Maxfiylik siyosati yoki shaxsiy ma’lumotlaringiz bo‘yicha savollar
              uchun{" "}
              <Link href="/contact" className="font-semibold text-orange-600 hover:underline">
                Aloqa sahifasi
              </Link>{" "}
              orqali yoki <code>support@rivomall.uz</code> manziliga murojaat
              qilishingiz mumkin.
            </p>
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              Eslatma: Ushbu hujjat loyihaning texnik arxitekturasiga asoslangan
              boshlang‘ich maxfiylik siyosati hisoblanadi. Yuridik shaxs nomi,
              STIR va mahalliy qonunchilik talablarini yakuniy tasdiqlash uchun
              huquqshunos bilan ko‘rib chiqish tavsiya etiladi.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
