import { StaffGateLogin } from "@/components/auth/StaffGateLogin";

export default function KuryerManagementLoginPage() {
  return (
    <StaffGateLogin
      role="COURIER"
      badge="Kuryer boshqaruv paneli"
      title="Kuryer kirishi"
      subtitle="Login va parolingizni kiriting — Telegramingizga kod yuboriladi"
      loginPlaceholder="kuryer_login yoki +998xxxxxxxxx"
      footerText="Faqat ro‘yxatdan o‘tgan kuryerlar uchun"
      requestCodeEndpoint="/auth/courier-gate/request-code/"
      verifyCodeEndpoint="/auth/courier-gate/verify-code/"
      redirectTo="/courier"
      accent="emerald"
    />
  );
}
