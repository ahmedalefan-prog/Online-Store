# ADR-008 — On-device security: app lock, privacy PIN, data at rest

Status: Proposed · Date: 2026-11-29

## Context
Settled: app-open lock **yes** (in addition to the privacy PIN); forgotten PIN reset via the phone's screen lock; backups **not encrypted**; privacy auto-lock time configurable. Requirements: SEC-01 (PIN 4–6 digits, salted slow hash, never readable in backups), SEC-02 (back-off survives restart), SEC-03 (hidden values not rendered, not in exports or the app-switcher thumbnail), SEC-04, SEC-07 (no data leaves the phone), SEC-08 (app-private storage).

## Options considered

**App-open lock plugin**
| Option | Device credential fallback on Android | Capacitor 8 | Notes |
|---|---|---|---|
| **`@aparajita/capacitor-biometric-auth` 10.0.0** | Yes: `allowDeviceCredential` lets the user use PIN/pattern/password from the prompt; immediate credential prompt when no biometry is enrolled but the device is secure ([README](https://cdn.jsdelivr.net/npm/@aparajita/capacitor-biometric-auth@10.0.0/README.md)) | v9+ requires Capacitor 8 ([README](https://cdn.jsdelivr.net/npm/@aparajita/capacitor-biometric-auth@10.0.0/README.md)); 10.0.0 depends on `@capacitor/core ^8` ([package.json](https://cdn.jsdelivr.net/npm/@aparajita/capacitor-biometric-auth@10.0.0/package.json)) | MIT. On Android 9–10 `strong` behaves as `weak` with device credential (documented limitation) |
| `@capgo/capacitor-native-biometric` 8.6.x | Only via `allowedBiometryTypes: DEVICE_CREDENTIAL`, which removes the cancel button; `useFallback` is iOS-only ([definitions](https://app.unpkg.com/@capgo/capacitor-native-biometric@8.6.2/files/dist/esm/definitions.d.ts)) | Yes | Adds Keystore credential storage we do not need |
| Own PIN screen only | No plugin | — | Duplicates the phone lock; owner asked for the phone's fingerprint/pattern |

**PIN storage**
| Option | For | Against |
|---|---|---|
| **PBKDF2-SHA-256 via WebCrypto, random 16-byte salt, stored in `device_local` (not in backups)** | Standard, no plugin; meets SEC-01; backups cannot leak it | A 4–6 digit PIN can be brute-forced offline from the hash whatever the iteration count (10^6 candidates); the hash only stops casual reading |
| HMAC with a non-exportable Android Keystore key | Offline brute force impossible without the phone | Needs native code; small gain because the hash never leaves the phone anyway |

## Decision
- **App-open lock**: `@aparajita/capacitor-biometric-auth` 10.x with `allowDeviceCredential: true`. Asked at cold start and when the app returns from background after the configured privacy time. If the phone has **no screen lock** (`deviceIsSecure = false`), the app lock falls back to the privacy PIN and Settings shows a one-line warning that the phone itself is unlocked.
- **Privacy PIN**: PBKDF2-SHA-256, 16-byte salt, 310,000 iterations (OWASP-style figure, UNVERIFIED in this session; tune so verification takes ≈ 300 ms on the reference phone). Stored with the lockout state (`failures`, `locked_until`) in `device_local`, which is **excluded from backups** (ADR-004). Back-off: 5 failures → 30 s, doubling to 15 min (SEC-02).
- **PIN reset** (SEC-04): "forgot PIN" → biometric prompt with device credential → set a new PIN. Impossible when the phone has no screen lock; then the only path is reinstall + restore (stated in `docs/ux.md`).
- **Privacy mode** (SEC-03): values are never rendered while on (prototype rule kept). Exports, PDFs and Excel take a `privacy` flag and omit the columns at query level. App-switcher thumbnail: on `appStateChange → inactive` the app turns privacy on if the configured time is 0, and sets `FLAG_SECURE` on the activity **while privacy is off** so the recents thumbnail and screenshots are blank in that state only (native one-liner in `MainActivity`; exact behaviour per Android version UNVERIFIED — device test).
- **Data at rest**: SQLite and photos are **not encrypted by the app** (`androidIsEncryption: false`). They are in app-private storage (SEC-08), protected at rest by Android's file-based encryption while the phone is off/locked (Android 10+ devices, UNVERIFIED as a universal guarantee across vendors). Encrypting the DB would protect only against an attacker who already bypassed the phone lock, while the owner has chosen unencrypted backups — so app-level encryption adds key-management risk (lost key = lost data) for little gain.
- **No network**: no `fetch` to any host in app code (CI grep), no analytics/crash SDKs, `allowBackup=false` + data extraction rules exclude Google cloud backup (ADR-002). `INTERNET` stays only because Capacitor requires it (UNVERIFIED whether it can be removed; a later hardening step).

## What is protected if the phone is lost
| Phone state | Exposure |
|---|---|
| Phone locked with PIN/pattern/fingerprint, not rooted | Data unreadable without the phone credential; app lock adds a second prompt |
| Phone unlocked in a thief's hands | App lock (phone credential) blocks the app; privacy PIN additionally hides cost/profit |
| Phone without a screen lock | App lock falls back to the privacy PIN; data files readable only with root or a forensic tool |
| Any backup file shared to a chat/drive | **Fully readable** by anyone with access to that chat/drive (owner's decision, ADR-004) |
| Data since the last backup | Lost with the phone |

## Consequences
- + Uses the phone's own lock, as the owner asked; one maintained plugin.
- + PIN never in backups.
- − Unencrypted backups are the largest privacy exposure; repeated in the backup UI text.
- − `FLAG_SECURE` while privacy is off also blocks the owner's own screenshots in that state.
