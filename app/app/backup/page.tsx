"use client";
// S30 is folded into Settings (backup section): this route only forwards there.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Screen, DetailHeader } from "@/components/Shell";
import { Empty } from "@/components/ui";
import { useSession } from "@/lib/session";

export default function Page() {
  const { tr } = useSession();
  const router = useRouter();
  useEffect(() => { router.replace("/settings/"); }, [router]);
  return <Screen header={<DetailHeader title={tr("پشتیبان‌گیری")} backHref="/more" />}><Empty text={tr("در حال رفتن به تنظیمات پشتیبان‌گیری…")} icon="archive" /></Screen>;
}
