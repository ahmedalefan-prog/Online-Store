"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { DetailHeader, Screen } from "@/components/Shell";
import { QueryView } from "@/components/States";
import { Button, Chip, Notice, NumberField, Panel, Row, Section, Segmented, Switch, TextField, Divided, Sep } from "@/components/ui";
import { useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import { diffDaysIso, tehranDate } from "@/lib/domain/dates";
import { authenticateOwner } from "@/lib/native/biometric";
import { useQ, useSession } from "@/lib/session";
import { PinSheet } from "@/components/PinSheet";
import { NewPinFields, pinPairOk } from "@/components/NewPin";
import { RestoreSheet, useBackup } from "@/components/BackupSheets";

// Bluetooth pairing arrives with the printer code (bench test first); until then the list is fixed.
const PRINTERS = ["Xprinter XP-365B", "Gprinter GP-1524D"];
const LOCK_PRESETS = [1, 5, 15, 30, 60];
const LOCK_MAX = 1440;

export default function SettingsPage() {
  const { tr, t } = useSession();
  const info = useQuery(async (r) => ({ s: await r.settings.getSettings(), overdue: await r.settings.backupOverdue() }));
  return (
    <Screen header={<DetailHeader title={t("set.title")} backHref="/more" />}>
      <QueryView q={info} rows={4} skeleton={<div className="px-4 pt-3"><div className="h-72 animate-pulse rounded-xl bg-soft" role="status" aria-busy="true" aria-label={tr("در حال بارگذاری")} /></div>}>
        {({ s, overdue }) => <Body last={s.lastBackupAt} lastKind={s.lastBackupKind} lastFull={s.lastFullBackupAt} overdue={overdue} />}
      </QueryView>
    </Screen>
  );
}

function Body({ last, lastKind, lastFull, overdue }: { last: string | null; lastKind: "full" | "data_only" | null; lastFull: string | null; overdue: boolean }) {
  const { tr, t, fmt, lang, setLang, currency, setCurrency, digitsMode, setDigitsMode, settings, setSettings, toast } = useSession();
  const q = useQ();
  const state = q.get("state");
  const run = useRun();
  const errorText = useErrorText();
  const backup = useBackup();
  const [restoreOpen, setRestoreOpen] = useState(state === "restore-picker");
  const [pinFlow, setPinFlow] = useState<"verify" | "new" | null>(state === "pin-change" ? "verify" : null);
  const [newPin, setNewPin] = useState({ a: "", b: "" });
  const [pinError, setPinError] = useState("");
  const [pairing, setPairing] = useState(false);
  const [lockDraft, setLockDraft] = useState<number | null>(state === "auto-lock-invalid" ? null : settings.lockMinutes);
  const [shop, setShop] = useState({ name: settings.shopName, phone: settings.shopPhone, address: settings.shopAddress, footer: settings.shopFooter });
  const [low, setLow] = useState<number | null>(settings.lowDefault);
  const lowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const today = tehranDate(new Date());
  const days = last ? diffDaysIso(today, tehranDate(last)) : null;
  const lockBad = settings.lockMinutes !== null && (lockDraft === null || lockDraft < 1 || lockDraft > LOCK_MAX);
  const running = backup.phase === "running";
  const phase = backup.phase === "idle" && state ? (state === "backup-failed" ? "failed" : state === "backup-cancelled" ? "cancelled" : "idle") : backup.phase;
  const kindLabel = (k: "full" | "data_only" | null) => (k === "data_only" ? tr("سریع") : tr("کامل"));

  useEffect(() => () => { if (lowTimer.current) clearTimeout(lowTimer.current); }, []);
  const saved = () => toast(t("set.saved"));
  const pickLock = (v: number | null) => { setSettings({ lockMinutes: v }); setLockDraft(v ?? settings.lockMinutes ?? 5); };
  const setLowDefault = (v: number | null) => {
    setLow(v);
    if (lowTimer.current) clearTimeout(lowTimer.current);
    if (v !== null && v >= 0) lowTimer.current = setTimeout(() => setSettings({ lowDefault: v }), 500);
  };
  async function savePin() {
    const r = await run((x) => x.deviceLocal.setPin(newPin.a));
    if (!r.ok) { setPinError(errorText(r.error)); return; }
    setPinFlow(null); setNewPin({ a: "", b: "" }); setPinError("");
    toast(tr("رمز تغییر کرد"), "ok");
  }
  async function toggleAppLock(v: boolean) {
    if (!v) {
      // Turning the lock off needs the phone's own screen lock (or fingerprint) once; in the browser preview there is none to ask.
      const r = await authenticateOwner({ title: tr("تأیید هویت"), reason: tr("برای خاموش کردن قفل برنامه تأیید کنید"), cancel: tr("انصراف") });
      if (r !== "ok" && r !== "no-device-lock") return;
    }
    setSettings({ appLock: v });
    toast(v ? t("set.appLockOn") : t("set.appLockOff"));
  }

  return (
    <>
      <Section title={t("set.backup")}>
        <Panel className="space-y-3 p-4">
          {phase === "failed" ? <Notice tone="danger">{backup.problem ? tr("ساخت فایل پشتیبان انجام نشد: {why}", { why: backup.problem }) : t("set.backupFailed")}{backup.kind === "full" ? <><br />{tr("پشتیبان سریع جای کمتری لازم دارد")}</> : null}</Notice> : null}
          {phase === "cancelled" ? <Notice tone="warn">{t("set.backupCancelled")}</Notice> : null}
          {overdue && phase !== "ok" ? <Notice tone="warn">{days === null ? tr("هنوز پشتیبان نگرفته‌اید") : t("home.backupOverdue", { days: fmt.id(days) })}</Notice> : null}
          <div className="space-y-1">
            <p className="flex items-center gap-2 font-semibold"><Icon name={last ? "check" : "alert"} size={20} />{last ? <>{tr("آخرین پشتیبان‌گیری:")} <bdi>{fmt.dateI(tehranDate(last))}</bdi><Sep />{kindLabel(lastKind)}</> : tr("هنوز پشتیبان نگرفته‌اید")}</p>
            {last && lastKind === "data_only" ? <p className="text-sm text-muted">{lastFull ? <>{tr("آخرین پشتیبان کامل:")} <bdi>{fmt.dateI(tehranDate(lastFull))}</bdi></> : tr("هنوز پشتیبان کامل نگرفته‌اید")}</p> : null}
          </div>
          {backup.outcome ? <p className="text-sm text-muted"><bdi dir="ltr">{backup.outcome.fileName}</bdi><Sep />{backup.outcome.sizeBytes < 1_048_576 ? tr("{n} کیلوبایت", { n: fmt.id(Math.max(1, Math.round(backup.outcome.sizeBytes / 1024))) }) : tr("{mb} مگابایت", { mb: fmt.id(Math.round(backup.outcome.sizeBytes / 1_048_576)) })}</p> : null}
          <div>
            <p className="mb-1 text-sm font-semibold">{t("set.interval")}</p>
            <div role="radiogroup" aria-label={t("set.interval")} className="flex gap-2">
              <Chip selected={settings.interval === "weekly"} onClick={() => { setSettings({ interval: "weekly" }); saved(); }}>{t("set.weekly")}</Chip>
              <Chip selected={settings.interval === "monthly"} onClick={() => { setSettings({ interval: "monthly" }); saved(); }}>{t("set.monthly")}</Chip>
            </div>
          </div>
          <div className="space-y-2">
            <Button full size="lg" icon="share" loading={running && backup.kind === "full"} disabled={running && backup.kind !== "full"} onClick={() => void backup.start("full")} className="min-w-0">
              {running && backup.kind === "full" ? tr("در حال ساخت فایل…") : tr("پشتیبان کامل و ارسال")}
            </Button>
            <p className="text-center text-sm text-muted">{tr("داده‌ها و عکس‌ها")}</p>
            <Button full variant="secondary" icon="share" loading={running && backup.kind === "data_only"} disabled={running && backup.kind !== "data_only"} onClick={() => void backup.start("data_only")} className="min-w-0">
              {running && backup.kind === "data_only" ? tr("در حال ساخت فایل سریع…") : tr("پشتیبان سریع و ارسال")}
            </Button>
            <p className="text-center text-sm text-muted">{tr("فقط داده‌ها، بدون عکس؛ سریع‌تر و کم‌حجم‌تر")}</p>
          </div>
          <p className="text-sm text-muted">{tr("فایل ساخته می‌شود و با منوی اشتراک‌گذاری گوشی (واتساپ، تلگرام، گوگل درایو، ایمیل، ذخیره در فایل‌های گوشی) می‌فرستید. فایل رمزگذاری نشده است. هیچ‌کدام اجباری نیست.")}</p>
          <Button full variant="ghost" icon="file" onClick={() => setRestoreOpen(true)}>{t("set.restore")}</Button>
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
        <p className="mt-2 text-sm text-muted">{fmt.money(1_250_000)}<Sep />{fmt.dateI(today)}</p>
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
            <Switch checked={settings.appLock} onChange={(v) => void toggleAppLock(v)} label={t("set.appLock")} />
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
        <TextField label={t("set.shopName")} value={shop.name} onChange={(v) => setShop({ ...shop, name: v })} error={!shop.name.trim() ? tr("نام فروشگاه را وارد کنید") : ""} />
        <TextField label={t("set.shopPhone")} value={shop.phone} onChange={(v) => setShop({ ...shop, phone: v })} dir="ltr" />
        <TextField label={t("set.shopAddress")} value={shop.address} onChange={(v) => setShop({ ...shop, address: v })} />
        <TextField label={t("set.shopFooter")} value={shop.footer} onChange={(v) => setShop({ ...shop, footer: v })} />
        <Button variant="secondary" disabled={!shop.name.trim()} onClick={() => { setSettings({ shopName: shop.name.trim(), shopPhone: shop.phone.trim(), shopAddress: shop.address.trim(), shopFooter: shop.footer.trim() }); saved(); }}>{tr("ذخیرهٔ مشخصات فروشگاه")}</Button>
      </Section>

      <Section>
        <NumberField label={t("set.lowDefault")} value={low} onChange={setLowDefault} />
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
        footer={<Button full size="lg" disabled={!pinPairOk(newPin.a, newPin.b)} onClick={() => void savePin()}>{tr("ثبت رمز جدید")}</Button>}>
        <div className="space-y-3 pt-2"><NewPinFields value={newPin} onChange={setNewPin} />{pinError ? <Notice tone="danger">{pinError}</Notice> : null}</div>
      </Sheet>
      <RestoreSheet open={restoreOpen} replacing onClose={() => setRestoreOpen(false)} onRestored={(r) => { setRestoreOpen(false); toast(r.kind === "full" ? tr("اطلاعات بازیابی شد") : tr("اطلاعات بازیابی شد؛ عکس‌های فعلی گوشی حفظ شد"), "ok"); }} />
    </>
  );
}
