---
name: android-capacitor
description: Ship the Next.js app as a native Android app with Capacitor — static-export rules, project setup, native plugins (BLE provisioning, push and local notifications, background work), Android permissions, CI-built APKs, signing and Google Play release. Use for any Android/mobile app work, native features, or app store release.
---

# Android with Capacitor

One codebase: `app/` (Next.js) builds the web app **and** the Android app. Capacitor wraps the static build in a native shell and gives JavaScript access to native APIs.

Verified in CI (2026-11-29): Next.js 16.4 static export + Capacitor 8.6.3 (minSdk 24, target/compile SDK 36, Gradle 8.14.3) on JDK 21 / Node 22 builds a debug APK.

## 1. Rules for `app/` (frontend-developer and mobile-developer)

The Android app bundles static files; there is no Node server on the phone.
- `next.config.ts`: start from `templates/next.config.ts` — `output: "export"`, `images: { unoptimized: true }`, `trailingSlash: true`, **and the `turbopack.rules` entry for `@tailwindcss/turbopack`**. Next.js 16 + Tailwind v4 needs that loader; without it the build succeeds but ships an app with no styles (this happened on 2026-11-29: plain text on the real phone). Merge settings into the scaffolded file; never overwrite it blindly.
- `app/globals.css`: replace the scaffold's file with `templates/globals.css`. The scaffold puts `body { background … }` outside any layer and switches to dark colours by `prefers-color-scheme`; unlayered rules beat every Tailwind utility, so the app's own palette is ignored on phones in dark mode.
- After `npm run build`, the screenshot script's `styles-missing` check must pass (it counts loaded CSS rules).
- **Not allowed:** API routes (`app/api`), Server Actions, `cookies()`/`headers()`, middleware-based auth, ISR, dynamic routes without `generateStaticParams`. Server logic goes to Supabase (RLS + Edge Functions) — or, for **local-first apps with no backend**, to an on-device SQLite database (`@capacitor-community/sqlite`; sql.js for the web build and Node tests) behind a repository layer, with append-only migrations (ADR template in online-store ADR-002/003).
- Real records use query-parameter detail routes (`/orders/view/?n=…`), not `[id]` segments with pre-generated slots.
- Auth with the Supabase JS client in the browser (PKCE); session stored by the client.
- Dynamic data loads client-side (`"use client"` + Supabase/Realtime). Device detail pages use a query param (`/device/?id=…`) instead of dynamic segments.
- Safe areas: Android 15+ draws the app edge-to-edge, under the status bar. Use `viewport-fit: "cover"` in the Next.js `viewport` export, keep `SystemBars.insetsHandling: "css"` in `capacitor.config.ts` (injects `--safe-area-inset-*`, also on old WebViews), and use the `pt-safe` / `pb-safe` utilities from `templates/globals.css` on the top and bottom containers.
- Links between pages use `next/link`; no absolute URLs to the web domain inside the app.

## 2. Setup (once per project)

```
cd app
npm i @capacitor/core @capacitor/app
npm i -D @capacitor/cli @capacitor/android
cp ../.claude/skills/android-capacitor/templates/capacitor.config.ts .
cp ../.claude/skills/android-capacitor/templates/globals.css app/globals.css
# merge templates/next.config.ts into next.config.ts (keep the turbopack rule)
npm run build && npx cap add android && npx cap sync android
```
Commit the generated `app/android/` folder (it is source, not a build output). Its own `.gitignore` excludes build files.
Add `"android/**"` to the ignores in `app/eslint.config.mjs`: `cap sync` copies the built site into `android/.../assets/public`, and lint fails on it (found in online-store).

`appId` is permanent once published (reverse domain, lowercase, e.g. `com.<owner>.<product>`). Decide it in an ADR.

After any web build: `npm run build && npx cap sync android`. After adding a plugin: `npx cap sync android`.

## 3. Native features for device apps

| Need | Plugin | Notes |
|---|---|---|
| BLE: scan, connect, provision Wi-Fi into a new device | `@capacitor-community/bluetooth-le` | Provisioning protocol defined in `docs/protocol.md` (e.g. a GATT service with SSID/password characteristics, encrypted). For Espressif's standard provisioning, wrap Espressif's Android provisioning library in a small local plugin — record in an ADR |
| Alarms when the app is closed | `@capacitor/push-notifications` + Firebase Cloud Messaging | Backend sends via an Edge Function; high-priority channel for critical alarms |
| Reminders / local alerts | `@capacitor/local-notifications` | |
| Barcode / QR scanning with the camera | `@capacitor-mlkit/barcode-scanning` (Capawesome) | Use `startScan()` with the **bundled** ML Kit model (`com.google.mlkit:barcode-scanning`): works offline and without Google Play Services (important in Iran and on de-Googled phones). Avoid `scan()`, which needs the Play Services module. Listen to `barcodesScanned` (plural, `barcodes[]`; the README example says `barcodeScanned`). Camera renders behind the WebView: make the page background transparent while scanning. Permission rationale screen before the system prompt; handle "denied" with an open-settings action. Fixture barcodes must have valid EAN-13 check digits. (Verified 8.2.2 with Capacitor 8 on 2026-11-29.) |
| Share text / files (WhatsApp, Telegram…) | `@capacitor/share` + `@capacitor/filesystem` | Write the file to the cache directory, share its URI (FileProvider `cache-path`). Persian PDFs need a PDF engine with Arabic-script shaping; rendering the page to PNG (`html-to-image`) is a quick alternative |
| Network state (show offline banner) | `@capacitor/network` | |
| Key-value storage | `@capacitor/preferences` | Never store secrets in plain storage |
| Back button, app resume | `@capacitor/app` | Refresh data on resume |

