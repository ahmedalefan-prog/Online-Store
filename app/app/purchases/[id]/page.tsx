import { PurchaseDetailScreen } from "@/components/screens/PurchaseDetailScreen";
import { purchaseParams } from "@/lib/params";

export function generateStaticParams() { return purchaseParams(); }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PurchaseDetailScreen id={id} />;
}
