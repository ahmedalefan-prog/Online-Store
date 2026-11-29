---
name: ota-rollback
description: Rollback-safe over-the-air firmware updates for ESP32 — tested device code (manifest check, HTTPS download, SHA-256 verify, health gate, automatic rollback), the release manifest format, the Supabase releases table, and the release procedure. Use for any OTA work on firmware, backend or protocol, and when reviewing update safety.
---

# OTA with automatic rollback

A device that bricks on a bad update can only be rescued with a cable. This skill exists so that never happens. **Copy the templates; do not rewrite OTA from scratch.**

```
cp -r .claude/skills/ota-rollback/templates/lib/. firmware/lib/
```
- `lib/core_ota_logic/semver.h` — version compare (pure, unit-tested)
- `lib/core_ota_logic/health_gate.h` — confirm/rollback decision (pure, unit-tested)
- `lib/hw_ota/ota.{h,cpp}` — boot check, mark valid/invalid, download + verify

## How the safety works

1. `partitions.csv` has two app slots (`ota_0`, `ota_1`). The update is written to the slot that is **not** running.
2. Every byte is hashed while it is written; the image is accepted only if the SHA-256 matches the manifest. Otherwise `Update.abort()` and the running firmware continues untouched.
3. After reboot the new image is `PENDING_VERIFY`. `verifyRollbackLater()` stops the Arduino core from auto-confirming it.
4. `HealthGate` gives the image `OTA_HEALTH_DEADLINE_MS` to become healthy (Wi-Fi connected **and** a heartbeat acknowledged by the backend). Healthy → `markValid()`. Deadline missed → `markInvalidAndReboot()` → bootloader returns to the previous slot.
5. If the new image crashes or hangs, the watchdog resets it before confirmation; the bootloader then rolls back automatically.
6. `semver::isNewer` blocks downgrades and refuses unparseable versions.

## Framework requirement

`ota.cpp` fails to compile with an `#error` if the framework build has no bootloader rollback support. That is intentional.

Verified in CI (2026-11-29): with `platform = espressif32 @ 6.9.0`, `framework = arduino`, the guard passes — rollback is enabled and no extra setup is needed. Re-verify whenever the platform version changes. If the guard triggers:
1. In `platformio.ini` use `framework = arduino, espidf`.
2. Add `sdkconfig.defaults` in `firmware/`:
   ```
   CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE=y
   CONFIG_FREERTOS_HZ=1000
   CONFIG_AUTOSTART_ARDUINO=y
   ```
3. Add the ESP-IDF CMake files PlatformIO requires (`CMakeLists.txt` at `firmware/` and `src/CMakeLists.txt`), following PlatformIO's "espidf-arduino" example for the pinned platform version.
4. Record the change in an ADR. Never remove the `#error` to make the build pass.

## Manifest (served by the backend)

```json
{ "version": "1.4.0", "url": "https://<project>.supabase.co/storage/v1/object/public/firmware/1.4.0/firmware.bin",
  "size": 912384, "sha256": "<64 lowercase hex chars>" }
```
`size` and `sha256` come from the CI build artifact, never typed by hand:
`sha256sum firmware.bin | cut -d' ' -f1` and `stat -c%s firmware.bin`.

## Backend table (Supabase)

```sql
create table public.firmware_releases (
  id          bigint generated always as identity primary key,
  hw_model    text        not null,              -- e.g. 'farm-node-c3'
  channel     text        not null default 'stable' check (channel in ('stable','beta')),
  version     text        not null,
  url         text        not null,
  size_bytes  integer     not null check (size_bytes > 0),
  sha256      text        not null check (sha256 ~ '^[0-9a-f]{64}$'),
  rollout_pct smallint    not null default 100 check (rollout_pct between 0 and 100),
  created_at  timestamptz not null default now(),
  unique (hw_model, channel, version)
);
alter table public.firmware_releases enable row level security;
-- Only the service role (edge functions, CI) writes. Devices read through the ota-manifest edge function.
```
The `ota-manifest` edge function authenticates the device, picks the latest release for its `hw_model` + `channel`, applies `rollout_pct` deterministically (hash of device id), and returns the manifest JSON.

## Release procedure (CI does it, the user only approves)

1. Merge to `main` with all gates green.
2. Tag `vX.Y.Z`; CI builds with `-DFW_VERSION=\"X.Y.Z\"`.
3. CI uploads `firmware.bin` to the storage bucket and inserts the release row with size and SHA-256 — `beta` channel first.
4. Watch heartbeats: devices report the new version and `ota_confirmed`. Any `ota_rollback` event stops the rollout.
5. Promote to `stable` by inserting the same release with `channel = 'stable'`, raising `rollout_pct` in steps (10 → 50 → 100).

## Device-side rules

- Check for updates on a schedule (e.g. every 6 h with jitter) and on an explicit command — never on every boot loop.
- Do not update while an actuator is in an unsafe state; finish or reach the fail-safe state first.
- Report `EVENT ota_start`, `ota_result <result>`, `ota_confirmed`, `ota_rollback` to remote logs.
- Root CA for the backend is compiled in (`rootCaPem`); plan for CA rotation before it expires.

## Production hardening (decide in an ADR before shipping to customers)

- **Signed images:** ESP32 Secure Boot v2 / signed app verification, so a compromised server cannot push arbitrary firmware.
- **Flash encryption** if the device holds credentials worth protecting.
- **Anti-rollback (eFuse security version)** if old versions have known vulnerabilities.

## Review checklist

- [ ] Partition table has two OTA slots and both fit the largest expected image with ≥ 20 % margin
- [ ] `verifyRollbackLater()` present; `#error` guard not removed
- [ ] Health definition includes a backend round-trip, not just Wi-Fi
- [ ] TLS with CA validation; no `setInsecure()`
- [ ] SHA-256 compared before `Update.end(true)`
- [ ] Downgrade blocked
- [ ] Rollback events reach the backend
