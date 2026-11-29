import React from "react";
import { Footer } from "@/components/shop/Footer";
import { MobileBottomNav } from "@/components/shop/MobileBottomNav";
import { Navbar } from "@/components/shop/Navbar";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1 pb-4 md:pb-0">{children}</main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
