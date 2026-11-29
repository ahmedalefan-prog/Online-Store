# Security report — Online Store (local-first Android app)

Auditor: security-auditor · Date: 2026-11-29 · Branch: `phase5/build` (HEAD 340e32a) · Scope: `app/` (lib, components, app routes, Android native layer), `.github/workflows/ci.yml`, git history.
Method: manual source review (read-only), `npm audit`, regex scan of the working tree and full `git log -p`. No code was changed.

## Summary

| Severity | Count |
|---|---|
| BLOCKER | 2 |
| MAJOR | 5 |
| MINOR | 12 |

Threat model used (from ADR-008 and SEC-01…10): (1) a staff member or family member using the **unlocked** app in the shop must not see purchase prices or profit without the 4-digit privacy PIN; (2) someone holding the phone must not open the app without the phone's lock; (3) a backup file arriving from a chat is untrusted input; (4) nothing leaves the phone except files the owner shares.

---

## BLOCKER

### SEC-F01 — First-run setup can be re-run after setup: new privacy PIN without the old one
- **Severity:** BLOCKER
- **Location:** `app/app/more/page.tsx:55` (link `/setup`); `app/components/screens/SetupScreen.tsx:24-25, 69-79`; `app/components/Providers.tsx:59-63`
- **Description:** The More screen links to `/setup` in every build. `SetupScreen` never checks `device_local.setup_complete`: with route `home` it runs the full 5-step setup, and `finish()` calls `deviceLocal.setPin(pin.a)`, `setAppLock(appLock)` and overwrites the shop profile (name, phone, address, logo set to `null`, language, currency, interval). No current PIN, no phone credential is asked. `Startup` also exempts `/setup` from the app-lock redirect. Step 1 offers restore with `replacing={false}`, so a restore over live data shows no "data will be replaced" warning.
- **Exploit scenario:** A staff member with the app open taps More → "first run", enters a shop name, sets PIN `0000`, turns the app lock off, finishes. Then taps the privacy eye, enters `0000`: all cost, profit and purchase screens are visible, the owner's PIN no longer works, the shop profile on invoices is changed, and the app now opens without the phone lock. SEC-01, SEC-03, SEC-04 and SEC-10 all fall.
- **Recommended fix:** In `SetupScreen` (and in `Startup`), if `startupRoute()` returns `home`, redirect to `/` and render nothing. Only allow `/setup` when `setup_complete = 0`. Remove the More-screen link in native builds (keep it only for the web demo, gated on `!native`). Add a test that `/setup` with `setup_complete = 1` cannot call `setPin`.
- **Owner agent:** frontend-developer

### SEC-F02 — Demo panel ships in the Android build and turns privacy off without the PIN
- **Severity:** BLOCKER
- **Location:** `app/components/Shell.tsx:40` (`<Switch checked={!privacy} onChange={(v) => setPrivacy(!v)} …>`); `app/app/more/page.tsx:57` (button opening the panel, not gated on native)
- **Description:** The demo banner is hidden on native through CSS (`globals.css:143`), but the "demo" button on the More screen opens `DemoPanel` on the phone too. Its privacy switch calls `setPrivacy(false)` directly, skipping the PIN sheet.
- **Exploit scenario:** Anyone using the unlocked app: More → demo → switch "privacy" off → cost, profit and purchase screens visible. No PIN, no trace.
- **Recommended fix:** Do not render `DemoPanel` or its trigger when `isNative()`; better, exclude the demo code from the native bundle with a build-time flag (`NEXT_PUBLIC_DEMO=1` only for the Vercel preview). In the web demo, route the switch through `togglePrivacy()` so the demo matches the real behaviour.
- **Owner agent:** frontend-developer

---

## MAJOR

