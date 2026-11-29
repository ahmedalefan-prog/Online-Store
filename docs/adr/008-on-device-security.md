# ADR-008 — On-device security: app lock, privacy PIN, screenshots, data at rest

Status: Accepted (architecture gate 2026-11-29, PR #2) · Amended 2026-11-29 (owner's decisions: PIN exactly 4 digits; app-open lock uses the phone's biometrics/screen lock and is a Settings option; auto-lock range; screenshot/recents protection)

## Context
Settled (`PROJECT_STATE.md`, 2026-11-29): app-open lock **yes**, using the phone's own biometrics / screen lock, switchable in Settings (on/off); privacy PIN **exactly 4 digits**; forgotten PIN reset via the phone's screen lock; backups **not encrypted**; privacy auto-lock time freely configurable. Requirements: SEC-01 (PIN, salted slow hash, never in backups in any form), SEC-02 (back-off survives restart), SEC-03 (hidden values not rendered, not in exports or the app-switcher thumbnail), SEC-04, SEC-07 (no data leaves the phone), SEC-08 (app-private storage), SEC-10 (app-open lock, default on, switchable in S31), FR-62–FR-64 (privacy mode, auto-lock 1–1,440 min or "only on app restart"), FR-71 (PIN and app-lock set after a first-run restore).

## Options considered

**App-open lock plugin**
| Option | Device credential fallback on Android | Capacitor 8 | Notes |
|---|---|---|---|
| **`@aparajita/capacitor-biometric-auth` 10.0.0** | Yes: `allowDeviceCredential` lets the user use PIN/pattern/password from the prompt; immediate credential prompt when no biometry is enrolled but the device is secure ([README](https://cdn.jsdelivr.net/npm/@aparajita/capacitor-biometric-auth@10.0.0/README.md)) | v9+ requires Capacitor 8 ([README](https://cdn.jsdelivr.net/npm/@aparajita/capacitor-biometric-auth@10.0.0/README.md)); 10.0.0 depends on `@capacitor/core ^8` ([package.json](https://cdn.jsdelivr.net/npm/@aparajita/capacitor-biometric-auth@10.0.0/package.json)) | MIT. Wraps Android `BiometricPrompt`. On Android 9–10 `strong` behaves as `weak` with device credential (documented limitation) |
| `@capgo/capacitor-native-biometric` 8.6.x | Only via `allowedBiometryTypes: DEVICE_CREDENTIAL`, which removes the cancel button; `useFallback` is iOS-only ([definitions](https://app.unpkg.com/@capgo/capacitor-native-biometric@8.6.2/files/dist/esm/definitions.d.ts)) | Yes | Adds Keystore credential storage we do not need |
| Own PIN screen only | No plugin | — | Duplicates the phone lock; owner asked for the phone's fingerprint/pattern |

**PIN storage**
| Option | For | Against |
|---|---|---|
| **PBKDF2-SHA-256 via WebCrypto, random 16-byte salt, stored in `device_local` (not in backups)** | Standard, no plugin; meets SEC-01; backups cannot leak it | A 4-digit PIN has only 10,000 values: whoever can read the hash finds the PIN in seconds whatever the iteration count. The hash stops casual reading only; the real protection is that the hash never leaves app-private storage plus the attempt limit |
| HMAC with a non-exportable Android Keystore key | Offline guessing impossible without the phone | Needs native code; small gain because the hash never leaves the phone anyway |

**Recents thumbnail and screenshots (SEC-03)**
| Option | Recents (Overview) thumbnail | Owner's own screenshots / screen recording | Against |
|---|---|---|---|
| A. `FLAG_SECURE` always | Blank on every Android version | **Always blocked** (also screen recording and casting) | The owner works from the phone and shares screenshots (an order or product to a customer, a bug to the team); blocking them always is a daily cost for a small gain |
| B. `FLAG_SECURE` only while privacy mode is off (original proposal) | Blank while cost/profit are visible; shows the last screen otherwise | Blocked only while privacy is off | Overview still shows customer names and debts while privacy is on, even when the app-open lock is on |
| **C. Android 13+: `setRecentsScreenshotEnabled(false)` always; Android 10–12: option B** | Never shows app content on Android 13+; on 10–12 blank while privacy is off | **Always allowed on Android 13+**; on 10–12 blocked only while privacy is off | Two code paths; on Android 10–12 Overview can show non-cost screens |
| D. Nothing | Last screen, including cost/profit | Always allowed | Fails SEC-03 |

`Activity.setRecentsScreenshotEnabled(false)` was added in API level 33 and tells the system never to take a screenshot of the activity for the recents screen; unlike `FLAG_SECURE` it affects only the Overview snapshot, and the user can still capture the screen ([API reference](https://learn.microsoft.com/dotnet/api/android.app.activity.setrecentsscreenshotenabled); [XDA, Android 13](https://www.xda-developers.com/android-13-developers-disable-app-previews/)).

## Decision

### App-open lock (SEC-10)
- `@aparajita/capacitor-biometric-auth` 10.x, `authenticate({ allowDeviceCredential: true })` with biometry strength **weak**, so fingerprint, face unlock (where the phone offers it) and the phone's PIN/pattern/password all open the app. This is Android's `BiometricPrompt`: the app never sees or stores any biometric data.
- **Any biometric enrolled on this phone opens the app.** Android does not tell the app which finger or face matched, so every fingerprint (or face) registered in the phone's settings — including a family member's or an employee's — unlocks it, as does anyone who knows the phone's screen-lock PIN/pattern. The privacy PIN still hides cost and profit from them. This sentence goes into `docs/ux.md` and the S31 help text.
- **Setting** `DEVICE_LOCAL.app_lock_enabled` (**not** `SETTINGS`): on by default, switch in S31; turning it **off** requires a successful prompt first. Decided device-local because it depends on this phone's enrolled credentials and a backup file must not switch the lock off on another phone; so it is not in backups and is asked again after a first-run restore (ADR-004, FR-71; matches the analyst's assumption A24).
- **When asked**: at cold start, and on return from the background when the time away ≥ the privacy auto-lock time. With "only on app restart" it is asked at cold start only. Time away is computed from timestamps on `pause`/`resume` (no background timer).
- **Lock cover**: on `pause` with the lock on, the app replaces the content with a neutral lock cover (logo only) before the next resume, so no data is rendered under the system prompt; cancelling the prompt leaves the cover with a **Unlock** button, never data (SEC-10 acceptance).
- **Phone without a screen lock** (`deviceIsSecure = false`): `BiometricPrompt` cannot be used; the app-open lock falls back to the privacy PIN and S31 shows a one-line warning that the phone itself is unlocked.
- **Lock off**: cold start opens Home directly with privacy mode on (FR-62).

### Privacy PIN (SEC-01, SEC-02, SEC-04)
- **Exactly 4 digits.** Input accepts Persian, Arabic-Indic or Latin digits and normalises them (FR-59); anything other than 4 digits is rejected. Set in S01 (also after a first-run restore) with entry + confirmation.
- PBKDF2-SHA-256, 16-byte random salt, iterations tuned so one verification takes ≈ 300 ms on the reference phone (start at 310,000, an OWASP-style figure, UNVERIFIED in this session). Hash, salt and lockout state live in `device_local`, **excluded from backups** (ADR-004).
- **Attempt limit / lockout**: 5 wrong PINs → wait 30 s; each further failure doubles the wait (60 s, 2 min, 4 min, 8 min) up to a **15-minute cap**. `failures` and `locked_until` are stored before the result is shown, so killing the app does not reset them (SEC-02). A correct PIN resets the counter. At the cap, at most 96 guesses per day are possible → trying all 10,000 PINs takes ≈ 104 days (≈ 52 on average).
- **Forgotten PIN** (SEC-04): "forgot PIN" → `BiometricPrompt` with device credential → new 4-digit PIN; failures and lockout reset. Impossible when the phone has no screen lock; then the only path is reinstall + restore (stated in `docs/ux.md`).

### Privacy mode and auto-lock (FR-62–FR-64, SEC-03)
- Values are never rendered while privacy is on (prototype rule kept). Exports, PDFs and Excel take a `privacy` flag and omit the columns at query level.
- **Auto-lock setting** `settings.privacy_rehide_minutes`: an integer number of minutes **1–1,440** (presets 1, 5, 15, 30, 60; default 5) or `"restart"` ("only on app restart"). **There is no 0**: 0 and values > 1,440 are rejected with the allowed range (FR-63). Privacy turns on after time away ≥ the setting, and when the phone locks, except with `"restart"`, where only a cold start turns it on. Phone-lock detection: a native check in `MainActivity` on `pause` (screen not interactive / keyguard locked); exact API behaviour UNVERIFIED — device test.

### Recents thumbnail and screenshots — option C
- **Android 13+ (API 33+)**: `setRecentsScreenshotEnabled(false)` in `MainActivity.onCreate`, always. Overview shows the theme background instead of app content in every state (also hides customer data while the app-open lock is on). **The owner's screenshots and screen recordings are always allowed.**
- **Android 10–12 (API 29–32)**: no equivalent API, so `FLAG_SECURE` is set on the activity **while privacy mode is off** and cleared when it turns on (one native call from `lock.ts`). The owner's screenshots work whenever privacy is on, which is the default state at every start.
- **Default and trade-off**: screenshots are allowed by default because the owner uses them to share orders, products and problem reports from the phone, and a screenshot is something he takes on purpose; the Overview thumbnail is the leak he does not control, so that is what is blocked. Residual exposure: on Android 10–12 Overview may show non-cost screens (customer names, debts) after leaving the app with privacy on; a person who can open Overview already has the phone unlocked.
- **No "block all screenshots" switch in v1**: S31 is frozen; adding one is a `/change` (open point for the owner). Exact `FLAG_SECURE` and Overview behaviour per Android version and vendor launcher: device test on Android 10 and the newest Android.

### Data at rest
SQLite and photos are **not encrypted by the app** (`androidIsEncryption: false`). They are in app-private storage (SEC-08), protected at rest by Android's file-based encryption while the phone is off/locked (Android 10+ devices, UNVERIFIED as a universal guarantee across vendors). Encrypting the DB would protect only against an attacker who already bypassed the phone lock, while the owner has chosen unencrypted backups — so app-level encryption adds key-management risk (lost key = lost data) for little gain.

### No network
No `fetch` to any host in app code (CI grep), no analytics/crash SDKs, `allowBackup=false` + data extraction rules exclude Google cloud backup (ADR-002). `INTERNET` stays only because Capacitor requires it (UNVERIFIED whether it can be removed; a later hardening step).

## What is protected if the phone is lost
| Phone state | Exposure |
|---|---|
| Phone locked with PIN/pattern/fingerprint, not rooted | Data unreadable without the phone credential; app lock adds a second prompt |
| Phone unlocked in someone else's hands, app lock on | App lock (phone's biometrics/credential) blocks the app; Overview shows no content on Android 13+. Anyone whose fingerprint/face is enrolled on the phone, or who knows the phone's screen lock, gets in; the privacy PIN additionally hides cost/profit |
| App lock switched off | Anyone holding the unlocked phone sees customers, orders and debts; cost/profit stay behind the privacy PIN |
| Phone without a screen lock | App lock falls back to the privacy PIN; data files readable only with root or a forensic tool |
| Any backup file shared to a chat/drive | **Fully readable** by anyone with access to that chat/drive (owner's decision, ADR-004) |
| Data since the last backup | Lost with the phone (quick backups shorten the gap) |

## Consequences
- + Uses the phone's own lock, as the owner asked; one maintained plugin; nothing biometric is stored by the app.
- + PIN never in backups; a restored phone always gets a fresh PIN.
- + Owner keeps screenshots on Android 13+ in every state and on 10–12 whenever privacy is on.
- − A 4-digit PIN is weak against anyone who can read app-private storage (root/forensics); acceptable because it only hides cost/profit from people looking at the screen, and the attempt limit covers that case.
- − Any enrolled biometric opens the app; the owner must know who is enrolled on his phone.
- − On Android 10–12 screenshots are blocked while privacy is off, and Overview can show non-cost screens.
- − Unencrypted backups remain the largest privacy exposure; repeated in the backup UI text.
