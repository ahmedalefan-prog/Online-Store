"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Chip, Notice, NumberField, Panel, Row, Section, Segmented, Stepper, TextField, Divided, Sep } from "@/components/ui";
import { useActions, useData } from "@/lib/data/store";
import { PRINTERS, SHOP } from "@/lib/fixtures/shop";
import { toLatinDigits } from "@/lib/format";
import { diffDays, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import { PinSheet } from "@/components/PinSheet";

type Phase = "idle" | "running" | "ok" | "failed";

export default function SettingsPage() {
  const { t, fmt, lang, setLang, currency, setCurrency, digitsMode, setDigitsMode, settings, setSettings, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const data = useData();
  const actions = useActions();
  const [phase, setPhase] = useState<Phase>(state === "backup-running" ? "running" : state === "backup-ok" ? "ok" : state === "backup-failed" ? "failed" : "idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pinFlow, setPinFlow] = useState<"verify" | "new" | null>(state === "pin-change" ? "verify" : null);
  const [newPin, setNewPin] = useState({ a: "", b: "" });
  const [pairing, setPairing] = useState(false);
  const overdue = state === "backup-overdue";
  const last = overdue ? SHOP.overdueBackup : data.lastBackup;
  const days = diffDays(TODAY, last);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function runBackup() {
    setPhase("running");
    timer.current = setTimeout(() => {
      if (state === "backup-failed") { setPhase("failed"); return; }
      setPhase("ok");
      actions.backupDone();
      toast(t("set.backupOk"));
    }, 1800);
  }
  const saved = () => toast(t("set.saved"));
  const pinMismatch = newPin.a.length === 4 && newPin.b.length === 4 && newPin.a !== newPin.b;

  return (
    <Screen header={<DetailHeader title={t("set.title")} backHref="/more" />}>
      <Section title={t("set.backup")}>
        <Panel className="space-y-3 p-4">
          {phase === "failed" ? <Notice tone="danger">{t("set.backupFailed")}</Notice> : null}
          {overdue || (days >= 7 && phase !== "ok") ? <Notice tone="warn" icon="cloud">{t("home.backupOverdue", { days: fmt.id(days) })}</Notice> : null}
          <p className="flex items-center gap-2 font-bold"><Icon name={phase === "ok" || phase === "idle" ? "check" : "cloud"} size={20} />{t("set.backupLast", { date: fmt.date(phase === "ok" ? TODAY : last) })}</p>
          <div role="radiogroup" aria-label={t("set.interval")} className="flex gap-2">
            <Chip selected={settings.interval === "weekly"} onClick={() => { setSettings({ interval: "weekly" }); saved(); }}>{t("set.weekly")}</Chip>
            <Chip selected={settings.interval === "monthly"} onClick={() => { setSettings({ interval: "monthly" }); saved(); }}>{t("set.monthly")}</Chip>
          </div>
          <Button full size="lg" icon="cloud" loading={phase === "running"} onClick={runBackup} className="min-w-0">{phase === "running" ? t("set.backupRunning", { mb: fmt.id(SHOP.backupSizeMb) }) : t("set.backupNow")}</Button>
          <Button full variant="secondary" icon="download" onClick={() => toast("خروجی فایل پشتیبان آماده شد")}>{t("set.exportFile")}</Button>
          <Link href="/backup" className="inline-flex min-h-11 items-center font-bold text-accent underline">{t("set.restore")}</Link>
        </Panel>
      </Section>

      <Section title={t("set.language")}>
        <Segmented label={t("set.language")} value={lang} onChange={(l) => { setLang(l); }} options={[{ value: "fa", label: "فارسی" }, { value: "ar", label: "العربية" }]} />
        <p className="mt-2 text-sm text-muted">{t("set.langSample")}</p>
      </Section>

      <Section title={t("set.currency")}>
        <Segmented label={t("set.currency")} value={currency} onChange={(c) => { setCurrency(c); saved(); }} options={[{ value: "toman", label: "تومان" }, { value: "rial", label: "ریال" }]} />
        <p className="mt-2 text-sm text-muted">{currency === "toman" ? <>۲۵۰٬۰۰۰ تومان ↔ ۲٬۵۰۰٬۰۰۰ ریال</> : <>۲٬۵۰۰٬۰۰۰ ریال ↔ ۲۵۰٬۰۰۰ تومان</>}</p>
      </Section>

      <Section title={t("set.digits")}>
        <Segmented label={t("set.digits")} value={digitsMode} onChange={(m) => { setDigitsMode(m); saved(); }} options={[{ value: "local", label: t("set.digitsLocal") }, { value: "latin", label: t("set.digitsLatin") }]} />
        <p className="mt-2 text-sm text-muted">{fmt.money(1_250_000)}<Sep />{fmt.date(TODAY)}</p>
      </Section>

      <Section title={t("set.privacy")}>
        <Divided>
          <Row onClick={() => setPinFlow("verify")} icon="lock">{t("set.changePin")}</Row>
          <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
            <span className="font-medium">{t("set.autoLock", { n: fmt.id(settings.lockMinutes) })}</span>
            <Stepper label="دقیقهٔ قفل خودکار" value={settings.lockMinutes} min={1} max={60} onChange={(v) => { setSettings({ lockMinutes: v }); }} />
          </div>
        </Divided>
      </Section>

      <Section title={t("set.printer")}>
        <Panel className="space-y-2 p-4">
          <p className="flex items-center gap-2 font-bold"><Icon name="printer" className="text-muted" />{settings.printer ? `${settings.printer}، متصل` : "چاپگری جفت نشده است"}</p>
          <Button variant="secondary" onClick={() => setPairing(true)}>{t("set.pair")}</Button>
        </Panel>
      </Section>

      <Section title={t("set.shop")} className="space-y-3">
        <TextField label={t("set.shopName")} value={settings.shopName} onChange={(v) => setSettings({ shopName: v })} />
        <TextField label={t("set.shopPhone")} value={settings.shopPhone} onChange={(v) => setSettings({ shopPhone: v })} dir="ltr" />
        <TextField label={t("set.shopAddress")} value={settings.shopAddress} onChange={(v) => setSettings({ shopAddress: v })} />
        <TextField label={t("set.shopFooter")} value={settings.shopFooter} onChange={(v) => setSettings({ shopFooter: v })} />
        <Button variant="secondary" onClick={saved}>ذخیرهٔ مشخصات فروشگاه</Button>
      </Section>

      <Section>
        <NumberField label={t("set.lowDefault")} value={settings.lowDefault} onChange={(v) => setSettings({ lowDefault: v ?? 0 })} />
      </Section>

      <Sheet open={pairing} onClose={() => setPairing(false)} title={t("set.pair")}>
        <ul className="space-y-1 pt-2">
          {PRINTERS.map((p) => (
            <li key={p}><button type="button" onClick={() => { setSettings({ printer: p }); setPairing(false); toast(`${p} جفت شد`); }} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-start font-bold hover:bg-soft active:bg-line"><Icon name="printer" className="text-accent" /><bdi dir="ltr">{p}</bdi></button></li>
          ))}
        </ul>
        <p className="py-2 text-sm text-muted">جفت‌شدن بلوتوث در این نسخه شبیه‌سازی شده است.</p>
      </Sheet>

      <PinSheet open={pinFlow === "verify"} req={{ reason: "برای تغییر رمز، ابتدا رمز فعلی را وارد کنید", action: "ادامه و تعیین رمز جدید", onSuccess: () => setPinFlow("new") }} onClose={() => { if (pinFlow === "verify") setPinFlow(null); }} />
      <Sheet open={pinFlow === "new"} onClose={() => setPinFlow(null)} title="رمز جدید"
        footer={<Button full size="lg" disabled={newPin.a.length !== 4 || newPin.a !== newPin.b} onClick={() => { setPinFlow(null); setNewPin({ a: "", b: "" }); toast("رمز تغییر کرد (در نمونهٔ آزمایشی همان ۱۲۳۴ می‌ماند)"); }}>ثبت رمز جدید</Button>}>
        <div className="space-y-3 pt-2">
          <TextField label="رمز جدید (۴ رقم)" value={newPin.a} onChange={(v) => setNewPin({ ...newPin, a: toLatinDigits(v).replace(/\D/g, "").slice(0, 4) })} dir="ltr" />
          <TextField label="تکرار رمز جدید" value={newPin.b} onChange={(v) => setNewPin({ ...newPin, b: toLatinDigits(v).replace(/\D/g, "").slice(0, 4) })} dir="ltr" error={pinMismatch ? "دو رمز یکسان نیستند" : ""} />
        </div>
      </Sheet>
    </Screen>
  );
}
