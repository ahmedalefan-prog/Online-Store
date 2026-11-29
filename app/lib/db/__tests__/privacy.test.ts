import { describe, expect, it } from "vitest";
import { createRepo } from "../repositories";
import { DEFAULT_PIN_ITERATIONS } from "../repositories/deviceLocal";
import { makeEnv } from "./helpers";

describe("privacy PIN (ADR-008, SEC-01, SEC-02, SEC-04)", () => {
  it("only exactly 4 digits (Persian/Arabic/Latin) can be set", async () => {
    const env = await makeEnv();
    const d = env.repo.deviceLocal;
    for (const bad of ["123", "12345", "abcd", "", "12 4"]) await expect(d.setPin(bad)).rejects.toMatchObject({ code: "bad_pin" });
    expect((await d.getDeviceLocal()).hasPin).toBe(false);
    await d.setPin("۱۲۳۴");
    expect((await d.verifyPin("1234")).ok).toBe(true);
    expect((await d.verifyPin("١٢٣٤")).ok).toBe(true);
    expect((await d.verifyPin("1235")).ok).toBe(false);
  });

  it("stored as salted PBKDF2 hash: never the PIN, salt differs per set, hash never exposed by the API", async () => {
    const env = await makeEnv();
    const d = env.repo.deviceLocal;
    await d.setPin("4321");
    const a = (await env.db.query<{ privacy_pin_hash: string; privacy_pin_salt: string; pin_iterations: number }>(`SELECT * FROM device_local`))[0];
    await d.setPin("4321");
    const b = (await env.db.query<{ privacy_pin_hash: string; privacy_pin_salt: string }>(`SELECT * FROM device_local`))[0];
    expect(a.privacy_pin_hash).not.toContain("4321");
    expect(atob(a.privacy_pin_salt).length).toBe(16);
    expect(a.privacy_pin_salt).not.toBe(b.privacy_pin_salt);
    expect(a.privacy_pin_hash).not.toBe(b.privacy_pin_hash);
    expect(atob(a.privacy_pin_hash).length).toBe(32);
    expect(JSON.stringify(await d.getDeviceLocal())).not.toContain(a.privacy_pin_hash);
    expect((await d.verifyPin("4321")).ok).toBe(true);
  });

  it("default work factor is 310,000 PBKDF2 iterations (ADR-008) and is stored with the hash", async () => {
    expect(DEFAULT_PIN_ITERATIONS).toBe(310_000);
    const env = await makeEnv();
    const repo = createRepo(env.db, { pinIterations: undefined, now: () => new Date(env.clock.t) });
    const t = Date.now();
    await repo.deviceLocal.setPin("1111");
    const ms = Date.now() - t;
    expect((await env.db.query<{ pin_iterations: number }>(`SELECT pin_iterations FROM device_local`))[0].pin_iterations).toBe(310_000);
    expect((await repo.deviceLocal.verifyPin("1111")).ok).toBe(true);
    console.log(`[pin] PBKDF2-SHA-256 x 310,000 on this machine: ${ms} ms per hash`);
  });

  it("SEC-02: 5 wrong -> 30 s lock, doubling to the 15 min cap; locked attempts are not counted; survives a restart", async () => {
    const env = await makeEnv();
    const { clock } = env;
    let d = env.repo.deviceLocal;
    await d.setPin("1234");
    for (let i = 1; i <= 4; i++) expect(await d.verifyPin("0000")).toMatchObject({ ok: false, locked: false, failures: i });
    expect(await d.verifyPin("0000")).toMatchObject({ ok: false, locked: true, retryAfterSeconds: 30, failures: 5 });
    // "restart": a brand new repo on the same database still knows the lock
    d = createRepo(env.db, { now: () => new Date(clock.t), pinIterations: 1000 }).deviceLocal;
    expect(await d.verifyPin("1234")).toMatchObject({ ok: false, locked: true }); // correct PIN is refused while locked
    clock.advance(10_000);
    expect(await d.verifyPin("1234")).toMatchObject({ locked: true, retryAfterSeconds: 20 });
    expect((await d.getDeviceLocal()).pinFailures).toBe(5); // not counted while locked
    const waits = [60, 120, 240, 480, 900, 900];
    clock.advance(31_000);
    for (const w of waits) {
      expect(await d.verifyPin("0000")).toMatchObject({ ok: false, locked: true, retryAfterSeconds: w });
      clock.advance(w * 1000 + 1);
    }
    clock.advance(1000);
    expect(await d.verifyPin("1234")).toMatchObject({ ok: true });
    expect(await d.getDeviceLocal()).toMatchObject({ pinFailures: 0, pinLockedUntil: null });
  });

  it("the failure is persisted before the answer (a kill cannot reset the counter)", async () => {
    const env = await makeEnv();
    await env.repo.deviceLocal.setPin("1234");
    await env.repo.deviceLocal.verifyPin("9999");
    expect((await env.db.query<{ pin_failures: number }>(`SELECT pin_failures FROM device_local`))[0].pin_failures).toBe(1);
  });

  it("SEC-04: reset after the phone's own authentication sets a new PIN and clears the lock", async () => {
    const env = await makeEnv();
    const d = env.repo.deviceLocal;
    await d.setPin("1234");
    for (let i = 0; i < 5; i++) await d.verifyPin("0000");
    expect((await d.getDeviceLocal()).pinLockedUntil).not.toBeNull();
    await d.resetPinAfterDeviceAuth("5678");
    expect((await d.getDeviceLocal())).toMatchObject({ pinFailures: 0, pinLockedUntil: null });
    expect((await d.verifyPin("5678")).ok).toBe(true);
    expect((await d.verifyPin("1234")).ok).toBe(false);
  });

  it("no PIN yet -> verify throws; start-up routing follows ADR-004", async () => {
    const env = await makeEnv();
    const { repo } = env;
    await expect(repo.deviceLocal.verifyPin("1234")).rejects.toMatchObject({ code: "no_pin" });
    expect(await repo.deviceLocal.startupRoute()).toBe("setup");
    await repo.catalog.saveCategory({ name: "c", system: "free", sizes: ["f"] });
    await repo.parties.addCustomer("x");
    expect(await repo.deviceLocal.startupRoute()).toBe("setup_pin");
    await repo.deviceLocal.setRestorePending(true);
    expect(await repo.deviceLocal.startupRoute()).toBe("finish_restore");
    await repo.deviceLocal.setRestorePending(false);
    await repo.deviceLocal.setSetupComplete(true);
    expect(await repo.deviceLocal.startupRoute()).toBe("home");
    await repo.deviceLocal.setAppLock(false);
    await repo.deviceLocal.setPrinterId("AA:BB");
    expect(await repo.deviceLocal.getDeviceLocal()).toMatchObject({ appLockEnabled: false, printerId: "AA:BB", setupComplete: true });
  });
});
