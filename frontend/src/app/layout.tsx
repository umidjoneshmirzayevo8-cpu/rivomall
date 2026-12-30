import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { UtmTracker } from "@/components/analytics/UtmTracker";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["400", "500", "600", "700", "800"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://rivomall.uz";
const googleVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || undefined;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "RivoMall — Zamonaviy Online Savdo Platformasi",
    template: "%s | RivoMall",
  },
  description:
    "Premium sifatli mahsulotlar, tezkor kuryerlik yetkazib berish va Telegram bot bilan integratsiyalashgan e-commerce ekotizimi.",
  keywords: [
    "RivoMall",
    "online do'kon",
    "internet magazin",
    "O'zbekiston",
    "yetkazib berish",
    "smartfon",
    "noutbuk",
    "gadjetlar",
  ],
  openGraph: {
    type: "website",
    locale: "uz_UZ",
    siteName: "RivoMall",
    title: "RivoMall — Zamonaviy Online Savdo Platformasi",
    description:
      "Premium sifatli mahsulotlar va O‘zbekiston bo‘ylab tezkor yetkazib berish.",
  },
  robots: {
    index: true,
    follow: true,
  },
  ...(googleVerification
    ? {
        verification: {
          google: googleVerification,
        },
      }
    : {}),
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uz" suppressHydrationWarning className={jakarta.variable}>
      <body className="font-sans antialiased">
        <Providers>
          <UtmTracker />
          {children}
        </Providers>
      </body>
    </html>
  );
}
