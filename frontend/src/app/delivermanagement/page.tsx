"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DeliverManagementRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/kuryermanagement");
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
      Yo‘naltirilmoqda...
    </div>
  );
}
