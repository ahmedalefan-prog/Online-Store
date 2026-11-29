import { InstallmentsScreen } from "@/components/screens/InstallmentsScreen";
import { orderParams } from "@/lib/params";

export function generateStaticParams() { return orderParams(); }
export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return <InstallmentsScreen number={Number(number)} />;
}
