import { VerifyOrderClient } from "./VerifyOrderClient";

export function generateStaticParams() {
  return [{ token: "_" }];
}

export default function VerifyOrderQRPage() {
  return <VerifyOrderClient />;
}
