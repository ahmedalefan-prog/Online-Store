"use client";
// S01 First-run setup (P1): five short steps. Everything is kept in memory; the last step applies it and opens Home.
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { NewPinFields, pinPairOk } from "@/components/NewPin";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Chip, KV, Notice, Panel, Section, Segmented, Switch, TextField } from "@/components/ui";
import { RestoreSheet } from "@/components/BackupSheets";
import { useErrorText } from "@/components/errors";
import { useQuery, useRun } from "@/lib/data/provider";
import { bytesToBase64, compressImage } from "@/lib/native/photos";
import { useQ, useSession } from "@/lib/session";

const STEPS = 5;
const LOCK_PRESETS = [1, 5, 15, 30, 60];

export function SetupScreen() {
  const route = useQuery((r) => r.deviceLocal.startupRoute());
  const { tr } = useSession();
  if (route.error) return <main className="p-4"><Notice tone="danger">{route.error.message}</Notice></main>;
  if (!route.data) return <main className="min-h-[60dvh] p-4" aria-busy="true"><span className="sr-only" role="status">{tr("در حال بارگذاری")}</span></main>;
  // Data exists but the phone is not set up (a backup was just restored): only the PIN and the app lock are still needed.
  const restored = route.data === "setup_pin" || route.data === "finish_restore";
  return <Setup key={String(restored)} restored={restored} />;
}

