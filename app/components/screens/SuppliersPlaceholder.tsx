"use client";
import { Placeholder } from "@/components/Placeholder";
import { Divided, Row, Section } from "@/components/ui";
import { useSuppliers } from "@/lib/data/store";
import { useSession } from "@/lib/session";

export function SuppliersPlaceholder() {
  const { tr } = useSession();
  return (
    <Placeholder title={tr("تأمین‌کنندگان")} purpose={tr("فهرست تأمین‌کنندگان؛ افزودن و ویرایش.")} bullets={[tr("نام و تلفن"), tr("سابقهٔ خریدها"), tr("رفتن به «دریافت کالا»")]}>
      <Section title={tr("نمونه تأمین‌کنندگان")}>
        <Divided>{useSuppliers().map((s) => <Row key={s.id} href={`/suppliers/${s.id}`}>{s.name}</Row>)}</Divided>
      </Section>
    </Placeholder>
  );
}
