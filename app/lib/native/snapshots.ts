import { bytesToBase64 } from "./photos";
import { isNative } from "./platform";

const DIR = "snapshots";
const KEEP_MS = 7 * 24 * 3600 * 1000;

/**
 * ADR-004 step 4: the data-only safety snapshot taken before a restore over existing data. Internal, never shared, no UI in v1;
 * kept 7 days in the app's private storage (older ones are removed here). Web preview: nothing is stored.
 */
export async function saveSafetySnapshot(fileName: string, bytes: Uint8Array): Promise<void> {
  if (!isNative()) return;
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  await Filesystem.writeFile({ path: `${DIR}/${fileName}`, data: bytesToBase64(bytes), directory: Directory.Data, recursive: true });
  try {
    const { files } = await Filesystem.readdir({ path: DIR, directory: Directory.Data });
    for (const f of files) if (f.mtime !== undefined && Date.now() - f.mtime > KEEP_MS) await Filesystem.deleteFile({ path: `${DIR}/${f.name}`, directory: Directory.Data });
  } catch { /* cleanup is best effort */ }
}
