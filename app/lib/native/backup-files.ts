import { registerPlugin } from "@capacitor/core";
import { isNative } from "./platform";
import { base64ToBytes, bytesToBase64 } from "./photos";

type FilePickerPlugin = {
  pick(): Promise<{ cancelled: boolean; path?: string; uri?: string; name?: string; size?: number }>;
  clear(): Promise<void>;
};
const FilePicker = registerPlugin<FilePickerPlugin>("FilePicker");

const safeName = (n: string) => n.replace(/[\\/:*?"<>|]+/g, "-");

/**
 * Writes the backup bytes to the app cache and opens the Android share sheet (WhatsApp, Telegram, Drive, "Save to"...).
 * `fileName` comes from the domain's backupFileName(). Returns true when the share sheet was opened and a target was chosen
 * (the app cannot know whether the target really received the file), false when dismissed.
 * Web: downloads the file through an <a download>. The cached copy is deleted afterwards (FR-69).
 * NOTE: bytes cross the Capacitor bridge as base64 (+33 %); fine for data-only backups and small shops, a native zip/share
 * path (BackupArchivePlugin, ADR-004) is the follow-up for multi-hundred-MB full backups.
 */
export async function shareBackup(bytes: Uint8Array, fileName: string, title?: string): Promise<boolean> {
  const name = safeName(fileName);
  if (!isNative()) {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  }
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  const { Share } = await import("@capacitor/share");
  const path = `share/${name}`;
  const w = await Filesystem.writeFile({ path, data: bytesToBase64(bytes), directory: Directory.Cache, recursive: true });
  try {
    await Share.share({ files: [w.uri], title, dialogTitle: title });
    return true;
  } catch {
    return false; // dismissed
  } finally {
    // Share.share resolves when the chooser closes; the target app has already received a content grant or read the file.
    try { await Filesystem.deleteFile({ path, directory: Directory.Cache }); } catch { /* ignore */ }
  }
}

/**
 * Opens the system document picker (Storage Access Framework, no storage permission) and returns the file bytes,
 * or null when the user cancels. Web: <input type="file">. Throws on read errors.
 */
export async function pickBackupFile(): Promise<Uint8Array | null> {
  if (!isNative()) return pickOnWeb();
  const r = await FilePicker.pick();
  if (r.cancelled || !r.uri) return null;
  try {
    const { Filesystem } = await import("@capacitor/filesystem");
    const f = await Filesystem.readFile({ path: r.uri });
    if (typeof f.data !== "string") return new Uint8Array(await f.data.arrayBuffer());
    return base64ToBytes(f.data);
  } finally {
    try { await FilePicker.clear(); } catch { /* ignore */ }
  }
}

function pickOnWeb(): Promise<Uint8Array | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".zip,application/zip,application/octet-stream";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      try { resolve(new Uint8Array(await f.arrayBuffer())); } catch (e) { reject(e); }
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}
