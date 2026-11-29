import { Capacitor } from "@capacitor/core";
import { isNative } from "./platform";

/** ADR-005 limits. */
export const PHOTO_MAX_SIDE = 1200;
export const PHOTO_MAX_BYTES = 300 * 1024;
export const THUMB_SIDE = 240;

export type PhotoInfo = { id: string; bytes: number };

export interface PhotoStore {
  /** Ids of all stored full-size photos (thumbnails excluded) with their size in bytes. */
  list(): Promise<PhotoInfo[]>;
  /** Full-size JPEG bytes, or null when the file does not exist. */
  read(id: string): Promise<Uint8Array | null>;
  /** Writes photos/<id>.jpg (and photos/<id>_t.jpg when a thumbnail is given). Overwrites. */
  write(id: string, bytes: Uint8Array, thumb?: Uint8Array): Promise<void>;
  /** Deletes the full photo and its thumbnail; no error when missing. */
  delete(id: string): Promise<void>;
  /** Thumbnail bytes (240 px) or null. */
  readThumb(id: string): Promise<Uint8Array | null>;
  /** URL usable in <img src> (WebView file URL on Android, object URL on web) or null when missing. */
  url(id: string, thumb?: boolean): Promise<string | null>;
}

const DIR = "photos";
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const assertId = (id: string) => {
  if (!ID_RE.test(id)) throw new Error("invalid photo id");
};
const fullPath = (id: string) => `${DIR}/${id}.jpg`;
const thumbPath = (id: string) => `${DIR}/${id}_t.jpg`;

export function bytesToBase64(bytes: Uint8Array): string {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode(...bytes.subarray(i, i + CH));
  return btoa(s);
}

export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---- Android: files in Directory.Data/photos ----
async function nativeStore(): Promise<PhotoStore> {
  const { Filesystem, Directory } = await import("@capacitor/filesystem");
  const directory = Directory.Data;
  const readBytes = async (path: string): Promise<Uint8Array | null> => {
    try {
      const r = await Filesystem.readFile({ path, directory });
      if (typeof r.data !== "string") return new Uint8Array(await r.data.arrayBuffer());
      return base64ToBytes(r.data);
    } catch {
      return null;
    }
  };
  const rm = async (path: string) => {
    try { await Filesystem.deleteFile({ path, directory }); } catch { /* already gone */ }
  };
  return {
    async list() {
      try {
        const r = await Filesystem.readdir({ path: DIR, directory });
        return r.files
          .filter((f) => f.type === "file" && f.name.endsWith(".jpg") && !f.name.endsWith("_t.jpg"))
          .map((f) => ({ id: f.name.slice(0, -4), bytes: f.size }));
      } catch {
        return []; // directory not created yet
      }
    },
    read: (id) => (assertId(id), readBytes(fullPath(id))),
    readThumb: (id) => (assertId(id), readBytes(thumbPath(id))),
    async write(id, bytes, thumb) {
      assertId(id);
      await Filesystem.writeFile({ path: fullPath(id), directory, data: bytesToBase64(bytes), recursive: true });
      if (thumb) await Filesystem.writeFile({ path: thumbPath(id), directory, data: bytesToBase64(thumb), recursive: true });
    },
    async delete(id) {
      assertId(id);
      await rm(fullPath(id));
      await rm(thumbPath(id));
    },
    async url(id, thumb = false) {
      assertId(id);
      try {
        const p = thumb ? thumbPath(id) : fullPath(id);
        const { uri } = await Filesystem.getUri({ path: p, directory });
        await Filesystem.stat({ path: p, directory }); // throws when missing
        return Capacitor.convertFileSrc(uri);
      } catch {
        return null;
      }
    },
  };
}

// ---- Web preview / tests: in memory (lost on reload; the web build is a preview only) ----
function memoryStore(): PhotoStore {
  const full = new Map<string, Uint8Array>();
  const thumbs = new Map<string, Uint8Array>();
  const urls = new Map<string, string>();
  const toUrl = (key: string, b: Uint8Array) => {
    let u = urls.get(key);
    if (!u) {
      u = URL.createObjectURL(new Blob([b as BlobPart], { type: "image/jpeg" }));
      urls.set(key, u);
    }
    return u;
  };
  return {
    async list() { return [...full].map(([id, b]) => ({ id, bytes: b.length })); },
    async read(id) { assertId(id); return full.get(id) ?? null; },
    async readThumb(id) { assertId(id); return thumbs.get(id) ?? null; },
    async write(id, bytes, thumb) {
      assertId(id);
      full.set(id, bytes);
      if (thumb) thumbs.set(id, thumb);
      for (const k of [id, `${id}_t`]) { const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } }
    },
    async delete(id) {
      assertId(id);
      full.delete(id);
      thumbs.delete(id);
      for (const k of [id, `${id}_t`]) { const u = urls.get(k); if (u) { URL.revokeObjectURL(u); urls.delete(k); } }
    },
    async url(id, thumb = false) {
      assertId(id);
      const b = (thumb ? thumbs : full).get(id);
      return b ? toUrl(thumb ? `${id}_t` : id, b) : null;
    },
  };
}

let store: Promise<PhotoStore> | null = null;
/** The photo store for this platform (singleton). */
export function getPhotoStore(): Promise<PhotoStore> {
  store ??= isNative() ? nativeStore() : Promise.resolve(memoryStore());
  return store;
}

// ---- Compression (WebView canvas, ADR-005) ----
export type CompressedPhoto = { bytes: Uint8Array; thumb: Uint8Array; width: number; height: number };

async function drawToJpeg(bmp: ImageBitmap, maxSide: number, quality: number): Promise<{ blob: Blob; w: number; h: number }> {
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.fillStyle = "#ffffff"; // JPEG has no alpha
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality));
  canvas.width = canvas.height = 0; // release the bitmap memory early
  if (!blob) throw new Error("JPEG encoding failed");
  return { blob, w, h };
}

/**
 * Decodes an image file (camera or gallery), applies EXIF orientation, scales the longest side to 1,200 px and encodes JPEG
 * starting at q=0.82, stepping down by 0.07 to 0.5 until <= 300 KB; if still larger, retries at 1,000 px. Also makes a 240 px thumbnail.
 * Works the same on web. Throws when the file cannot be decoded.
 */
export async function compressImage(file: Blob): Promise<CompressedPhoto> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    let result: { blob: Blob; w: number; h: number } | null = null;
    for (const side of [PHOTO_MAX_SIDE, 1000]) {
      for (let q = 0.82; q >= 0.5 - 1e-9; q -= 0.07) {
        result = await drawToJpeg(bmp, side, q);
        if (result.blob.size <= PHOTO_MAX_BYTES) break;
      }
      if (result && result.blob.size <= PHOTO_MAX_BYTES) break;
    }
    if (!result) throw new Error("compression failed");
    const thumb = await drawToJpeg(bmp, THUMB_SIDE, 0.7);
    return {
      bytes: new Uint8Array(await result.blob.arrayBuffer()),
      thumb: new Uint8Array(await thumb.blob.arrayBuffer()),
      width: result.w,
      height: result.h,
    };
  } finally {
    bmp.close();
  }
}

/** compress -> write file(s). The caller inserts the product_photo row afterwards (ADR-005 write order). */
export async function savePhoto(id: string, file: Blob): Promise<{ width: number; height: number; bytes: number }> {
  const c = await compressImage(file);
  await (await getPhotoStore()).write(id, c.bytes, c.thumb);
  return { width: c.width, height: c.height, bytes: c.bytes.length };
}
