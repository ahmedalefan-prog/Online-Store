import { ReturnScreen } from "@/components/screens/ReturnScreen";
import { orderParams } from "@/lib/params";

export function generateStaticParams() { return orderParams(); }
export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  return <ReturnScreen number={Number(number)} />;
}