function Setup({ restored }: { restored: boolean }) {
  const { fmt, lang, setLang, currency, settings, setAppUnlocked, toast, tr } = useSession();
  const router = useRouter();
  const run = useRun();
  const errorText = useErrorText();
  const q = useQ();
  const rawStep = q.get("step");
  const STEPN = restored ? 2 : STEPS;
  const stepParam = rawStep === "restore-pin" ? 1 : rawStep === "restore-lock" ? 2 : Number(rawStep);
  const state = q.get("state");
  const [step, setStep] = useState(stepParam >= 1 && stepParam <= STEPN ? stepParam : 1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [cur, setCur] = useState(currency);
  const [pin, setPin] = useState(state === "pin-mismatch" ? { a: "1234", b: "1243" } : { a: "", b: "" });
  const [lockPicked, setLockMin] = useState<number | null | undefined>(undefined);
  const lockMin = lockPicked === undefined ? (restored ? settings.lockMinutes : 5) : lockPicked; // after a restore the file's value is preselected
  const [appLock, setAppLock] = useState(true);
  const [interval, setIntervalValue] = useState<"weekly" | "monthly">("monthly");
  const [restoreOpen, setRestoreOpen] = useState(state === "restore-picker");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const logoInput = useRef<HTMLInputElement>(null);

  // a data: URL of a 240 px logo; next/image does not apply (static export)
  // eslint-disable-next-line @next/next/no-img-element
  const logoNode = logo ? <img src={`data:image/jpeg;base64,${logo}`} alt="" className="size-full object-cover" /> : <Icon name="image" size={26} />;
  const nameOk = name.trim().length > 0;
  const pinOk = pinPairOk(pin.a, pin.b);
  // Normal path: 1 shop, 2 language, 3 PIN, 4 locks, 5 summary. Restore path: 1 PIN, 2 app lock.
  const pinStep = restored ? 1 : 3;
  const canNext = !restored && step === 1 ? nameOk : step === pinStep ? pinOk : true;
  const reason = !restored && step === 1 && !nameOk ? tr("برای ادامه نام فروشگاه را وارد کنید") : step === pinStep && pin.a.length > 0 && pin.a.length < 4 ? tr("رمز باید ۴ رقم باشد") : step === pinStep && !pinOk ? tr("برای ادامه دو رمز چهار رقمی یکسان وارد کنید") : "";

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    try { setLogo(bytesToBase64((await compressImage(file)).thumb)); } catch { setProblem(tr("عکس خوانده نشد؛ عکس دیگری انتخاب کنید")); }
  }

  async function finish() {
    setBusy(true);
    setProblem("");
    const r = await run(async (x) => {
      await x.settings.updateSettings(restored
        ? { privacyRehideMinutes: lockMin }
        : { shopName: name.trim(), shopPhone: phone.trim(), shopAddress: address.trim(), logoB64: logo, uiLanguage: lang, currencyDisplay: cur, privacyRehideMinutes: lockMin, backupInterval: interval });
      await x.deviceLocal.setPin(pin.a);
      await x.deviceLocal.setAppLock(appLock);
      await x.deviceLocal.setSetupComplete(true);
    });
    setBusy(false);
    if (!r.ok) { setProblem(errorText(r.error)); return; }
    setAppUnlocked(true);
    toast(restored ? tr("اطلاعات بازیابی شد") : tr("راه‌اندازی کامل شد؛ فروشگاه شما آماده است"), "ok");
    router.push("/");
  }

  const title = (restored ? [tr("رمز حریم خصوصی"), tr("قفل برنامه")] : [tr("مشخصات فروشگاه"), tr("زبان و واحد پول"), tr("رمز حریم خصوصی"), tr("قفل و پشتیبان‌گیری"), tr("آماده‌اید")])[step - 1];

  return (
    <Screen
      header={<WorkHeader title={tr("راه‌اندازی اولیه")} closeHref={restored ? "/setup" : "/more"} />}
      bar={
        <div className="space-y-2">
          {reason ? <p className="text-center text-sm text-muted">{reason}</p> : null}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            {step > 1 ? <Button size="lg" variant="secondary" onClick={() => setStep(step - 1)}>{tr("قبلی")}</Button> : <span />}
            {step < STEPN ? <Button size="lg" full={step === 1} disabled={!canNext} onClick={() => setStep(step + 1)}>{tr("بعدی")}</Button> : <Button size="lg" icon="check" loading={busy} onClick={() => void finish()}>{tr("ورود به برنامه")}</Button>}
          </div>
        </div>
      }
      barHeight="8rem"
    >
      <div className="px-4 pt-4">
        <p className="text-sm font-semibold text-muted" aria-live="polite">{tr("مرحلهٔ")} {fmt.id(step)}  {tr("از")} {fmt.id(STEPN)}</p>
        <div className="mt-1 flex gap-1" role="img" aria-label={`${fmt.id(step)} / ${fmt.id(STEPN)}`}>
          {Array.from({ length: STEPN }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-accent" : "bg-line"}`} />)}
        </div>
        <h2 className="mt-3 text-base font-semibold">{title}</h2>
      </div>

      {!restored && step === 1 ? (
        <Section className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-panel text-2xl font-semibold text-muted" aria-hidden="true">{logoNode}</span>
            <div className="min-w-0 flex-1">
              <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => { void pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
              <Button variant="secondary" icon="image" onClick={() => logoInput.current?.click()}>{logo ? tr("تغییر لوگو") : tr("انتخاب لوگو")}</Button>
              <p className="mt-1 text-sm text-muted">{tr("اختیاری؛ روی فاکتور چاپ می‌شود")}</p>
            </div>
          </div>
          <TextField label={tr("نام فروشگاه")} value={name} onChange={setName} placeholder={tr("مثلاً بوتیک یاس")} />
          <TextField label={tr("تلفن")} value={phone} onChange={setPhone} dir="ltr" inputMode="tel" hint={tr("روی فاکتور چاپ می‌شود")} />
          <TextField label={tr("نشانی")} value={address} onChange={setAddress} />
          {problem ? <Notice tone="danger">{problem}</Notice> : null}
          <div className="space-y-1 border-t border-line pt-3">
            <Button full variant="secondary" icon="archive" onClick={() => setRestoreOpen(true)}>{tr("بازیابی از نسخهٔ پشتیبان")}</Button>
            <p className="text-center text-sm text-muted">{tr("اگر از قبل فایل پشتیبان دارید (گوشی جدید یا نصب دوباره)")}</p>
          </div>
        </Section>
      ) : null}

      {!restored && step === 2 ? (
        <Section className="space-y-5">
          <div className="space-y-2">
            <p className="font-semibold">{tr("زبان برنامه")}</p>
            <Segmented label={tr("زبان برنامه")} value={lang} onChange={setLang} options={[{ value: "fa", label: "فارسی" }, { value: "ar", label: tr("العربية") }]} />
            <p className="text-sm text-muted">{tr("فاکتور همیشه فارسی چاپ می‌شود.")}</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold">{tr("واحد پول")}</p>
            <Segmented label={tr("واحد پول")} value={cur} onChange={setCur} options={[{ value: "toman", label: tr("تومان") }, { value: "rial", label: tr("ریال") }]} />
            <p className="text-sm text-muted">{cur === "toman" ? tr("۲۵۰٬۰۰۰ تومان") : tr("۲٬۵۰۰٬۰۰۰ ریال")}  {tr("— بعداً از تنظیمات قابل تغییر است.")}</p>
          </div>
        </Section>
      ) : null}

      {step === pinStep ? (
        <Section className="space-y-4">
          <p className="text-sm text-muted">{tr("سود، بهای تمام‌شده و خرید با این رمز چهار رقمی پنهان می‌ماند. رمز را فراموش کنید، با قفل گوشی می‌توانید رمز جدید بگذارید.")}</p>
          <NewPinFields value={pin} onChange={setPin} />
          {problem ? <Notice tone="danger">{problem}</Notice> : null}
          <div className="space-y-2">
            <p className="font-semibold">{tr("قفل خودکار حریم خصوصی")}</p>
            <div role="radiogroup" aria-label={tr("قفل خودکار حریم خصوصی")} className="flex flex-wrap gap-2">
              {LOCK_PRESETS.map((m) => <Chip key={m} selected={lockMin === m} onClick={() => setLockMin(m)}>{fmt.id(m)}  {tr("دقیقه")}</Chip>)}
              <Chip selected={lockMin === null} onClick={() => setLockMin(null)}>{tr("فقط هنگام راه‌اندازی دوباره")}</Chip>
            </div>
            <p className="text-sm text-muted">{tr("دقیقهٔ دلخواه را بعداً از تنظیمات می‌توانید بنویسید.")}</p>
          </div>
        </Section>
      ) : null}

      {(restored ? step === 2 : step === 4) ? (
        <Section className="space-y-5">
          <Panel className="px-4 py-1">
            <Switch checked={appLock} onChange={setAppLock} label={tr("قفل هنگام باز کردن برنامه")} />
            <p className="pb-2 text-sm text-muted">{tr("با اثر انگشت یا قفل صفحهٔ گوشی. اگر گوشی گم شود، دیگران نمی‌توانند برنامه را باز کنند.")}</p>
          </Panel>
          {restored ? (
            <p className="text-sm text-muted">{settings.interval === "weekly" ? tr("یادآوری: هفتگی، از نسخهٔ پشتیبان") : tr("یادآوری: ماهانه، از نسخهٔ پشتیبان")}</p>
          ) : (
          <div className="space-y-2">
            <p className="font-semibold">{tr("یادآوری پشتیبان‌گیری")}</p>
            <div role="radiogroup" aria-label={tr("یادآوری پشتیبان‌گیری")} className="flex gap-2">
              <Chip selected={interval === "weekly"} onClick={() => setIntervalValue("weekly")}>{tr("هفتگی")}</Chip>
              <Chip selected={interval === "monthly"} onClick={() => setIntervalValue("monthly")}>{tr("ماهانه")}</Chip>
            </div>
            <p className="text-sm text-muted">{tr("پشتیبان یک فایل است که خودتان با واتساپ، تلگرام یا هر برنامهٔ دیگر می‌فرستید. فایل رمزگذاری نشده است. فقط یادآوری می‌کنیم، اجباری نیست.")}</p>
          </div>
          )}
          {problem ? <Notice tone="danger">{problem}</Notice> : null}
        </Section>
      ) : null}

      {!restored && step === 5 ? (
        <Section className="space-y-3">
          <Panel className="space-y-1 p-4">
            <KV k={tr("فروشگاه")} v={name || "—"} />
            <KV k={tr("تلفن")} v={<bdi dir="ltr">{phone ? fmt.digits(phone) : "—"}</bdi>} />
            <KV k={tr("زبان")} v={lang === "fa" ? "فارسی" : tr("العربية")} />
            <KV k={tr("واحد پول")} v={cur === "toman" ? tr("تومان") : tr("ریال")} />
            <KV k={tr("رمز حریم خصوصی")} v="••••" />
            <KV k={tr("قفل خودکار")} v={lockMin === null ? tr("فقط هنگام راه‌اندازی دوباره") : tr("{lockMin} دقیقه", { lockMin: fmt.id(lockMin) })} />
            <KV k={tr("قفل هنگام باز کردن برنامه")} v={appLock ? tr("روشن") : tr("خاموش")} />
            <KV k={tr("یادآوری پشتیبان")} v={interval === "weekly" ? tr("هفتگی") : tr("ماهانه")} />
          </Panel>
          <p className="text-sm text-muted">{tr("همهٔ این موارد را بعداً از تنظیمات تغییر می‌دهید. محصولات را از بخش «ورود / خروج اکسل» هم می‌توانید وارد کنید.")}</p>
        </Section>
      ) : null}
      <RestoreSheet open={restoreOpen} replacing={false} onClose={() => setRestoreOpen(false)} onRestored={() => { setRestoreOpen(false); setStep(1); }} />
    </Screen>
  );
}
