"use client";
import { Placeholder } from "@/components/Placeholder";
import { Divided, Row, Section } from "@/components/ui";
import { customerDebt } from "@/lib/data/orders";
import { useData } from "@/lib/data/store";
import { Money } from "@/components/ui";

export function CustomersPlaceholder() {
  const { customers, orders } = useData();
  return (
    <Placeholder title="مشتریان" purpose="فهرست مشتریان با مانده بدهی و فیلتر «بدهکار» و «معوق»." bullets={["جستجو با نام یا تلفن", "فیلتر: دارای بدهی، معوق", "افزودن مشتری"]}>
      <Section title="نمونه مشتریان (برای ورود به صفحهٔ مشتری)">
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
