import { StaffGateLogin } from "@/components/auth/StaffGateLogin";

export default function OperatorManagementLoginPage() {
  return (
    <StaffGateLogin
      role="OPERATOR"
      badge="Operator boshqaruv paneli"
      title="Operator kirishi"
      subtitle="Login va parolingizni kiriting — Telegramingizga kod yuboriladi"
      loginPlaceholder="operator_login yoki +998xxxxxxxxx"
      footerText="Faqat ro‘yxatdan o‘tgan operatorlar uchun"
      requestCodeEndpoint="/auth/operator-gate/request-code/"
      verifyCodeEndpoint="/auth/operator-gate/verify-code/"
      redirectTo="/operator"
      accent="indigo"
    />
  );
}
