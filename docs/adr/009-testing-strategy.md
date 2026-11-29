# ADR-009 — Testing strategy

Status: Proposed · Date: 2026-11-29

## Context
Quality gates (`CLAUDE.md`): built, tested, traced (every requirement → a test), reviewed. No firmware, so Wokwi does not apply. Most risk is in money and stock logic, migrations and backup/restore; native parts (Bluetooth, PDF, biometric, camera) can only be checked on a real phone. CI runs on GitHub Actions (Node 22, JDK 21 per the `android-capacitor` skill).

## Options considered
| Option | For | Against |
|---|---|---|
| A. Mostly e2e on an Android emulator in CI | Exercises native code | Slow, flaky, no Bluetooth printer, no camera; emulator in Actions is heavy |
| **B. Pyramid: pure domain + DB-layer tests in Node, Playwright on the web build, Chromium PDF check, real-device checklist** | Fast and deterministic where the risk is; same SQL on sql.js as on device | Native behaviour is verified manually per release |

## Decision
**B.**

| Layer | Tool | What | Requirements |
|---|---|---|---|
| Domain unit | Vitest (Node) | money parsing (3 digit systems), totals, discount proration, allocation, weighted average (FR-07 examples), extra-cost spread, close-day maths, Tehran date (incl. phone in Europe/Berlin), search normalisation | FR-07, 28, 29, 33, 37, 43–46, 58–60; NFR-13 |
| Property | Vitest + fast-check (version UNVERIFIED) | 10,000 random operations → stock caches = Σ movements; 10,000 random orders → integer totals equal a reference | NFR-12, NFR-13 |
| Repository / DB | Vitest + sql.js driver | each action's rows and invariants; rollback on injected error leaves DB unchanged; order numbers never reused; no-delete grep | FR-05, 11–15, 19, 21, 23–25, 35, 39, 41, 44; NFR-11 (logic part) |
| Migrations | Vitest | every migration from N−1 fixture data; `user_version`; refusal of newer DB | ADR-003 |
| Backup round trip | Vitest | export → zip (JS zip in tests; native zip on device) → import into empty DB → per-table checksums equal; corrupted sha → refused; newer `schema_version` → refused; older file → upgraded; kill simulation (throw before commit) → old data intact | FR-66, 68; SEC-09 |
| Render | Vitest | label bitmap size 320 × 240, 9,600 bytes, polarity constant; TSPL golden bytes; invoice view has no cost fields | FR-51–53, FR-49 |
| PDF golden | Playwright Chromium `page.pdf()` on the invoice HTML + text extraction (pdf.js, version UNVERIFIED) | Persian digits only, required fields present, no seeded cost/profit values, size ≤ 500 KB | FR-49, NFR-08, SEC-03 |
| E2E web | Playwright on `npm run build` output (sql.js seeded with fixtures) | flows F1–F7, F9; privacy scan of DOM and exports; i18n switch; airplane-mode irrelevant (no network calls — assert none) | FR-10–64, NFR-03, SEC-03, SEC-07 |
| UI | existing screenshot script + `ui-quality` checks | every screen/state, both languages, 360 and 412 widths | NFR-14, NFR-15 |
| Perf smoke (Node) | Vitest with the design-limit seed | query plans use indexes (`EXPLAIN QUERY PLAN`), no full scans in hot queries | NFR-05–07 (proxy only) |
| Build | CI | `npm run build`, `tsc --noEmit`, lint, `check:i18n`, `cap sync`, `./gradlew assembleDebug` (Kotlin compiles) | gate 1 |

`reports/traceability.md` maps each requirement to one of these tests or to a real-device item.

### Real-device test list (reference phone, Android 10 and newest stable; results in `reports/test-report.md`)
1. Install over the previous APK keeps data; first install → S01 → restore.
2. `PRAGMA journal_mode/synchronous`, `sqlite_version()` logged; kill the app 50× right after save → 50/50 present (NFR-11).
3. Cold start ≤ 3 s, transitions ≤ 500 ms, search ≤ 300 ms, 31-day report ≤ 2 s, close day ≤ 1 s on the design-limit seed (NFR-05–07, NFR-06).
4. Quick sale ≤ 15 s; order ≤ 60 s (NFR-01, NFR-02).
5. Scan 20 printed labels: p95 ≤ 1.5 s, ≥ 19 first try (NFR-04).
6. Printer bench test items (`hardware/label-printer.md` §3), 20 labels ≤ 60 s, power-cycle ×5 without re-pairing, switch off at #4 and resume (FR-52, HW-02, NFR-09).
7. Invoice PDF: opens in WhatsApp preview and a PDF reader, text selectable, Persian shaping correct, ≤ 3 s; fallback PNG when forced.
8. Backup of the full data set: time to build, size; share to WhatsApp, Telegram, Drive; restore on a second phone; kill during restore → old data intact.
9. App lock with fingerprint and with pattern; phone without screen lock → PIN fallback; PIN reset via phone credential; recents thumbnail while privacy off/on.
10. Camera permission denied → manual search; Bluetooth permission denied → rationale + settings.
11. Phone time zone Europe/Berlin → sales on the Tehran date.
12. Storage nearly full → clean error, nothing half-saved.

## Consequences
- + Money, stock and restore logic are tested deterministically on every PR.
- − Native plugins are covered by compilation + the manual list; each release needs one pass of items 1, 2, 6–9 on the owner's phone or the reference phone.
