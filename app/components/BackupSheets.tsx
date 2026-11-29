"use client";
// Backup (change #1: full and quick) and restore (change #2: Settings and the first-run screen) flows.
import { useCallback, useState } from "react";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { useErrorText } from "@/components/errors";
import { Button, KV, Notice, Panel } from "@/components/ui";
import { getBackupPhotos } from "@/lib/data/photoStore";
import { useDataControl, useDb, useRepo } from "@/lib/data/provider";
import { buildBackup, restoreBackup, validateBackup, type BackupKind, type BackupPreview, type RestoreResult } from "@/lib/db/backup";
import { DomainError } from "@/lib/domain/errors";
import { pickBackupFile, shareBackup } from "@/lib/native/backup-files";
import { saveSafetySnapshot } from "@/lib/native/snapshots";
import { useSession } from "@/lib/session";

export type BackupPhase = "idle" | "running" | "ok" | "failed" | "cancelled";
export type BackupOutcome = { kind: BackupKind; fileName: string; sizeBytes: number } | null;

/**
 * buildBackup -> share sheet -> recordBackupShared (only after the share succeeded; a dismissed sheet records nothing, FR-67).
 * One state per screen: `phase` and the running kind drive the two buttons.
 */
export function useBackup() {
  const { tr, toast } = useSession();
  const repo = useRepo();
  const { bump } = useDataControl();
  const [phase, setPhase] = useState<BackupPhase>("idle");
  const [kind, setKind] = useState<BackupKind>("full");
  const [outcome, setOutcome] = useState<BackupOutcome>(null);
  const [problem, setProblem] = useState("");
  const start = useCallback(async (k: BackupKind) => {
    if (phase === "running") return;
    setKind(k);
    setPhase("running");
    setProblem("");
    setOutcome(null);
    let built;
    try {
      built = await buildBackup(repo.ctx, k, await getBackupPhotos(), { appVersion: "0.1.0" });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
      setPhase("failed");
      await repo.settings.recordBackupFailed(k, e instanceof Error ? e.message : String(e)).catch(() => {});
      return;
    }
    let shared = false;
    try {
      shared = await shareBackup(built.bytes, built.fileName, tr("ارسال فایل پشتیبان"));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
      setPhase("failed");
      return;
    }
    if (!shared) { setPhase("cancelled"); return; }
    try {
      await repo.settings.recordBackupShared(k, { fileName: built.fileName, sizeBytes: built.bytes.length, photoCount: built.manifest.photos.count });
      bump();
    } catch { /* the file was shared; only the reminder bookkeeping failed */ }
    setOutcome({ kind: k, fileName: built.fileName, sizeBytes: built.bytes.length });
    setPhase("ok");
    toast(tr("فایل پشتیبان آماده شد"), "ok");
  }, [phase, repo, bump, toast, tr]);
  return { phase, kind, outcome, problem, start, reset: () => setPhase("idle"), setPhase, setKind };
}

type Step = { s: "pick" } | { s: "preview"; bytes: Uint8Array; preview: BackupPreview } | { s: "running" };

/**
 * Restore: pick a file, show what is inside (validateBackup(...).preview), confirm, restoreBackup(... onSnapshot).
 * `replacing` is false on the first-run screen (nothing to replace, so no warning and no snapshot is made by restoreBackup).
 */
