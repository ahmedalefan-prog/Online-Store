"use client";
// S01 First-run setup (P1): five short steps. Everything is kept in memory; the last step applies it and opens Home.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/Icon";
import { NewPinFields, pinPairOk } from "@/components/NewPin";
import { Screen, WorkHeader } from "@/components/Shell";
import { Button, Chip, KV, Panel, Section, Segmented, Switch, TextField } from "@/components/ui";
import { SHOP } from "@/lib/fixtures/shop";
import { useQ, useSession } from "@/lib/session";

const STEPS = 5;
const LOCK_PRESETS = [1, 5, 15, 30, 60];

export function SetupScreen() {
  const { fmt, lang, setLang, currency, setCurrency, setSettings, setAppUnlocked, toast, tr } = useSession();
  const router = useRouter();
  const q = useQ();
  const stepParam = Number(q.get("step"));
  const state = q.get("state");
  const prefilled = stepParam > 1 || state === "filled" || state === "pin-mismatch";
  const [step, setStep] = useState(stepParam >= 1 && stepParam <= STEPS ? stepParam : 1);
  const [name, setName] = useState(prefilled ? SHOP.name : "");
  const [phone, setPhone] = useState(prefilled ? SHOP.phone : "");
  const [address, setAddress] = useState(prefilled ? SHOP.address : "");
  const [logo, setLogo] = useState(prefilled);
  const [cur, setCur] = useState(currency);
  const [pin, setPin] = useState(state === "pin-mismatch" ? { a: "1234", b: "1243" } : prefilled && step >= 3 ? { a: "4821", b: "4821" } : { a: "", b: "" });
  const [lockMin, setLockMin] = useState<number | null>(5);
  const [appLock, setAppLock] = useState(true);
  const [interval, setIntervalValue] = useState<"weekly" | "monthly">("weekly");

  const nameOk = name.trim().length > 0;
  const pinOk = pinPairOk(pin.a, pin.b);
  const canNext = step === 1 ? nameOk : step === 3 ? pinOk : true;
  const reason = step === 1 && !nameOk ? tr("برای ادامه نام فروشگاه را وارد کنید") : step === 3 && !pinOk ? tr("برای ادامه دو رمز چهار رقمی یکسان وارد کنید") : "";

  function finish() {
    setSettings({ shopName: name.trim(), shopPhone: phone, shopAddress: address, pin: pin.a, lockMinutes: lockMin, appLock, interval });
    setCurrency(cur);
    setAppUnlocked(true);
    toast(tr("راه‌اندازی کامل شد؛ فروشگاه شما آماده است"), "ok");
    router.push("/");
  }

  const title = [tr("مشخصات فروشگاه"), tr("زبان و واحد پول"), tr("رمز حریم خصوصی"), tr("قفل و پشتیبان‌گیری"), tr("آماده‌اید")][step - 1];

  return (
    <Screen
      header={<WorkHeader title={tr("راه‌اندازی اولیه")} closeHref="/more" />}
      bar={
        <div className="space-y-2">
          {reason ? <p className="text-center text-sm text-muted">{reason}</p> : null}
          <div className="grid grid-cols-[auto_1fr] gap-2">
            {step > 1 ? <Button size="lg" variant="secondary" onClick={() => setStep(step - 1)}>{tr("قبلی")}</Button> : <span />}
            {step < STEPS ? <Button size="lg" full={step === 1} disabled={!canNext} onClick={() => setStep(step + 1)}>{tr("بعدی")}</Button> : <Button size="lg" icon="check" onClick={finish}>{tr("ورود به برنامه")}</Button>}
          </div>
        </div>
      }
      barHeight="8rem"
    >
      <div className="px-4 pt-4">
        <p className="text-sm font-semibold text-muted" aria-live="polite">{tr("مرحلهٔ")} {fmt.id(step)}  {tr("از")} {fmt.id(STEPS)}</p>
        <div className="mt-1 flex gap-1" role="img" aria-label={`${fmt.id(step)} / ${fmt.id(STEPS)}`}>
          {Array.from({ length: STEPS }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-accent" : "bg-line"}`} />)}
        </div>
        <h2 className="mt-3 text-base font-semibold">{title}</h2>
      </div>

      {step === 1 ? (
        <Section className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="flex size-16 shrink-0 items-center justify-center rounded-full border border-line bg-panel text-2xl font-semibold text-muted" aria-hidden="true">{logo ? (name.trim()[0] ?? "ی") : <Icon name="image" size={26} />}</span>
            <div className="min-w-0 flex-1">
              <Button variant="secondary" icon="image" onClick={() => setLogo(true)}>{logo ? tr("تغییر لوگو") : tr("انتخاب لوگو")}</Button>
              <p className="mt-1 text-sm text-muted">{logo ? tr("لوگو انتخاب شد (نمونهٔ شبیه‌سازی‌شده)") : tr("اختیاری؛ روی فاکتور چاپ می‌شود")}</p>
            </div>
          </div>
          <TextField label={tr("نام فروشگاه")} value={name} onChange={setName} placeholder={tr("مثلاً بوتیک یاس")} />
          <TextField label={tr("تلفن")} value={phone} onChange={setPhone} dir="ltr" inputMode="tel" hint={tr("روی فاکتور چاپ می‌شود")} />
          <TextField label={tr("نشانی")} value={address} onChange={setAddress} />
        </Section>
      ) : null}

      {step === 2 ? (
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

      {step === 3 ? (
        <Section className="space-y-4">
          <p className="text-sm text-muted">{tr("سود، بهای تمام‌شده و خرید با این رمز چهار رقمی پنهان می‌ماند. رمز را فراموش کنید، با قفل گوشی می‌توانید رمز جدید بگذارید.")}</p>
          <NewPinFields value={pin} onChange={setPin} />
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

      {step === 4 ? (
        <Section className="space-y-5">
          <Panel className="px-4 py-1">
            <Switch checked={appLock} onChange={setAppLock} label={tr("قفل هنگام باز کردن برنامه")} />
            <p className="pb-2 text-sm text-muted">{tr("با اثر انگشت یا قفل صفحهٔ گوشی. اگر گوشی گم شود، دیگران نمی‌توانند برنامه را باز کنند.")}</p>
          </Panel>
          <div className="space-y-2">
            <p className="font-semibold">{tr("یادآوری پشتیبان‌گیری")}</p>
            <div role="radiogroup" aria-label={tr("یادآوری پشتیبان‌گیری")} className="flex gap-2">
              <Chip selected={interval === "weekly"} onClick={() => setIntervalValue("weekly")}>{tr("هفتگی")}</Chip>
              <Chip selected={interval === "monthly"} onClick={() => setIntervalValue("monthly")}>{tr("ماهانه")}</Chip>
            </div>
            <p className="text-sm text-muted">{tr("پشتیبان یک فایل است که خودتان با واتساپ، تلگرام یا هر برنامهٔ دیگر می‌فرستید. فایل رمزگذاری نشده است.")}</p>
          </div>
        </Section>
      ) : null}

      {step === 5 ? (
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
    </Screen>
  );
}