### SEC-F03 — Backups can be made and shared with privacy on: full cost/profit data leaves without the PIN
- **Severity:** MAJOR (needs an owner decision; the conflict with SEC-03 is not settled in ADR-004)
- **Location:** `app/app/settings/page.tsx:101-106`; `app/components/BackupSheets.tsx:31-62`; Home backup banner
- **Description:** "Full backup" and "Quick backup" are available while privacy is on. The file is unencrypted (settled decision) and contains every `variant.avg_cost`, `purchase`, `purchase_line.unit_cost`, `stock_movement.unit_cost`, `order_line.unit_cost` and `day_close` figures. SEC-03 says hidden values must not be present in exports; a backup is the most complete export there is.
- **Exploit scenario:** A staff member opens Settings → Quick backup → shares the zip to his own WhatsApp → opens `data/variant.0001.ndjson` on any phone and reads every purchase price.
- **Recommended fix:** While privacy is on, ask for the privacy PIN (the same `PinSheet`) before building a backup. This keeps backups unencrypted, as the owner decided, and still meets SEC-03. Record the decision in ADR-004/008.
- **Owner agent:** frontend-developer (decision: orchestrator → owner)

### SEC-F04 — Restore over existing data needs no PIN, and the safety snapshot cannot be recovered
- **Severity:** MAJOR
- **Location:** `app/app/settings/page.tsx:111`, `:193`; `app/components/BackupSheets.tsx:96-109`; `app/lib/native/snapshots.ts:11-19`
- **Description:** Anyone at the screen can replace all business data with any backup file. The pre-restore safety snapshot is written to `Data/snapshots/`, but there is no UI to restore it (ADR-004: "No UI in v1"), so the owner cannot undo.
- **Exploit scenario:** A staff member restores a month-old backup (or a crafted file) to erase recent sales, debts or cash differences. The owner cannot get the data back from the phone.
- **Recommended fix:** Require the privacy PIN (or the phone credential) before a restore over existing data. Add a minimal "restore the automatic copy from before the last restore" action, or at least document this in the restore warning. Log restores in `app_log` with the file's `created_at`.
- **Owner agent:** frontend-developer

### SEC-F05 — Restore and backup of untrusted or large files: no size limits, everything in WebView memory
- **Severity:** MAJOR
- **Location:** `app/lib/native/backup-files.ts:55-61` (whole file read as base64 over the bridge); `app/lib/db/backup.ts:149` (`unzipSync(bytes)` with no limits), `:185` (each NDJSON part decoded to a single string), `:127` (`zipSync` of the whole backup in memory); `app/lib/native/backup-files.ts:37` (base64 of the whole zip); `FilePickerPlugin.java:70-76` (copies any size into the cache)
- **Description:** A restore reads the whole picked file into JS, base64-decodes it, then inflates **every** entry at once. Nothing caps the compressed size, the uncompressed size per entry or in total, the entry count, the ratio, or the line length. ADR-004 specifies native streaming unzip with "big bytes never cross the bridge"; the implementation does not follow it (the NOTE in `backup-files.ts:18-19` acknowledges it for backup, not for restore).
- **Exploit scenario:** (a) A zip bomb (for example, 10 KB → several GB of NDJSON) sent as "backup.zip" over Telegram crashes the WebView every time it is picked. Data stays intact because validation happens before the transaction. (b) More important for the owner: a **legitimate** full backup of the expected volume (ADR-004: 310–610 MB) needs roughly 3–4× its size in JS heap (base64 string + bytes + inflated copies). On a mid-range phone, building it or restoring it is likely to fail, so the only protection against phone loss does not work.
- **Recommended fix:** Before `unzipSync`, enforce limits from the central directory: file ≤ 2 GB, entries ≤ 20,000, each NDJSON ≤ 64 MB uncompressed, total uncompressed ≤ 3 GB, ratio ≤ 100:1, reject entries whose declared size does not match. Use fflate's streaming `Unzip` per entry and parse NDJSON line by line. Then implement ADR-004's native `BackupArchivePlugin` (zip/unzip + sha256 in Java, photos never cross the bridge). Measure full-backup build and restore at the expected volume on the reference phone (NFR-10).
- **Owner agent:** mobile-developer (native archive), backend-developer (`lib/db/backup.ts` limits)

