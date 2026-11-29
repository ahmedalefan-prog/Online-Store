"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { Button, Chip, Notice, NumberField, Panel, Row, Section, Segmented, Switch, TextField, Divided, Sep } from "@/components/ui";
import { snapshotData, useActions, useData } from "@/lib/data/store";
import { PRINTERS, SHOP } from "@/lib/fixtures/shop";
import { diffDays, TODAY } from "@/lib/jalali";
import { useQ, useSession } from "@/lib/session";
import { PinSheet } from "@/components/PinSheet";
import { NewPinFields, pinPairOk } from "@/components/NewPin";
import { isNative } from "@/lib/native/platform";
import { shareFile } from "@/lib/native/share";
import { backupFileName, RestoreSheet, ShareBackupSheet } from "@/components/BackupSheets";

type Phase = "idle" | "running" | "share" | "ok" | "failed" | "cancelled";
const LOCK_PRESETS = [1, 5, 15, 30, 60];
const LOCK_MAX = 1440;

export default function SettingsPage() {
  const { tr, t, fmt, lang, setLang, currency, setCurrency, digitsMode, setDigitsMode, settings, setSettings, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const actions = useActions();
  const data = useData();
  const [phase, setPhase] = useState<Phase>(state === "backup-running" ? "running" : state === "backup-share" ? "share" : state === "backup-ok" ? "ok" : state === "backup-failed" ? "failed" : state === "backup-cancelled" ? "cancelled" : "idle");
  const [sharedTo, setSharedTo] = useState<string | null>(state === "backup-ok" ? tr("واتساپ") : null);
  const [restoreOpen, setRestoreOpen] = useState(state === "restore-picker");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pinFlow, setPinFlow] = useState<"verify" | "new" | null>(state === "pin-change" ? "verify" : null);
  const [newPin, setNewPin] = useState({ a: "", b: "" });
  const [pairing, setPairing] = useState(false);
  const [lockDraft, setLockDraft] = useState<number | null>(state === "auto-lock-invalid" ? null : settings.lockMinutes);
  const overdue = state === "backup-overdue";
  const last = overdue ? SHOP.overdueBackup : data.lastBackup;
  const days = diffDays(TODAY, last);
  const lockBad = settings.lockMinutes !== null && (lockDraft === null || lockDraft < 1 || lockDraft > LOCK_MAX);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function runBackup() {
    setPhase("running");
    if (isNative()) {
      // Real backup: JSON file of the in-memory store, handed to the Android share sheet.
      try {
        const json = JSON.stringify({ app: "boutique-yas", version: 1, createdAt: new Date().toISOString(), data: snapshotData() });
        const ok = await shareFile(backupFileName(TODAY).replace(/\.backup$/, ".json"), json, "application/json", false, tr("ارسال فایل پشتیبان"));
        if (ok) shared(tr("برنامهٔ انتخابی")); else setPhase("cancelled");
      } catch {
        setPhase("failed");
      }
      return;
    }
    timer.current = setTimeout(() => setPhase(state === "backup-failed" ? "failed" : "share"), 1500);
  }
  function shared(target: string) {
    setSharedTo(target);
    setPhase("ok");
    actions.backupDone();
    toast(tr("فایل پشتیبان برای «{target}» آماده شد", { target }), "ok");
  }
  const saved = () => toast(t("set.saved"));
  const pickLock = (v: number | null) => { setSettings({ lockMinutes: v }); setLockDraft(v ?? settings.lockMinutes ?? 5); };

  return (
    <Screen header={<DetailHeader title={t("set.title")} backHref="/more" />}>
      <Section title={t("set.backup")}>
        <Panel className="space-y-3 p-4">
          {phase === "failed" ? <Notice tone="danger">{t("set.backupFailed")}</Notice> : null}
          {phase === "cancelled" ? <Notice tone="warn">{t("set.backupCancelled")}</Notice> : null}
          {overdue || (days >= 7 && phase !== "ok") ? <Notice tone="warn">{t("home.backupOverdue", { days: fmt.id(days) })}</Notice> : null}
          <p className="flex items-center gap-2 font-semibold"><Icon name={phase === "ok" || phase === "idle" ? "check" : "alert"} size={20} />{t("set.backupLast", { date: fmt.date(phase === "ok" ? TODAY : last) })}</p>
          {phase === "ok" && sharedTo ? <p className="text-sm text-muted"><bdi dir="ltr">{backupFileName(TODAY)}</bdi><Sep />{t("set.backupSentTo", { app: sharedTo })}</p> : null}
          <div>
            <p className="mb-1 text-sm font-semibold">{t("set.interval")}</p>
            <div role="radiogroup" aria-label={t("set.interval")} className="flex gap-2">
              <Chip selected={settings.interval === "weekly"} onClick={() => { setSettings({ interval: "weekly" }); saved(); }}>{t("set.weekly")}</Chip>
              <Chip selected={settings.interval === "monthly"} onClick={() => { setSettings({ interval: "monthly" }); saved(); }}>{t("set.monthly")}</Chip>
            </div>
          </div>
          <Button full size="lg" icon="share" loading={phase === "running"} onClick={runBackup} className="min-w-0">{phase === "running" ? t("set.backupRunning", { mb: fmt.id(SHOP.backupSizeMb) }) : t("set.backupNow")}</Button>
          <p className="text-sm text-muted">{t("set.backupHelp")}</p>
          <Button full variant="secondary" icon="file" onClick={() => setRestoreOpen(true)}>{t("set.restore")}</Button>
        </Panel>
      </Section>

      <Section title={t("set.language")}>
        <Segmented label={t("set.language")} value={lang} onChange={(l) => { setLang(l); }} options={[{ value: "fa", label: "فارسی" }, { value: "ar", label: tr("العربية") }]} />
        <p className="mt-2 text-sm text-muted">{t("set.langSample")}</p>
      </Section>

      <Section title={tr("ظاهر برنامه")}>
        <Segmented label={tr("ظاهر برنامه")} value={settings.theme} onChange={(v) => { setSettings({ theme: v }); saved(); }} options={[{ value: "system", label: tr("مطابق گوشی") }, { value: "light", label: tr("روشن") }, { value: "dark", label: tr("تاریک") }]} />
        <p className="mt-2 text-sm text-muted">{tr("«مطابق گوشی» با حالت روشن یا تاریک گوشی عوض می‌شود.")}</p>
      </Section>

      <Section title={t("set.currency")}>
        <Segmented label={t("set.currency")} value={currency} onChange={(c) => { setCurrency(c); saved(); }} options={[{ value: "toman", label: tr("تومان") }, { value: "rial", label: tr("ریال") }]} />
        <p className="mt-2 text-sm text-muted">{currency === "toman" ? <>{tr("۲۵۰٬۰۰۰ تومان ↔ ۲٬۵۰۰٬۰۰۰ ریال")}</> : <>{tr("۲٬۵۰۰٬۰۰۰ ریال ↔ ۲۵۰٬۰۰۰ تومان")}</>}</p>
      </Section>

      <Section title={t("set.digits")}>
        <Segmented label={t("set.digits")} value={digitsMode} onChange={(m) => { setDigitsMode(m); saved(); }} options={[{ value: "local", label: t("set.digitsLocal") }, { value: "latin", label: t("set.digitsLatin") }]} />
        <p className="mt-2 text-sm text-muted">{fmt.money(1_250_000)}<Sep />{fmt.date(TODAY)}</p>
      </Section>

      <Section title={t("set.privacy")}>
        <Divided>
          <Row onClick={() => setPinFlow("verify")} icon="lock">{t("set.changePin")}</Row>
          <div className="space-y-3 px-4 py-3">
            <p className="font-normal">{t("set.autoLockTitle")}</p>
            <div role="radiogroup" aria-label={t("set.autoLockTitle")} className="flex flex-wrap gap-2">
              {LOCK_PRESETS.map((m) => (
                <Chip key={m} selected={settings.lockMinutes === m} onClick={() => pickLock(m)}>{t("set.minutes", { n: fmt.id(m) })}</Chip>
              ))}
              <Chip selected={settings.lockMinutes === null} onClick={() => pickLock(null)}>{t("set.onRestart")}</Chip>
            </div>
            {settings.lockMinutes !== null ? (
              <NumberField label={t("set.customMinutes")} value={lockDraft} error={lockBad ? t("set.customMinutesBad", { max: fmt.id(LOCK_MAX) }) : undefined}
                hint={lockBad ? undefined : t("set.customMinutesHint", { max: fmt.id(LOCK_MAX) })}
                onChange={(v) => { setLockDraft(v); if (v !== null && v >= 1 && v <= LOCK_MAX) setSettings({ lockMinutes: v }); }} />
            ) : null}
            <p className="text-sm text-muted">{settings.lockMinutes === null ? t("set.autoLockOnRestart") : t("set.autoLockAfter", { n: fmt.id(settings.lockMinutes) })}</p>
          </div>
          <div className="px-4 py-1">
            <Switch checked={settings.appLock} onChange={(v) => { setSettings({ appLock: v }); toast(v ? t("set.appLockOn") : t("set.appLockOff")); }} label={t("set.appLock")} />
            <p className="pb-2 text-sm text-muted">{t("set.appLockHelp")}</p>
          </div>
        </Divided>
      </Section>

      <Section title={t("set.printer")}>
        <Panel className="space-y-2 p-4">
          <p className="flex items-center gap-2 font-semibold"><Icon name="printer" className="text-muted" />{settings.printer ? tr("{printer}، متصل", { printer: settings.printer }) : tr("چاپگری جفت نشده است")}</p>
          <Button variant="secondary" onClick={() => setPairing(true)}>{t("set.pair")}</Button>
        </Panel>
      </Section>

      <Section title={t("set.shop")} className="space-y-3">
        <TextField label={t("set.shopName")} value={settings.shopName} onChange={(v) => setSettings({ shopName: v })} />
        <TextField label={t("set.shopPhone")} value={settings.shopPhone} onChange={(v) => setSettings({ shopPhone: v })} dir="ltr" />
        <TextField label={t("set.shopAddress")} value={settings.shopAddress} onChange={(v) => setSettings({ shopAddress: v })} />
        <TextField label={t("set.shopFooter")} value={settings.shopFooter} onChange={(v) => setSettings({ shopFooter: v })} />
        <Button variant="secondary" onClick={saved}>{tr("ذخیرهٔ مشخصات فروشگاه")}</Button>
      </Section>

      <Section>
        <NumberField label={t("set.lowDefault")} value={settings.lowDefault} onChange={(v) => setSettings({ lowDefault: v ?? 0 })} />
      </Section>

      <Sheet open={pairing} onClose={() => setPairing(false)} title={t("set.pair")}>
        <ul className="space-y-1 pt-2">
          {PRINTERS.map((p) => (
            <li key={p}><button type="button" onClick={() => { setSettings({ printer: p }); setPairing(false); toast(tr("{p} جفت شد", { p })); }} className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-start font-semibold hover:bg-soft active:bg-line"><Icon name="printer" className="text-ink" /><bdi dir="ltr">{p}</bdi></button></li>
          ))}
        </ul>
        <p className="py-2 text-sm text-muted">{tr("جفت‌شدن بلوتوث در این نسخه شبیه‌سازی شده است.")}</p>
      </Sheet>

      <PinSheet open={pinFlow === "verify"} req={{ reason: tr("برای تغییر رمز، ابتدا رمز فعلی را وارد کنید"), action: tr("ادامه و تعیین رمز جدید"), onSuccess: () => setPinFlow("new") }} onClose={() => { if (pinFlow === "verify") setPinFlow(null); }} />
      <Sheet open={pinFlow === "new"} onClose={() => setPinFlow(null)} title={tr("رمز جدید")}
        footer={<Button full size="lg" disabled={!pinPairOk(newPin.a, newPin.b)} onClick={() => { setSettings({ pin: newPin.a }); setPinFlow(null); setNewPin({ a: "", b: "" }); toast(tr("رمز تغییر کرد"), "ok"); }}>{tr("ثبت رمز جدید")}</Button>}>
        <div className="pt-2"><NewPinFields value={newPin} onChange={setNewPin} /></div>
      </Sheet>
      <ShareBackupSheet open={phase === "share"} onClose={() => setPhase("cancelled")} onShared={shared} />
      <RestoreSheet open={restoreOpen} onClose={() => setRestoreOpen(false)} onRestored={(f) => { setRestoreOpen(false); toast(tr("از فایل {f} بازیابی شد (در نمونهٔ آزمایشی داده‌ها تغییر نمی‌کند)", { f }), "ok"); }} />
    </Screen>
  );
}
