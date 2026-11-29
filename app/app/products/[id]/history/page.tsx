import { StockHistoryScreen } from "@/components/screens/StockHistoryScreen";
import { productParams } from "@/lib/params";

export function generateStaticParams() { return productParams(); }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StockHistoryScreen id={id} />;
}
