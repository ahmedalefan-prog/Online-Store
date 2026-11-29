// Adapts the native/web photo store (lib/native/photos.ts: list() -> {id, bytes}[], read() -> null when missing, thumbnails as a second argument)
// to the PhotoStore the backup code expects (lib/db/backup.ts: ids and `<id>_t` thumbnail ids, read() throws when missing).
// On the phone it sits on Directory.Data/photos; on the web preview getPhotoStore() is an in-memory store.
import type { PhotoStore as BackupPhotoStore } from "../db/backup";
import { getPhotoStore, type PhotoStore } from "../native/photos";

const isThumb = (id: string) => id.endsWith("_t");
const baseOf = (id: string) => (isThumb(id) ? id.slice(0, -2) : id);

export function backupPhotoStore(ps: PhotoStore): BackupPhotoStore {
  // A thumbnail can arrive before its full photo while a backup is restored; it waits here and is written together with the photo.
  const pendingThumbs = new Map<string, Uint8Array>();
  return {
    async list() {
      const out: string[] = [];
      for (const p of await ps.list()) {
        out.push(p.id);
        if (await ps.readThumb(p.id)) out.push(`${p.id}_t`);
      }
      return out;
    },
    async read(id) {
      const b = isThumb(id) ? await ps.readThumb(baseOf(id)) : await ps.read(id);
      if (!b) throw new Error(`photo ${id} missing`);
      return b;
    },
    async write(id, bytes) {
      if (isThumb(id)) {
        const full = await ps.read(baseOf(id));
        if (full) await ps.write(baseOf(id), full, bytes);
        else pendingThumbs.set(baseOf(id), bytes);
        return;
      }
      const thumb = pendingThumbs.get(id) ?? undefined;
      pendingThumbs.delete(id);
      await ps.write(id, bytes, thumb);
    },
    async delete(id) {
      await ps.delete(baseOf(id)); // the native store always removes the photo and its thumbnail together
    },
  };
}

let shared: Promise<BackupPhotoStore> | null = null;
/** The backup PhotoStore of this platform (singleton). */
export function getBackupPhotos(): Promise<BackupPhotoStore> {
  shared ??= getPhotoStore().then(backupPhotoStore);
  return shared;
}
