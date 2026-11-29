"use client";
import type { ReactNode } from "react";
import { DetailHeader, Screen } from "./Shell";
import { Icon } from "./Icon";
import { Panel, Section } from "./ui";
import { useSession } from "@/lib/session";

/** Shared P2 page: title, purpose, what the final screen holds. */
export function Placeholder({ title, purpose, bullets, back = "/more", children }: { title: string; purpose: string; bullets: string[]; back?: string; children?: ReactNode }) {
  const { tr } = useSession();
  return (
    <Screen header={<DetailHeader title={tr(title)} backHref={back} />}>
      <Section>
        <Panel className="space-y-3 p-4">
          <p className="flex items-start gap-2 font-semibold"><Icon name="info" className="mt-1 text-muted" />{tr("این صفحه در نسخهٔ نهایی ساخته می‌شود")}</p>
          <p>{tr(purpose)}</p>
          <ul className="list-disc space-y-1 ps-5 text-sm text-muted">{bullets.map((b) => <li key={b}>{tr(b)}</li>)}</ul>
          <p className="text-sm text-muted">{tr("صفحهٔ نمونه، در مرحلهٔ بعد ساخته می‌شود.")}</p>
        </Panel>
      </Section>
      {children}
    </Screen>
  );
}
