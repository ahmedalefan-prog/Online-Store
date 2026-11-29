"use client";
import { Placeholder } from "@/components/Placeholder";
import { Divided, Row, Section } from "@/components/ui";
import { useSuppliers } from "@/lib/data/store";

export function SuppliersPlaceholder() {
  return (
    <Placeholder title="تأمین‌کنندگان" purpose="فهرست تأمین‌کنندگان؛ افزودن و ویرایش." bullets={["نام و تلفن", "سابقهٔ خریدها", "رفتن به «دریافت کالا»"]}>
      <Section title="نمونه تأمین‌کنندگان">
        <Divided>{useSuppliers().map((s) => <Row key={s.id} href={`/suppliers/${s.id}`}>{s.name}</Row>)}</Divided>
      </Section>
    </Placeholder>
  );
}
