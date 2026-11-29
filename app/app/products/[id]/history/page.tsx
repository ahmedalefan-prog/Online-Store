import { Placeholder } from "@/components/Placeholder";
import { productParams } from "@/lib/params";

export function generateStaticParams() { return productParams(); }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Placeholder back={`/products/${id}`} title="تاریخچهٔ موجودی" purpose="هر حرکت موجودی یک تنوع: فروش، رزرو، خرید، مرجوعی و شمارش." bullets={["تاریخ، نوع حرکت و مرجع", "بهای واحد پنهان در حالت حریم خصوصی", "ثبت شمارش موجودی از همین‌جا"]} />;
}