### SEC-F06 — Photo ids in a backup are not validated before commit; a bad file leaves a half-restored state and a false message
- **Severity:** MAJOR
- **Location:** `app/lib/db/backup.ts:203` (`/^photos\/(.+)\.jpg$/` accepts `/`, `..`, any characters), `:291` (photos written **after** the commit); `app/lib/native/photos.ts:27-30` (`assertId` throws at write time); `app/components/BackupSheets.tsx:107` ("restore failed; current data untouched")
- **Description:** Path traversal itself is blocked, because `assertId` rejects any id outside `[A-Za-z0-9_-]{1,64}`. But the check runs only when the files are written after the database transaction has committed. A file with an entry such as `photos/../x.jpg` (listed in the manifest with its sha256) passes `validateBackup`, replaces all data, then throws: `restore_pending` stays 1 and the UI tells the owner that nothing changed. Photo bytes are also not checked to be JPEG or capped at 300 KB (ADR-005). Thumbnails with no matching full photo are dropped silently (`photoStore.ts:31`).
- **Exploit scenario:** A crafted or corrupted backup is restored; the owner reads "data untouched" while the data has in fact been replaced, and may then restore again or keep working on the wrong data.
- **Recommended fix:** In `validateBackup`, require every `photos/` entry to match `^photos\/[A-Za-z0-9_-]{1,64}(_t)?\.jpg$`, to start with the JPEG magic `FF D8 FF` and to be ≤ 300 KB (thumbnail ≤ 64 KB). Require every main photo id to exist in `product_photo` rows of the file. Show "restored, finishing photos…" when an error happens after the commit, and never claim "untouched" after the commit point.
- **Owner agent:** backend-developer (`lib/db/backup.ts`), frontend-developer (message)

### SEC-F07 — Only a debuggable build exists; it is what the owner currently runs
- **Severity:** MAJOR (must be closed before the Phase 8 release)
- **Location:** `.github/workflows/ci.yml:117-124` (`assembleDebug` only); `app/android/app/build.gradle` (`release` has no `signingConfig`, `minifyEnabled false`); `PROJECT_STATE.md` ("debug APK sent to owner")
- **Description:** A debug APK is `debuggable=true`, and Capacitor enables WebView remote debugging in debug builds. Anyone with USB access to the unlocked phone can `adb shell run-as com.ahmedalefan.boutique` to copy `databases/boutiqueSQLite.db` (PIN hash, salt, all costs), or attach `chrome://inspect` to run JS and set privacy off. The 4-digit PBKDF2 hash falls in seconds offline (ADR-008 accepts this only because app-private storage is unreadable, which is not true for a debug build). A debug-signed APK also cannot be upgraded in place by the release-signed APK: the owner would have to uninstall, which deletes all data that is not in a backup.
- **Exploit scenario:** In the shop, someone connects the phone to a laptop for "charging" and copies the database in under a minute.
- **Recommended fix:** Add the release job (ADR-010): `assembleRelease` signed with the keystore from GitHub secrets, `debuggable false`, `webContentsDebuggingEnabled: false` stated explicitly in `capacitor.config.ts`, R8 on with Capacitor keep rules. Tell the owner to put no real data into the debug build, or to make a backup before switching to the release-signed APK.
- **Owner agent:** mobile-developer

---

## MINOR

### SEC-F08 — `?privacy=off` and `?lock=off` are honoured in every build
- **Location:** `app/lib/session.tsx:90`, `:94`
- **Description / scenario:** These are demo/screenshot switches that start the session with privacy off or the app lock passed. On native I found no way for an outside party to inject a URL (no VIEW intent filter, no deep links), so this is defense-in-depth. Any future in-app link or deep link that carries the query string would bypass both locks.
- **Fix:** Read these parameters only when `!isNative()` (or behind the demo build flag from SEC-F02).
- **Owner:** frontend-developer

### SEC-F09 — Lockout and auto-lock use the wall clock; failure counter is read-modify-write
- **Location:** `app/lib/db/repositories/deviceLocal.ts:52`, `:56-57`, `:64`; `app/components/Providers.tsx:88`, `:92`
- **Description / scenario:** Moving the phone's clock forward ends a PIN lockout at once. Moving it backward makes the time away look negative, so privacy and the app lock are not re-applied. `pin_failures` is read and then written as `N+1`, so two concurrent `verifyPin` calls count as one failure (today the UI's `busy` flag prevents this). With a 4-digit PIN, guessing still has to be done by hand, which keeps the impact low.
- **Fix:** Use `UPDATE device_local SET pin_failures = pin_failures + 1 … RETURNING pin_failures`. Store `pin_locked_at` too, and treat `now < pin_locked_at` (clock moved back) as still locked. For time away, use a monotonic native clock (`SystemClock.elapsedRealtime()` via the WindowSecurity plugin), or re-lock whenever `away < 0`.
- **Owner:** backend-developer, mobile-developer

