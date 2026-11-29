import { Placeholder } from "@/components/Placeholder";
import { supplierParams } from "@/lib/params";

export function generateStaticParams() { return supplierParams(); }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await params;
  return <Placeholder back="/suppliers" title="تأمین‌کننده" purpose="مشخصات تأمین‌کننده و سابقهٔ خریدهای او." bullets={["تلفن و توضیحات", "فهرست خریدها (مبالغ در حالت حریم خصوصی پنهان است)", "دکمهٔ «دریافت کالا»"]} />;
}
