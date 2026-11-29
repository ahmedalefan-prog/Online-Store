import { Placeholder } from "@/components/Placeholder";

export function generateStaticParams() { return ["pu-001", "pu-002", "pu-003"].map((id) => ({ id })); }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await params;
  return <Placeholder back="/suppliers" title="جزئیات خرید" purpose="اقلام و جمع یک خرید ثبت‌شده. این صفحه با رمز حریم خصوصی باز می‌شود." bullets={["اقلام، تعداد و بهای واحد", "هزینه‌های جانبی", "روش پرداخت"]} />;
}
