"use client";
import { Placeholder } from "@/components/Placeholder";
import { Divided, Row, Section } from "@/components/ui";
import { customerDebt } from "@/lib/data/orders";
import { useData } from "@/lib/data/store";
import { Money } from "@/components/ui";
import { useSession } from "@/lib/session";

export function CustomersPlaceholder() {
  const { tr } = useSession();
  const { customers, orders } = useData();
  return (
    <Placeholder title={tr("مشتریان")} purpose={tr("فهرست مشتریان با مانده بدهی و فیلتر «بدهکار» و «معوق».")} bullets={[tr("جستجو با نام یا تلفن"), tr("فیلتر: دارای بدهی، معوق"), tr("افزودن مشتری")]}>
      <Section title={tr("نمونه مشتریان (برای ورود به صفحهٔ مشتری)")}>
        <Divided>
          {customers.slice(0, 10).map((c) => {
            const d = customerDebt(orders, c.id);
            return <Row key={c.id} href={`/customers/${c.id}`} end={d > 0 ? <Money v={d} /> : null}>{c.name}</Row>;
          })}
        </Divided>
      </Section>
    </Placeholder>
  );
}