export function RestoreSheet({ open, onClose, onRestored, replacing }: { open: boolean; onClose: () => void; onRestored: (r: RestoreResult) => void; replacing: boolean }) {
  const { tr, fmt } = useSession();
  const db = useDb();
  const { bump } = useDataControl();
  const errorText = useErrorText();
  const [step, setStep] = useState<Step>({ s: "pick" });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => { if (step.s === "running") return; setStep({ s: "pick" }); setProblem(""); onClose(); };

  async function choose() {
    setProblem("");
    setBusy(true);
    try {
      const bytes = await pickBackupFile();
      if (!bytes) return;
      const parsed = await validateBackup(bytes);
      setStep({ s: "preview", bytes, preview: parsed.preview });
    } catch (e) {
      setProblem(e instanceof DomainError ? errorText(e) : tr("فایل خوانده نشد؛ دوباره تلاش کنید"));
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (step.s !== "preview") return;
    const bytes = step.bytes;
    setStep({ s: "running" });
    try {
      const result = await restoreBackup(db, bytes, await getBackupPhotos(), { onSnapshot: (snap) => saveSafetySnapshot(snap.fileName, snap.bytes) });
      bump();
      setStep({ s: "pick" });
      onRestored(result);
    } catch (e) {
      setStep({ s: "pick" });
      setProblem(e instanceof DomainError ? errorText(e) : tr("بازیابی انجام نشد؛ اطلاعات فعلی دست‌نخورده ماند"));
    }
  }

  const p = step.s === "preview" ? step.preview : null;
  return (
    <Sheet open={open} onClose={close} title={step.s === "running" ? tr("در حال بازیابی…") : p ? tr("بازیابی از این فایل؟") : tr("بازیابی از نسخهٔ پشتیبان")}
      footer={p ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setStep({ s: "pick" })}>{tr("انصراف")}</Button>
          <Button variant={replacing ? "danger" : "primary"} onClick={() => void confirm()}>{replacing ? tr("جایگزینی و بازیابی") : tr("بازیابی این نسخه")}</Button>
        </div>
      ) : undefined}>
      {step.s === "running" ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center" role="status" aria-busy="true">
          <span className="size-8 animate-spin rounded-full border-[3px] border-line border-t-ink" aria-hidden="true" />
          <p className="text-sm text-muted">{tr("در حال بازیابی…")}</p>
        </div>
      ) : p ? (
        <div className="space-y-3 pt-2">
          <Panel className="space-y-1 p-4">
            <p className="flex items-center gap-2 font-semibold"><Icon name="archive" size={20} />{tr("نسخهٔ پشتیبان {date}", { date: fmt.digits(p.createdSolar) })}<span className="text-muted">{p.kind === "full" ? tr("کامل") : tr("سریع، بدون عکس")}</span></p>
            {p.shopName ? <KV k={tr("فروشگاه")} v={p.shopName} /> : null}
            <KV k={tr("محصول")} v={<bdi>{fmt.id(p.counts.product ?? 0)}</bdi>} />
            <KV k={tr("سفارش")} v={<bdi>{fmt.id(p.counts.orders ?? 0)}</bdi>} />
            <KV k={tr("مشتری")} v={<bdi>{fmt.id(p.counts.customer ?? 0)}</bdi>} />
            {p.kind === "full" ? <KV k={tr("عکس")} v={<bdi>{fmt.id(p.photoCount)}</bdi>} /> : null}
          </Panel>
          {p.kind === "data_only" ? <p className="text-sm text-muted">{replacing ? tr("عکس‌ها در این فایل نیستند؛ عکس‌های فعلی گوشی حفظ می‌شوند") : tr("عکس‌ها در این فایل نیستند؛ بعداً می‌توانید عکس اضافه کنید")}</p> : null}
          {replacing ? <Notice tone="warn">{tr("اطلاعات فعلی برنامه با اطلاعات این فایل جایگزین می‌شود. این کار برگشت ندارد.")}</Notice> : null}
        </div>
      ) : (
        <div className="space-y-3 pt-2">
          <p className="text-sm text-muted">{tr("فایل پشتیبانی را که قبلاً ساخته‌اید انتخاب کنید (پسوند zip).")}</p>
          {problem ? <Notice tone="danger">{problem}</Notice> : null}
          <Button full size="lg" icon="file" loading={busy} onClick={() => void choose()}>{tr("انتخاب فایل پشتیبان")}</Button>
        </div>
      )}
    </Sheet>
  );
}
