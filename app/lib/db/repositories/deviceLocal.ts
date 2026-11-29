import { toIso } from "../../domain/dates";
import { DomainError } from "../../domain/errors";
import { lockoutSeconds, normalisePin } from "../../domain/lockout";
import { type Ctx, asBool, one } from "./shared";

/** ADR-008 default; tuned on the reference phone so one verification takes about 300 ms. */
export const DEFAULT_PIN_ITERATIONS = 310_000;

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function pbkdf2(pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
  return new Uint8Array(bits);
}
function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export type DeviceLocal = { hasPin: boolean; setupComplete: boolean; appLockEnabled: boolean; printerId: string | null; restorePending: boolean; pinFailures: number; pinLockedUntil: string | null };
type Row = { privacy_pin_hash: string | null; setup_complete: number; app_lock_enabled: number; printer_id: string | null; restore_pending: number; pin_failures: number; pin_locked_until: string | null };

/** Never returns the hash or salt. */
export async function getDeviceLocal(ctx: Ctx): Promise<DeviceLocal> {
  const r = (await one<Row>(ctx.db, `SELECT * FROM device_local WHERE id = 1`))!;
  return { hasPin: !!r.privacy_pin_hash, setupComplete: asBool(r.setup_complete), appLockEnabled: asBool(r.app_lock_enabled), printerId: r.printer_id, restorePending: asBool(r.restore_pending), pinFailures: r.pin_failures, pinLockedUntil: r.pin_locked_until };
}

/** SEC-01: exactly 4 digits (any digit system), PBKDF2-SHA-256, random 16-byte salt, stored device-locally only. Resets the lockout. */
export async function setPin(ctx: Ctx, pin: string): Promise<void> {
  const p = normalisePin(pin);
  if (!p) throw new DomainError("bad_pin", "The PIN must be exactly 4 digits");
  const iterations = ctx.pinIterations ?? DEFAULT_PIN_ITERATIONS;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(p, salt, iterations);
  await ctx.db.exec(`UPDATE device_local SET privacy_pin_hash = ?, privacy_pin_salt = ?, pin_iterations = ?, pin_failures = 0, pin_locked_until = NULL WHERE id = 1`, [b64(hash), b64(salt), iterations]);
}

export type PinResult = { ok: boolean; locked: boolean; /** seconds to wait while locked or just locked */ retryAfterSeconds: number; failures: number };

/**
 * SEC-01/02. The failure is written BEFORE the result is returned (a kill cannot reset the counter), and an attempt
 * while locked is rejected without checking the PIN or counting. 5 wrong -> 30 s, doubling to a 15 min cap.
 */
export async function verifyPin(ctx: Ctx, pin: string): Promise<PinResult> {
  const row = (await one<Row & { privacy_pin_salt: string | null; pin_iterations: number | null }>(ctx.db, `SELECT * FROM device_local WHERE id = 1`))!;
  const now = ctx.now().getTime();
  if (row.pin_locked_until && Date.parse(row.pin_locked_until) > now) {
    return { ok: false, locked: true, retryAfterSeconds: Math.ceil((Date.parse(row.pin_locked_until) - now) / 1000), failures: row.pin_failures };
  }
  if (!row.privacy_pin_hash || !row.privacy_pin_salt || !row.pin_iterations) throw new DomainError("no_pin", "No PIN has been set on this phone");
  const failures = row.pin_failures + 1;
  await ctx.db.exec(`UPDATE device_local SET pin_failures = ? WHERE id = 1`, [failures]); // persisted before the comparison
  const p = normalisePin(pin);
  const ok = p !== null && equalBytes(await pbkdf2(p, unb64(row.privacy_pin_salt), row.pin_iterations), unb64(row.privacy_pin_hash));
  if (ok) {
    await ctx.db.exec(`UPDATE device_local SET pin_failures = 0, pin_locked_until = NULL WHERE id = 1`);
    return { ok: true, locked: false, retryAfterSeconds: 0, failures: 0 };
  }
  const wait = lockoutSeconds(failures);
  if (wait > 0) await ctx.db.exec(`UPDATE device_local SET pin_locked_until = ? WHERE id = 1`, [toIso(now + wait * 1000)]);
  return { ok: false, locked: wait > 0, retryAfterSeconds: wait, failures };
}

/** SEC-04: the caller has ALREADY passed the phone's screen-lock prompt (native). Sets a new PIN and clears the lockout. */
export async function resetPinAfterDeviceAuth(ctx: Ctx, newPin: string): Promise<void> {
  await setPin(ctx, newPin);
}

export const setSetupComplete = (ctx: Ctx, v: boolean) => ctx.db.exec(`UPDATE device_local SET setup_complete = ? WHERE id = 1`, [v]);
export const setAppLock = (ctx: Ctx, v: boolean) => ctx.db.exec(`UPDATE device_local SET app_lock_enabled = ? WHERE id = 1`, [v]);
export const setPrinterId = (ctx: Ctx, id: string | null) => ctx.db.exec(`UPDATE device_local SET printer_id = ? WHERE id = 1`, [id]);
export const setRestorePending = (ctx: Ctx, v: boolean) => ctx.db.exec(`UPDATE device_local SET restore_pending = ? WHERE id = 1`, [v]);

/** ADR-004 start-up routing. */
export async function startupRoute(ctx: Ctx): Promise<"setup" | "setup_pin" | "finish_restore" | "home"> {
  const d = await getDeviceLocal(ctx);
  if (d.setupComplete) return "home";
  if (d.restorePending) return "finish_restore";
  const hasData = ((await one<{ n: number }>(ctx.db, `SELECT (SELECT COUNT(*) FROM product) + (SELECT COUNT(*) FROM orders) + (SELECT COUNT(*) FROM customer) AS n`))?.n ?? 0) > 0;
  return hasData ? "setup_pin" : "setup";
}
