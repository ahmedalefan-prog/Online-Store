# ADR-010 — Release and distribution: sideloaded, release-signed APK

Status: Proposed · Date: 2026-11-29

## Context
One owner, one Android phone, in Iran and abroad. The app holds all business data locally, so **an update must install over the old app** (same `appId`, same signing key) or the data is lost with the uninstall. The `android-capacitor` skill describes CI debug APKs and a Google Play release with Play App Signing and an upload key. Current `appId`: `com.ahmedalefan.boutique` (`app/capacitor.config.ts`) — permanent once a release is installed.

Facts:
- Google Play: new personal developer accounts must run a closed test with ≥ 12 testers for 14 days before production (`android-capacitor` skill §6). Iranian apps have been removed from Google Play under US sanctions in the past (reported by Arab News, "Major Iranian apps suspended from Google Play as US sanctions bite" — headline seen in search results, article not fetched; UNVERIFIED detail).
- Android developer verification: developers must verify identity and register apps for installation on certified devices; enforcement starts 30 Sep 2026 in Indonesia, Singapore and Thailand and **expands globally in 2027**. Exceptions: limited-distribution accounts (free, up to 20 devices, no government ID), an "advanced flow" for users installing unverified apps after a one-time setup, and ADB installs ([Google: Understanding Android developer verification](https://support.google.com/android-developer-console/answer/16561738?hl=en)). Whether a developer in a sanctioned country can register is not stated there.

## Options considered
| Option | For | Against |
|---|---|---|
| A. Google Play (Play App Signing, upload key) | Auto-updates, Play Protect trust; upload key resettable | 12-tester/14-day rule; sanctions exposure for an Iran-linked store app; Play access from Iran unreliable; store listing and privacy policy for a one-user app |
| B. Iranian store (Cafe Bazaar / Myket) | Reachable in Iran | Store account and review for a private app; not useful abroad; research not done (UNVERIFIED) |
| **C. Sideloaded APK signed with our own release key, built by CI and attached to a GitHub Release** | No store, no review, works everywhere; owner already installs CI APKs from GitHub on the phone | Manual updates; **we** hold the only key (loss = no more updates over the installed app); 2027 developer verification |
| D. Debug APKs forever | Zero setup | Debug key is throwaway and per machine/CI cache: an update signed differently will not install over → data loss risk |

## Decision
**C for v1.**
- **Release keystore** (RSA 2048, validity 10,000 days) generated once; stored as GitHub secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` (same names as the skill) **and** an offline copy the owner keeps (e.g. USB stick plus a second place). Never in the repo. Losing it means the next version cannot install over the current one; the recovery is backup → uninstall → install → restore.
- **CI release job** on tag `v*`: web build → `cap sync` → `./gradlew assembleRelease` with signing from env → `apksigner verify` → attach `online-store-<version>.apk` and its sha256 to the GitHub Release. `versionCode` = CI run number (monotonic); `versionName` = semver.
- **Gradle**: `minSdk 29` (Android 10, NFR-17; older versions untested), target/compile SDK 36 per the skill.
- **Install/update** documented in Arabic in `docs/first-install.md`: allow "install unknown apps" for the browser/Files once; download the APK from the Release; install over. The app runs pending migrations on first start (ADR-003).
- **No in-app update check in v1**: it would be the app's only network call (SEC-07 says none) and a private repo's release API needs a token we must not ship. A later `/change` can add an owner-initiated "check for updates" against a public `version.json`.
- **Developer verification (2027)**: before the global rollout, register the app under a limited-distribution account if available to the owner, otherwise use the advanced install flow; track this in `PROJECT_STATE.md` open questions.
- Debug APKs from PR builds stay for testing on a **second** phone or emulator; they must not be installed over the owner's release app (different signature; the install would fail anyway).

## Consequences
- + No store dependency; identical in Iran and abroad.
- + Updates preserve data because the signature never changes.
- − Key custody is critical; documented as risk #3.
- − Updates are manual; the owner must be told when a release is out.
- − Play Protect may warn on install of an unknown-developer APK; 2027 verification may add steps.
