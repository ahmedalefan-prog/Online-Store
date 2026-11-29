import { SupplierScreen } from "@/components/screens/SupplierScreen";
import { supplierParams } from "@/lib/params";

export function generateStaticParams() { return supplierParams(); }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SupplierScreen id={id} />;
}
