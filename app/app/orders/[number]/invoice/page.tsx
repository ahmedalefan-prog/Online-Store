import { InvoiceScreen } from "@/components/screens/InvoiceScreen";
import { orderParams } from "@/lib/params";

export function generateStaticParams() { return orderParams(); }
export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return <InvoiceScreen number={Number(number)} />;
}
