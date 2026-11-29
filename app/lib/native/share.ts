import { isNative } from "./platform";

/** Opens the Android share sheet with a text. Returns false on web (callers keep their mock sheet) or when the user dismisses it. */
export async function shareText(text: string, title?: string): Promise<boolean> {
  if (!isNative()) return false;
  const { Share } = await import("@capacitor/share");
  try {
    await Share.share({ text, title, dialogTitle: title });
    return true;
  } catch {
    return false; // dismissed
  }
}

export type SharedFile = { name: string; content: string; mime: string; base64?: boolean };

const safeName = (n: string) => n.replace(/[\\/:*?"<>|]+/g, "-");

/** Writes the files to the app cache and opens the Android share sheet. `content` is UTF-8 text unless base64 is true. */
export async function shareFiles(files: SharedFile[], title?: string): Promise<boolean> {
  if (!isNative()) return false;
  const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
  const { Share } = await import("@capacitor/share");
  const uris: string[] = [];
  for (const f of files) {
    const path = `share/${safeName(f.name)}`;
    const r = await Filesystem.writeFile({
      path,
      data: f.content,
      directory: Directory.Cache,
      recursive: true,
      ...(f.base64 ? {} : { encoding: Encoding.UTF8 }),
    });
    uris.push(r.uri);
  }
  try {
    await Share.share({ files: uris, title, dialogTitle: title });
    return true;
  } catch {
    return false; // dismissed
  }
}

export const shareFile = (name: string, content: string, mime: string, base64 = false, title?: string) =>
  shareFiles([{ name, content, mime, base64 }], title);

/** Renders DOM elements to PNG (Persian text is drawn by the WebView, so shaping is correct) and returns base64 without the data: prefix. */
export async function elementsToPng(els: HTMLElement[]): Promise<string[]> {
  const { toPng } = await import("html-to-image");
  const out: string[] = [];
  for (const e of els) {
    const url = await toPng(e, { pixelRatio: 2, backgroundColor: "#ffffff", cacheBust: true });
    out.push(url.slice(url.indexOf(",") + 1));
  }
  return out;
}
