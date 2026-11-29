import { ProductDetailClient } from "./ProductDetailClient";

export function generateStaticParams() {
  return [{ slug: "_" }];
}

export default function ProductDetailPage() {
  return <ProductDetailClient />;
}
