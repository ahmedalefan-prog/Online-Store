/** SEC-02: 5 wrong PINs -> 30 s, doubling per further failure, capped at 15 minutes. Returns the wait after the n-th consecutive failure. */
export const LOCKOUT_FREE_ATTEMPTS = 4;
export const LOCKOUT_CAP_SECONDS = 15 * 60;
export function lockoutSeconds(failures: number): number {
  if (failures <= LOCKOUT_FREE_ATTEMPTS) return 0;
  return Math.min(30 * 2 ** (failures - LOCKOUT_FREE_ATTEMPTS - 1), LOCKOUT_CAP_SECONDS);
}
/** SEC-01: exactly 4 digits, any of the three digit systems. Returns the Latin-digit PIN or null. */
export function normalisePin(input: string): string | null {
  const latin = input
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));
  return /^\d{4}$/.test(latin) ? latin : null;
}
