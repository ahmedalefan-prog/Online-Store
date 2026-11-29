"use client";
// Shared list pattern: collapsible header search, one "فیلتر" button + bottom sheet, one summary row for active filters.
import { useEffect, useRef } from "react";
import { useSession } from "@/lib/session";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Button, Chip, IconButton } from "./ui";

export type ListSearch = { open: boolean; setOpen: (v: boolean) => void; text: string; setText: (v: string) => void; placeholder: string };
export type ListAdd = { label: string; name: string; href?: string; onClick?: () => void };

/** Header of a list screen. Search icon swaps the title row for a search field; the filter button opens the filter sheet. */
export function ListHeader({ title, backHref, add, search, filter }: {
  title: string;
  backHref?: string;
  add?: ListAdd;
  search?: ListSearch;
  filter?: { count: number; onOpen: () => void };
}) {
  const { tr, t, fmt, privacy, togglePrivacy } = useSession();
  const inputRef = useRef<HTMLInputElement>(null);
  const searching = !!search?.open;
  useEffect(() => { if (searching) inputRef.current?.focus(); }, [searching]);
  const close = () => { search?.setText(""); search?.setOpen(false); };

  if (search && searching) {
    return (
      <header className="glass sticky top-banner z-30">
        <div className="mx-auto flex h-14 max-w-lg items-center gap-1 ps-1 pe-3">
          <IconButton icon="back" label={tr("بستن جستجو")} onClick={close} />
          <div className="relative min-w-0 flex-1">
            <Icon name="search" size={20} className="pointer-events-none absolute inset-y-0 start-3 my-auto text-muted" />
            <input ref={inputRef} role="searchbox" aria-label={search.placeholder} type="text" enterKeyHint="search" value={search.text} onChange={(e) => search.setText(e.target.value)} placeholder={search.placeholder}
              className="block min-h-11 w-full rounded-full border border-line bg-panel ps-10 pe-11 text-base placeholder:text-muted" />
            {search.text ? (
              <button type="button" aria-label={tr("پاک کردن جستجو")} onClick={() => { search.setText(""); inputRef.current?.focus(); }} className="absolute inset-y-0 end-0 inline-flex size-11 items-center justify-center rounded-full text-muted-strong hover:text-ink">
                <Icon name="x" size={18} />
              </button>
            ) : null}
          </div>
        </div>
      </header>
    );
  }

  const n = filter?.count ?? 0;
  const labelled = !!filter && !add; // with an add button the filter collapses to an icon (360 px)
  return (
    <header className="glass sticky top-banner z-30">
      <div className={`mx-auto flex h-14 max-w-lg items-center gap-1 pe-2 ${backHref ? "ps-1" : "ps-4"}`}>
        {backHref ? <IconButton icon="back" label={t("c.back")} href={backHref} /> : null}
        <h1 className="min-w-0 flex-1 truncate text-base font-semibold leading-tight">{title}</h1>
        {add ? (
          add.href
            ? <Button size="sm" icon="plus" href={add.href} aria-label={add.name} className="px-3! gap-1!">{add.label}</Button>
            : <Button size="sm" icon="plus" onClick={add.onClick} aria-label={add.name} className="px-3! gap-1!">{add.label}</Button>
        ) : null}
        {search ? <IconButton icon="search" label={t("c.search")} onClick={() => search.setOpen(true)} /> : null}
        {filter ? (
          <button type="button" aria-haspopup="dialog" aria-label={n ? tr("فیلتر، {n} فعال", { n: String(n) }) : tr("فیلتر")} onClick={filter.onOpen}
            className={`relative inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-ink hover:bg-soft active:bg-line ${labelled ? "px-3" : ""} ${n ? "bg-accent-soft" : ""}`}>
            <Icon name="sliders" />
            {labelled ? <span>{tr("فیلتر")}</span> : null}
            {n ? (
              <span aria-hidden="true" className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-xs font-semibold text-accent-ink ${labelled ? "" : "absolute -end-0.5 -top-0.5"}`}>
                <bdi>{fmt.id(n)}</bdi>
              </span>
            ) : null}
          </button>
        ) : null}
        <IconButton icon={privacy ? "eyeOff" : "eye"} label={privacy ? t("c.privacyOn") : t("c.privacyOff")} pressed={!privacy} onClick={togglePrivacy} />
      </div>
    </header>
  );
}

export type FilterGroup = { id: string; label: string; options: { value: string; label: string }[]; value: string | null; onChange: (v: string | null) => void };

/** Bottom sheet with every filter grouped. Choices apply live; the footer shows how many results they give. */
export function FilterSheet({ open, onClose, groups, resultCount, activeCount, onClear }: { open: boolean; onClose: () => void; groups: FilterGroup[]; resultCount: number; activeCount: number; onClear: () => void }) {
  const { tr, fmt } = useSession();
  return (
    <Sheet open={open} onClose={onClose} title={tr("فیلتر")}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" className="whitespace-nowrap" disabled={activeCount === 0} onClick={onClear}>{tr("پاک کردن")}</Button>
          <Button full size="lg" onClick={onClose}>{tr("نمایش {n} نتیجه", { n: fmt.id(resultCount) })}</Button>
        </div>
      }>
      <div className="space-y-4 pt-1">
        {groups.map((g) => (
          <div key={g.id} role="group" aria-label={g.label} className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-strong">{g.label}</h3>
            <div className="flex flex-wrap gap-2">
              {g.options.map((o) => <Chip key={o.value} selected={g.value === o.value} onClick={() => g.onChange(g.value === o.value ? null : o.value)}>{o.label}</Chip>)}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** One summary row under the header, only while filters are active. */
export function ActiveFilters({ labels, onClear }: { labels: string[]; onClear: () => void }) {
  const { tr, fmt } = useSession();
  if (labels.length === 0) return null;
  return (
    <div className="mx-4 mt-3 flex items-center gap-1 rounded-lg bg-soft ps-3 text-sm">
      <p className="min-w-0 flex-1 truncate" role="status">
        <span className="font-semibold">{tr("{n} فیلتر فعال:", { n: fmt.id(labels.length) })}</span>
        <span className="text-muted-strong"> {labels.join(tr("، "))}</span>
      </p>
      <button type="button" onClick={onClear} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-3 font-semibold text-blue-text hover:bg-line active:bg-line">
        <Icon name="x" size={16} />{tr("پاک کردن")}
      </button>
    </div>
  );
}
