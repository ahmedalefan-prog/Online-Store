import { EditOrderScreen } from "@/components/OrderEdit";
import { orderParams } from "@/lib/params";

export function generateStaticParams() { return orderParams(); }
export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return <EditOrderScreen number={Number(number)} />;
}