### SEC-F10 — The app lock can be switched off with no credential when the plugin reports "no-device-lock"
- **Location:** `app/app/settings/page.tsx:75`; `app/lib/native/biometric.ts` (mapping of `biometryNotAvailable` / `biometryNotEnrolled` to `no-device-lock`)
- **Description / scenario:** On a phone with no screen lock (or when the plugin throws "not enrolled" on a secure phone), turning the app lock off needs nothing at all. In that case the lock screen falls back to the privacy PIN, so turning the lock off should require the same PIN.
- **Fix:** If `r === "no-device-lock"` on native, require the privacy PIN. Map `biometryNotEnrolled` to `no-device-lock` only when `deviceIsSecure` is false.
- **Owner:** frontend-developer

### SEC-F11 — Purchase screens stay unlocked after privacy turns back on; an Excel file with costs can be re-sent
- **Location:** `app/components/PrivacyGate.tsx:13-15`; `app/components/screens/ImportExportScreen.tsx:330-334` (`send`)
- **Description / scenario:** `PrivacyGate` keeps a local `unlocked` flag. If the auto-lock turns privacy back on while S23/S24 is open, the purchase prices stay on screen until the user navigates away. On the export screen, a file made with costs while privacy was off can be shared again with "Send" after privacy is back on.
- **Fix:** Reset `unlocked` whenever `privacy` changes from false to true. Clear `files`/`made` when privacy turns on.
- **Owner:** frontend-developer

### SEC-F12 — Privacy re-hide when the phone screen locks is not implemented
- **Location:** `app/android/app/src/main/java/com/ahmedalefan/boutique/MainActivity.java` (no keyguard/interactive check); ADR-008 "Phone-lock detection"; FR-63
- **Description / scenario:** With a long auto-lock (for example 60 min), the owner locks the phone; someone else unlocks it (a shared pattern or an enrolled fingerprint) within the hour and sees cost and profit.
- **Fix:** On `onPause`, check `KeyguardManager.isKeyguardLocked()` / `PowerManager.isInteractive()` and notify JS to set privacy on (and the app lock off-state) unless the setting is "restart".
- **Owner:** mobile-developer

### SEC-F13 — PDF WebView hardening (no XSS found)
- **Location:** `app/android/app/src/main/java/com/ahmedalefan/boutique/plugins/PdfPrinterPlugin.java:93-97`, `:141-152`; `app/components/screens/InvoiceScreen.tsx:17-23`
- **Description:** The invoice HTML is built from React-rendered `outerHTML`, so device and user strings (customer, product, colour, shop footer) are already entity-escaped, and I found no injection path. The offscreen WebView still runs with JavaScript on, `setAllowFileAccess(true)`, a `file:///android_asset/` base URL and a JS interface. If any raw string ever reaches this HTML, an `<iframe src="file:///data/data/…">` would print private files into a PDF the owner then shares.
- **Fix:** Explicitly call `setAllowFileAccessFromFileURLs(false)` and `setAllowUniversalAccessFromFileURLs(false)`. Add `shouldOverrideUrlLoading → true` and a CSP `<meta>` (`default-src 'none'; style-src 'unsafe-inline'; font-src file:; img-src data:; script-src 'unsafe-inline'`). Preferably use `WebViewAssetLoader` instead of file access. Add a unit test that a customer name `<img src=x onerror=…>` comes out escaped in `printHtml`.
- **Owner:** mobile-developer

