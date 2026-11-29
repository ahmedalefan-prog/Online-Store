"use client";
// Shared controls. Every control: default, pressed, focus-visible, disabled (+ reason nearby), loading where it applies.
import Link from "next/link";
import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { toLatinDigits } from "@/lib/format";
import { useSession } from "@/lib/session";
import { Icon } from "./Icon";

type BtnProps = {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "lg" | "sm";
  icon?: string;
  loading?: boolean;
  href?: string;
  full?: boolean;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">;

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold select-none transition-colors min-h-11 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed";
const VARIANT = {
  primary: "bg-accent text-accent-ink hover:bg-accent-hover active:bg-accent-press disabled:bg-soft disabled:text-muted aria-disabled:bg-soft aria-disabled:text-muted",
  secondary: "border-[1.5px] border-ink text-ink hover:bg-soft active:bg-line disabled:border-line disabled:text-muted",
  ghost: "text-blue-text hover:bg-blue-soft active:bg-blue-soft disabled:text-muted",
  danger: "border-[1.5px] border-danger text-danger hover:bg-danger-soft active:bg-danger-soft disabled:border-line disabled:text-muted",
};
const SIZE = { sm: "px-4 text-sm", md: "px-5 text-base", lg: "px-6 text-base min-h-[50px]" };

export function Button({ variant = "primary", size = "md", icon, loading, href, full, className = "", children, disabled, ...rest }: BtnProps) {
  const cls = `${BASE} ${VARIANT[variant]} ${SIZE[size]} ${full ? "w-full" : ""} ${className}`;
  const inner = (
    <>
      {loading ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" /> : icon ? <Icon name={icon} size={20} /> : null}
      <span>{children}</span>
    </>
  );
  if (href && !disabled) return <Link href={href} className={cls} aria-label={rest["aria-label"]}>{inner}</Link>;
  return (
    <button type="button" className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {inner}
    </button>
  );
}

export function IconButton({ icon, label, onClick, href, pressed, className = "" }: { icon: string; label: string; onClick?: () => void; href?: string; pressed?: boolean; className?: string }) {
  const cls = `inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-soft active:bg-line ${className}`;
  if (href) return <Link href={href} aria-label={label} className={cls}><Icon name={icon} /></Link>;
  return <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} className={cls}><Icon name={icon} /></button>;
}

export function Chip({ selected, onClick, children, icon, href, className = "" }: { selected?: boolean; onClick?: () => void; children: ReactNode; icon?: string; href?: string; className?: string }) {
  const cls = `inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-normal transition-colors ${
    selected ? "border-ink bg-accent-soft text-ink font-semibold" : "border-line bg-panel text-ink hover:bg-soft active:bg-line"
  } ${className}`;
  const inner = (
    <>
      {selected ? <Icon name="check" size={16} /> : icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </>
  );
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  return <button type="button" aria-pressed={selected} onClick={onClick} className={cls}>{inner}</button>;
}

export function Tag({ children, icon, tone = "neutral" }: { children: ReactNode; icon?: string; tone?: "neutral" | "warn" | "danger" | "ok" | "info" }) {
  const tones = {
    neutral: "bg-soft text-muted-strong",
    ok: "bg-green-soft text-green-text",
    warn: "bg-orange-soft text-orange-text",
    danger: "bg-danger-soft text-danger",
    info: "bg-blue-soft text-blue-text",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </span>
  );
}

export function Money({ v, sensitive, className = "" }: { v: number; sensitive?: boolean; className?: string }) {
  const { tr, fmt, privacy } = useSession();
  if (sensitive && privacy) return <span className={className} aria-label={tr("مخفی")}>••••</span>;
  if (v < 0) return <bdi dir="rtl" className={className}>{"\u2212"}{fmt.money(-v)}</bdi>;
  return <bdi className={className}>{fmt.money(v)}</bdi>;
}
export function Num({ v, className = "" }: { v: number; className?: string }) {
  const { fmt } = useSession();
  return <bdi className={className}>{fmt.num(v)}</bdi>;
}
export function Digits({ v, className = "" }: { v: string | number; className?: string }) {
  const { fmt } = useSession();
  return <bdi dir="ltr" className={className}>{fmt.digits(v)}</bdi>;
}

export function Field({ label, error, hint, children, id }: { label: string; error?: string; hint?: string; children: (p: { id: string; "aria-invalid": boolean; "aria-describedby"?: string; className: string }) => ReactNode; id?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  const msgId = `${fid}-msg`;
  return (
    <div className="space-y-1">
      <label htmlFor={fid} className="block text-sm font-semibold text-ink">{label}</label>
      {children({
        id: fid,
        "aria-invalid": !!error,
        "aria-describedby": error || hint ? msgId : undefined,
        className: `block min-h-11 w-full rounded-lg border bg-panel px-3 text-base text-ink disabled:bg-surface disabled:text-muted ${error ? "border-danger border-2" : "border-line"}`,
      })}
      {error ? (
        <p id={msgId} className="flex items-center gap-1 text-sm font-fig text-danger"><Icon name="alert" size={16} />{error}</p>
      ) : hint ? (
        <p id={msgId} className="text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextField({ label, value, onChange, error, hint, placeholder, type = "text", dir, disabled, inputMode }: { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; placeholder?: string; type?: string; dir?: "ltr" | "rtl"; disabled?: boolean; inputMode?: "numeric" | "tel" }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(p) => <input {...p} type={type} dir={dir} inputMode={inputMode} disabled={disabled} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

/** Whole-number input: shows grouped digits in the UI's digit system, accepts Latin, Persian and Arabic-Indic digits. */
export function NumberField({ label, value, onChange, error, hint, placeholder, unit, disabled, id }: { label: string; value: number | null; onChange: (v: number | null) => void; error?: string; hint?: string; placeholder?: string; unit?: boolean; disabled?: boolean; id?: string }) {
  const { fmt } = useSession();
  return (
    <Field label={label} error={error} hint={hint} id={id}>
      {(p) => (
        <div className="relative">
          <input
            {...p}
            inputMode="numeric"
            disabled={disabled}
            placeholder={placeholder}
            value={value === null ? "" : fmt.num(value)}
            onChange={(e) => {
              const raw = toLatinDigits(e.target.value).replace(/\D/g, "");
              onChange(raw === "" ? null : Math.min(Number(raw), 9_999_999_999));
            }}
            className={`${p.className} ${unit ? "pe-16" : ""}`}
          />
          {unit ? <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-muted">{fmt.unit}</span> : null}
        </div>
      )}
    </Field>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  const { tr, fmt } = useSession();
  return (
    <div className="inline-flex items-center rounded-full border border-line bg-panel" role="group" aria-label={label}>
      <button type="button" aria-label={tr("افزایش {label}", { label })} disabled={value >= max} onClick={() => onChange(value + 1)} className="inline-flex size-11 items-center justify-center rounded-s-full hover:bg-soft active:bg-line disabled:text-muted"><Icon name="plus" size={18} /></button>
      <span className="min-w-9 text-center font-semibold" aria-live="polite"><bdi>{fmt.id(value)}</bdi></span>
      <button type="button" aria-label={tr("کاهش {label}", { label })} disabled={value <= min} onClick={() => onChange(value - 1)} className="inline-flex size-11 items-center justify-center rounded-e-full hover:bg-soft active:bg-line disabled:text-muted"><Icon name="minus" size={18} /></button>
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, compact }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[]; label: string; compact?: boolean }) {
  const { fmt } = useSession();
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-full border border-line bg-panel p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold ${on ? "bg-accent text-accent-ink" : "text-ink hover:bg-soft"}`}>
            {on && !compact ? <Icon name="check" size={16} /> : null}<span>{o.label}</span>{o.count !== undefined ? <span className={`text-sm ${on ? "opacity-80" : "text-muted"}`}><bdi>{fmt.id(o.count)}</bdi></span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="flex min-h-11 w-full items-center justify-between gap-3 text-start disabled:text-muted">
      <span className="text-base">{label}</span>
      <span className={`flex h-7 w-12 items-center rounded-full px-1 transition-colors ${checked ? "bg-accent" : "bg-line"}`} aria-hidden="true">
        <span className={`flex size-5 items-center justify-center rounded-full transition-transform ${checked ? "-translate-x-5 bg-accent-ink" : "bg-white"}`}>
          {checked ? <Icon name="check" size={12} className="text-accent" /> : null}
        </span>
      </span>
    </button>
  );
}

export function Notice({ tone = "info", icon, children, action }: { tone?: "info" | "warn" | "danger"; icon?: string; children: ReactNode; action?: ReactNode }) {
  const tones = { info: "border-line bg-panel text-ink", warn: "border-warn bg-warn-soft text-warn", danger: "border-danger bg-danger-soft text-danger" };
  const ic = icon ?? (tone === "info" ? "info" : "alert");
  return (
    <div role={tone === "info" ? "status" : "alert"} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${tones[tone]}`}>
      <Icon name={ic} size={20} className="mt-0.5" />
      <div className="min-w-0 flex-1 font-fig">{children}</div>
      {action}
    </div>
  );
}

export function Empty({ text, action, icon = "box" }: { text: string; action?: ReactNode; icon?: string }) {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-soft text-muted"><Icon name={icon} size={28} /></span>
      <p className="text-base font-semibold">{text}</p>
      {action ? <div className="flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Section({ title, children, action, className = "" }: { title?: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={`px-4 py-3 ${className}`}>
      {title || action ? (
        <div className="mb-2 flex min-h-8 items-center justify-between gap-2">
          {title ? <h2 className="text-sm font-semibold text-muted">{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Row({ href, onClick, children, icon, end, danger, disabled }: { href?: string; onClick?: () => void; children: ReactNode; icon?: string; end?: ReactNode; danger?: boolean; disabled?: boolean }) {
  const cls = `flex min-h-12 w-full items-center gap-3 px-4 py-2 text-start hover:bg-soft active:bg-line ${danger ? "text-danger" : ""} ${disabled ? "text-muted" : ""}`;
  const inner = (
    <>
      {icon ? <Icon name={icon} className="text-muted" /> : null}
      <span className="min-w-0 flex-1 font-fig">{children}</span>
      {end ? <span className="flex items-center gap-2 text-sm text-muted">{end}</span> : null}
      {href || onClick ? <Icon name="chevron" size={18} className="text-muted" /> : null}
    </>
  );
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  if (onClick) return <button type="button" onClick={onClick} disabled={disabled} className={cls}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

export function Divided({ children }: { children: ReactNode }) {
  return <div className="card divide-y divide-line overflow-hidden">{children}</div>;
}

export function KV({ k, v, strong, className = "" }: { k: ReactNode; v: ReactNode; strong?: boolean; className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-1.5 ${strong ? "text-base font-semibold" : "text-sm"} ${className}`}>
      <span className={strong ? "" : "text-muted"}>{k}</span>
      <span className="font-semibold">{v}</span>
    </div>
  );
}

/** Product photo placeholder: initial letter + colour swatch label (no real images in the prototype). */
export function Thumb({ name, size = 48 }: { name: string; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-lg border border-line bg-soft text-lg font-semibold text-muted" style={{ width: size, height: size }} aria-hidden="true">
      {name.trim().charAt(0)}
    </span>
  );
}

/** Separator between inline facts. A vertical bar cannot be mistaken for the Persian zero the way a middle dot can. */
export function Sep() {
  return <span aria-hidden="true" className="mx-1.5 text-muted/60">|</span>;
}

/** Round badge with a solid meaning colour (orange = needs action, green = money in, blue = orders/info). */
export function Badge({ icon, tone = "neutral", size = 36 }: { icon: string; tone?: "orange" | "green" | "blue" | "neutral"; size?: number }) {
  const tones = { orange: "bg-orange text-on-fill", green: "bg-green text-on-fill", blue: "bg-blue text-on-fill", neutral: "bg-line text-muted-strong" };
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full ${tones[tone]}`} style={{ width: size, height: size }} aria-hidden="true">
      <Icon name={icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

/** Summary card. A 4 px strip on the top edge appears only when the content needs action (orange) or is money in (green). */
export function StripCard({ strip, children, className = "", pad = "", href }: { strip?: "orange" | "green"; children: ReactNode; className?: string; pad?: string; href?: string }) {
  const bar = strip === "orange" ? "bg-orange-strip" : "bg-green-strip";
  const inner = (
    <>
      {strip ? <span className={`block h-1 ${bar}`} aria-hidden="true" /> : null}
      <div className={pad}>{children}</div>
    </>
  );
  const cls = `card block overflow-hidden ${href ? "hover:bg-soft active:bg-line" : ""} ${className}`;
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  return <div className={cls}>{inner}</div>;
}

/** The big centred figure: small muted caption above, 44 px figure with the unit beside it. */
export function BigFigure({ caption, children, unit, size = "hero", className = "" }: { caption?: ReactNode; children: ReactNode; unit?: string; size?: "hero" | "big"; className?: string }) {
  return (
    <div className={`text-center ${className}`}>
      {caption ? <p className="text-xs text-muted">{caption}</p> : null}
      <p className={`fig leading-tight ${size === "hero" ? "text-hero" : "text-2xl"}`}>
        {children}
        {unit ? <small className="ms-1.5 text-sm font-normal tracking-normal text-muted">{unit}</small> : null}
      </p>
    </div>
  );
}

/** Money as a figure: the number in the figure style, the unit small beside it. Respects privacy for sensitive values. */
export function BigMoney({ v, sensitive, className = "" }: { v: number; sensitive?: boolean; className?: string }) {
  const { tr, fmt, privacy } = useSession();
  if (sensitive && privacy) return <span className={className} aria-label={tr("مخفی")}>••••</span>;
  return (
    <bdi className={className}>
      {v < 0 ? "\u2212" : ""}{fmt.amount(Math.abs(v))}
      <small className="ms-1.5 text-sm font-normal tracking-normal text-muted">{fmt.unit}</small>
    </bdi>
  );
}

/** Titled solid card: title row inside the card (D style), optional meta at the other end and a meaning strip. */
export function InfoCard({ title, meta, strip, children, flush, className = "" }: { title: string; meta?: ReactNode; strip?: "orange" | "green"; children: ReactNode; flush?: boolean; className?: string }) {
  return (
    <StripCard strip={strip} className={className}>
      <div className="flex min-h-11 items-center justify-between gap-2 px-4 pt-1.5">
        <h2 className="font-semibold">{title}</h2>
        {meta ? <span className="text-xs text-muted">{meta}</span> : null}
      </div>
      <div className={flush ? "divide-y divide-line" : "px-4 pb-3.5"}>{children}</div>
    </StripCard>
  );
}
