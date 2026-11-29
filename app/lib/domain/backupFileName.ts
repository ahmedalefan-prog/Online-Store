import { tehranParts } from "./dates";

/**
 * ADR-004 file name: `<prefix>-<kind>-<YYYY-MM-DD>-<HHmm>.zip`, Tehran date/time, Latin digits.
 * `prefix` = the shop's Latin name slugified (a-z, 0-9, "-", <= 24 chars) when it has Latin letters, else "store".
 * `kind` accepts the manifest value (`data_only`) or the file-name value (`data`).
 */
export function backupFileName(kind: "full" | "data" | "data_only", now: Date | number | string, shopName: string): string {
  const p = tehranParts(now);
  const k = kind === "full" ? "full" : "data";
  let prefix = "store";
  if (/[a-z]/i.test(shopName)) {
    const slug = shopName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 24).replace(/-+$/, "");
    if (slug) prefix = slug;
  }
  return `${prefix}-${k}-${p.date}-${p.hhmm}.zip`;
}
