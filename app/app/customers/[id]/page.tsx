import { CustomerScreen } from "@/components/screens/CustomerScreen";
import { customerParams } from "@/lib/params";

export function generateStaticParams() { return customerParams(); }
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerScreen id={id} />;
}
