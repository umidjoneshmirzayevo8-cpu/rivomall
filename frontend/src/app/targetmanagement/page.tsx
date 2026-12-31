"use client";

import { StaffGateLogin } from "@/components/auth/StaffGateLogin";

export default function TargetologLoginPage() {
  return (
    <StaffGateLogin
      role="TARGETOLOG"
      badge="Targetolog Paneli"
      title="Targetolog kirish"
      subtitle="Admin bergan login va parolni kiriting, so‘ng Telegram kodingiz bilan tasdiqlang"
      loginPlaceholder="target1 yoki +99890..."
      footerText="Faqat tasdiqlangan targetologlar uchun • RivoMall Target Management"
      requestCodeEndpoint="/auth/target-gate/request-code/"
      verifyCodeEndpoint="/auth/target-gate/verify-code/"
      redirectTo="/target"
      accent="pink"
    />
  );
}