### SEC-F14 — FileProvider exposes the whole cache directory; shared files are left in the cache
- **Location:** `app/android/app/src/main/res/xml/file_paths.xml:3` (`cache-path path="."`); `app/lib/native/share.ts:20-41`; `app/lib/native/pdf.ts:48-57`; `FilePickerPlugin.java:62` (`restore-staging/picked.bin` stays if JS dies before `clear()`)
- **Description:** Only URIs the app grants are reachable, so this is not exploitable today. The scope is still wider than needed: it includes the restore staging copy and the WebView cache. Excel exports (possibly with costs) and invoice PDFs are never deleted from `cache/share/`.
- **Fix:** Use `<cache-path name="share" path="share/"/>`. Delete shared Excel/PDF files on the next app start (older than 1 h). Clear `restore-staging` at start-up.
- **Owner:** mobile-developer

### SEC-F15 — The backup file is deleted right after the share sheet closes
- **Location:** `app/lib/native/backup-files.ts:43-46`
- **Description / scenario:** Some targets ("Save to Files", Drive) read the content URI after the chooser has returned. Deleting immediately can produce an empty or failed upload, while the app records the backup as done (FR-67), so the owner believes he has a backup he does not have.
- **Fix:** Keep the file and delete it at the next app start or after 10 minutes (FR-69 still met). Verify on the device with WhatsApp, Telegram, Drive and Files.
- **Owner:** mobile-developer (reliability; also for code-reviewer)

### SEC-F16 — CI workflow has no `permissions:` block; third-party actions pinned by tag
- **Location:** `.github/workflows/ci.yml:1-9` (no `permissions`), `:55` (`wokwi/wokwi-ci-action@v1`), `:134` (`gitleaks/gitleaks-action@v2`)
- **Description / scenario:** The `GITHUB_TOKEN` gets the repository default, which may be read/write on older repositories (I could not read the setting through the proxy). A compromised tag of a third-party action running on `push` to `main` could then push to the repository. There is no `pull_request_target`, which is good.
- **Fix:** Add `permissions: { contents: read }` at the top (plus `pull-requests: read` for the gitleaks job if the action needs it). Pin third-party actions to commit SHAs. When the release job arrives, scope the signing secrets to that job and a protected environment.
- **Owner:** orchestrator (ci.yml), mobile-developer for the release job

### SEC-F17 — `.gitignore` does not cover the release keystore
- **Location:** `app/.gitignore`, `app/android/.gitignore`
- **Description:** SEC-06 plans a keystore (`upload.jks`) and its passwords. Only `*.pem` and `.env*` are ignored.
- **Fix:** Add `*.jks`, `*.keystore`, `keystore.properties`, `google-services.json`.
- **Owner:** mobile-developer

### SEC-F18 — Excel import parser has no limits and can throw on malformed entities
- **Location:** `app/lib/excel.ts:9` (`String.fromCodePoint` throws `RangeError` for out-of-range `&#…;`), `:41` (`unzipSync` with no limits)
- **Description / scenario:** An `.xlsx` received from a supplier can crash the import (zip bomb) or throw an unhandled error. No data is changed.
- **Fix:** Use the same limits as SEC-F05. Guard `fromCodePoint` (code point ≤ 0x10FFFF, otherwise U+FFFD). Cap rows (for example 20,000) and columns.
- **Owner:** frontend-developer

### SEC-F19 — Minor platform notes
- **Location:** `app/android/variables.gradle:2` (`minSdkVersion = 24`); `app/android/app/src/main/res/xml/config.xml:3` (`<access origin="*"/>`)
- **Description:** ADR-008's data-at-rest argument relies on file-based encryption, which is guaranteed only on Android 10+, while the app installs on Android 7+. The Cordova `access origin="*"` is generated boilerplate; it is not used by Capacitor, but it contradicts NFR-18.
- **Fix:** Raise `minSdkVersion` to 29, or state the exposure for Android 7–9 in ADR-008. Remove the wildcard.
- **Owner:** mobile-developer / system-architect

---

## Checks that passed