Check each plugin's current major version matches Capacitor's major version before installing (`npm view <plugin> version`).

Detect native vs web in code: `Capacitor.isNativePlatform()`; every native feature must degrade gracefully on the web build.

## 4. Permissions (`android/app/src/main/AndroidManifest.xml`)

Request only what a requirement needs; explain each in `docs/ux.md` with the Arabic text shown before the system prompt.
- BLE on Android 12+: `BLUETOOTH_SCAN` (with `android:usesPermissionFlags="neverForLocation"` when not deriving location) and `BLUETOOTH_CONNECT`. Android 11 and lower: `ACCESS_FINE_LOCATION` (follow the plugin's README for the exact manifest block).
- Notifications on Android 13+: `POST_NOTIFICATIONS`, requested at a meaningful moment (after the user adds a device), not on first launch.
- `INTERNET` is already present.
- No background location, SMS, contacts or storage permissions unless a requirement explicitly demands it (Google Play reviews these strictly).

## 5. CI build and testing on the user's phone

The `android` job in `.github/workflows/ci.yml` runs when `app/capacitor.config.ts` exists: web build → `cap sync` → `./gradlew assembleDebug` → uploads artifact **`android-debug-apk`**.

User installs from the phone: GitHub → Actions → the run → Artifacts → `android-debug-apk` → unzip → open the `.apk` (allow "install unknown apps" for the browser/files app once). Debug builds are signed with a throwaway debug key: fine for testing, never for release.

Real-device test list (test-engineer writes results in `reports/test-report.md` from the user's feedback):
1. Install and launch, Arabic layout correct, no clipped text.
2. Offline banner when Wi-Fi is off.
3. BLE scan finds the device; provisioning completes; device comes online.
4. Push alarm arrives with the app closed and screen locked.
5. Back button and resume behave correctly.

## 5b. In-house native plugins and window security

- In-house plugins: register them in `MainActivity.onCreate` with `registerPlugin(X.class)` **before** `super.onCreate`. Java is fine (Capacitor's template has no Kotlin plugin; add it to gradle before writing Kotlin).
- `@capacitor-community/sqlite` appends `SQLite.db` to the database name (`boutique` → `boutiqueSQLite.db`).
- Disable Android cloud backup of app data: `allowBackup="false"`, `fullBackupContent="false"`, and `dataExtractionRules` excluding all domains.
- Native plugin code lives under `app/android/app/src/main/java/<appId path>/plugins/`; only the TypeScript wrapper goes in `app/lib/native/`.
- App-switcher thumbnail: Android 13+ `setRecentsScreenshotEnabled(false)` hides it without blocking the owner's screenshots; `FLAG_SECURE` blocks both — choose per project and record it.
- App-open lock: BiometricPrompt with device-credential fallback uses the phone's enrolled biometrics; any enrolled fingerprint opens the app — tell the owner.

## 6. Release signing and Google Play

- **Sideloaded release (no Play):** sign every APK with the same release key, kept in two safe places — a lost key means updates can't install over the app. Google's developer verification applies to sideloaded apps on certified devices (select countries from 2026-09-30, globally in 2027): register the developer before then.
- Use **Play App Signing**: Google keeps the app signing key; the project only holds an **upload key**, which Google support can reset if lost.
- Upload keystore generated once (`keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`), stored as GitHub secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Never commit it. The user keeps an offline backup.
- Release job (add when publishing): decode keystore → `./gradlew bundleRelease` with signing config read from environment → upload `.aab` artifact.
- `versionCode` increments every release (CI: from run number); `versionName` = firmware-independent app semver.
- Google Play: one-time developer fee; new **personal** accounts must run a closed test with at least 12 testers opted in for 14 continuous days before production. Plan this time into the first release, or use an organization account (needs a D-U-N-S number).
- Store listing: Arabic first; screenshots from the ui-reviewer captures; privacy policy URL required (data collected: account, device telemetry).

## 7. Review checklist

- [ ] `next build` with `output: "export"` succeeds; no API routes / Server Actions
- [ ] Built CSS contains the utilities (screenshot script: no `styles-missing`)
- [ ] Dark mode: either the app has dark tokens (System / Light / Dark setting, `color-scheme` set explicitly in both) or it pins `color-scheme: light` — never leave the WebView to auto-darken
- [ ] Header clear of the status bar on a real Android 15+ phone
- [ ] `npx cap sync android` run after the last web change
- [ ] Every native call guarded by `isNativePlatform()` with a web fallback
- [ ] Only required permissions; Arabic rationale shown before each system prompt
- [ ] Safe areas respected (status bar, gesture bar)
- [ ] APK artifact built in CI
- [ ] No keystore or Firebase service keys in the repo (`google-services.json` for client config is allowed only if the Firebase project restricts it; prefer injecting it in CI from a secret)