- **PIN storage (SEC-01):** PBKDF2-SHA-256 through WebCrypto, 310,000 iterations stored per hash, a 16-byte random salt from `crypto.getRandomValues`, a constant-time compare (`deviceLocal.ts:17-22`), exactly 4 digits after normalising Persian and Arabic-Indic digits. `getDeviceLocal()` never returns the hash or salt. A lower `pinIterations` is used only in tests.
- **Lockout (SEC-02):** 5 free attempts, then 30 s doubling to a 15-minute cap. The failure is persisted **before** the comparison, attempts during a lockout are rejected without counting, and the state lives in `device_local`, so it survives a restart. Except for SEC-F09, no bypass through restart or restore.
- **Restore keeps device state:** `restoreBackup` drops every table except `device_local` (`backup.ts:260`), so the PIN, lockout, app lock, printer and `setup_complete` survive a restore. `startupRoute` can return `setup_pin` only while `setup_complete = 0`. I found no path from a restore to "setup complete" or to a reset of the PIN.
- **Backup contents (SEC-05):** `BACKUP_TABLES` excludes `device_local`, `draft` and `schema_version`. The printer MAC is in `device_local.printer_id`, so it is not exported. `app_log` holds only app messages.
- **SQL injection:** every value is bound. Dynamic SQL fragments are constants (tab filters, `INDEXED BY`, `WHERE` lists built from fixed strings). Settings keys are whitelisted (`settings.ts:46`). Restore table names come from a constant list, and column names are checked against `pragma_table_info` before the insert (`backup.ts:225-227`). Restored values are bound and pass the schema `CHECK` constraints. `LIKE` input does not escape `%`/`_`; that is a search-precision issue, not a security one.
- **Malformed NDJSON:** each line is parsed in a `try`. Non-object rows, unknown tables, unlisted files, sha256 mismatches, row-count mismatches, newer `format_version` / `schema_version`, foreign-key violations and stock mismatches are all refused **before the commit**.
- **Privacy rendering (SEC-03):** `Money`/`BigMoney sensitive` render `••••` (the value is not in the DOM). Order detail, order form margin, product cost, reports, close-day, supplier totals and stock history are gated. Purchase screens sit behind `PrivacyGate`. Search returns no prices. The Excel export drops `avgCost` and locks the purchases dataset while privacy is on. The invoice shows no cost or profit.
- **Excel export:** cells use `inlineStr`, so there is no formula injection.
- **Android manifest:** `allowBackup="false"`, `fullBackupContent="false"`, data extraction rules exclude every domain for cloud backup and device transfer (SEC-07). Only `MainActivity` is exported (launcher). The FileProvider has `exported="false"`. `allowMixedContent: false`. On API 33+, `setRecentsScreenshotEnabled(false)`; below 33, `FLAG_SECURE` is set while privacy is off (ADR-008 option C as decided).
- **Opening files from WhatsApp/Telegram:** there is **no** `VIEW`/`SEND` intent filter, so nothing is exposed. Restore uses the SAF picker only. If an "open with" entry is added later, it must go through the same validation and limits (SEC-F05, SEC-F06) and the PIN gate (SEC-F04).
- **App-open lock (SEC-10):** `BiometricPrompt`, weak class + device credential, as the owner accepted. A cancelled prompt never shows data. The cover is shown on pause.
- **npm audit:** `npm audit --omit=dev` → **0 vulnerabilities**. Full `npm audit` → 0.
- **Secrets (SEC-06):** a regex scan of the tree and of the full `git log -p --all` (20 commits) for keys, tokens, passwords, private keys, AWS/GitHub/OpenAI/JWT patterns and keystore/env/google-services filenames → **0 findings**. Only secret *names* in docs and CI (`WOKWI_CLI_TOKEN`, `GITHUB_TOKEN`, planned `ANDROID_KEYSTORE_*`). **gitleaks was not run locally**: the binary is not installed and downloading it was refused by the session's GitHub access. CI runs `gitleaks-action` with `fetch-depth: 0`.

## Not verified in this session

- The merged `AndroidManifest.xml` of the plugins (ML Kit, biometric, filesystem, share), because no Android build was present. Check for extra exported components after `assembleRelease` (`aapt dump xmltree` or `apkanalyzer manifest print`).
- The repository's default `GITHUB_TOKEN` permission (not readable through the proxy).
- On-device behaviour of `FLAG_SECURE`, the Recents thumbnail and the lock cover timing on Android 10–12.
