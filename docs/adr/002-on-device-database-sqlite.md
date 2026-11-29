# ADR-002 — On-device database: SQLite via `@capacitor-community/sqlite`

Status: Proposed · Date: 2026-11-29

## Context
All data is on one Android phone (ADR-001). Requirements that pick the engine:
- **Durability**: no data loss on kill, restart or battery death (NFR-11); data must not be evicted.
- **Transactions**: a sale touches order, lines, movements, variant caches and payments at once (FR-05, NFR-12).
- **Speed at volume**: search ≤ 300 ms, 31-day report ≤ 2 s, close the day ≤ 1 s with 100,000 orders (NFR-05, NFR-07, A20).
- **Migrations** across app versions; **backup/restore** of everything (ADR-004).
- **Testability in CI**: unit tests must run in Node.
- Stack: Next.js 16 static export inside Capacitor 8.6 (prototype `app/package.json`).

## Options considered

| | A. **`@capacitor-community/sqlite`** | B. `@capawesome-team/capacitor-sqlite` | C. IndexedDB with Dexie in the WebView |
|---|---|---|---|
| Version / Capacitor 8 | 8.1.1 (6 Aug 2026), peer `@capacitor/core >=8.0.0` ([releases](https://github.com/capacitor-community/sqlite/releases), [package.json 8.1.0](https://cdn.jsdelivr.net/npm/@capacitor-community/sqlite@8.1.0/package.json)) | 0.5.x supports Capacitor 8 ([docs](https://capawesome.io/plugins/sqlite/)) | Dexie 4.4.x ([socket.dev](https://socket.dev/npm/package/dexie/overview/4.4.7)); no native part |
| Licence / cost | MIT | **Insiders only** (paid licence key) ([docs](https://capawesome.io/plugins/sqlite/)) | Apache-2.0 (UNVERIFIED, not fetched) |
| Maintenance | Maintained by Robin Genz (Capawesome) since 6.0; 33 open issues at fetch time ([releases](https://github.com/capacitor-community/sqlite/releases), [README](https://cdn.jsdelivr.net/npm/@capacitor-community/sqlite@8.1.0/README.md)) | Same maintainer, commercial | Active |
| Durability | Native SQLite file in app-private storage | Same | WebView storage; Capacitor docs: localStorage "must be considered transient", the OS "will reclaim local storage from Web Views if a device is running low on space"; on Android IndexedDB can be marked persisted ([Capacitor storage guide](https://capacitorjs.com/docs/guides/storage)) |
| Transactions | `beginTransaction/commitTransaction/rollbackTransaction` on all platforms ([README](https://cdn.jsdelivr.net/npm/@capacitor-community/sqlite@8.1.0/README.md)) | Yes, plus migrations in one transaction ([docs](https://capawesome.io/plugins/sqlite/)) | IDB transactions auto-commit when the code awaits anything non-IDB — fragile for multi-step domain logic |
| Aggregates for reports | SQL `SUM/GROUP BY` on indexes | Same | Must scan objects in JS; slow at 100,000 orders |
| Web build | `jeep-sqlite` (sql.js + IndexedDB) ([README](https://cdn.jsdelivr.net/npm/@capacitor-community/sqlite@8.1.0/README.md)) | SQLite WASM, OPFS needs COOP/COEP headers | Native to the browser |
| Node tests | Same SQL runs on sql.js or Node's SQLite | Same | `fake-indexeddb` (UNVERIFIED) |
| Size cost | Bundles SQLCipher on native "even for unencrypted databases" ([README](https://cdn.jsdelivr.net/npm/@capacitor-community/sqlite@8.1.0/README.md)) → larger APK | SQLCipher only if encryption | None |

Capacitor's own guide names SQLite as "the most widely supported option" for larger data ([Capacitor storage guide](https://capacitorjs.com/docs/guides/storage)).

## Decision
**A. SQLite through `@capacitor-community/sqlite` 8.1.x** on Android, behind a small `SqlDriver` interface (`app/lib/db/driver.ts`: `query`, `run`, `batch`, `transaction(fn)`).

- **Android driver**: `@capacitor-community/sqlite`, one connection, opened at start, never encrypted (`androidIsEncryption: false`; ADR-008 explains why).
- **Web and test driver**: `sql.js` (SQLite compiled to WASM) in memory, seeded with the prototype fixtures. Used by the Vercel preview, Playwright and Vitest. The same migrations and repository SQL run on both. (sql.js version and licence: UNVERIFIED in this session; check with `npm view sql.js version` before install.) Node's built-in `node:sqlite` is a fallback for tests: release candidate since v25.7.0, still experimental on Node 22 ([Node docs](https://nodejs.org/api/sqlite.html)).
- We do **not** use the plugin's `jeep-sqlite` web component, its `importFromJson/exportToJson`, or its upgrade-statement mechanism: our own migrations and backup format (ADR-003, ADR-004) work the same on every driver.
- Pragmas at open: `journal_mode=WAL`, `synchronous=FULL`, `foreign_keys=ON`. The plugin's own defaults are **UNVERIFIED**; the first device test logs `PRAGMA journal_mode`, `PRAGMA synchronous` and `select sqlite_version()`.
- SQL feature budget: until the SQLCipher-bundled SQLite version is confirmed on the device, avoid features newer than SQLite 3.35 (no `STRICT` tables, no `RETURNING` reliance) so sql.js and native agree.
- Android manifest per the plugin README: `android:allowBackup="false"`, `fullBackupContent="false"`, and `dataExtractionRules` excluding the databases from Google cloud backup/device transfer ([README](https://cdn.jsdelivr.net/npm/@capacitor-community/sqlite@8.1.0/README.md)). This also serves SEC-07.

Rejected B: same quality but a paid subscription for a single-owner app, with no feature we need beyond A. Rejected C: eviction risk on low storage and weak transaction semantics for money and stock.

## Consequences
- + Durable, transactional, indexed SQL; reports and Home are aggregate queries.
- + Same SQL tested in Node and in the browser.
- − Every query result crosses the Capacitor bridge as JSON: screens must page (50 rows) and aggregate in SQL, never load whole tables (ADR-003).
- − APK grows by the SQLCipher native libraries (size UNVERIFIED; measure in CI).
- − Two SQLite builds (SQLCipher on device, sql.js in tests) can differ in version; mitigated by the feature budget and the real-device test list (ADR-009).
- Plugin README examples target Capacitor 5 and list `minSdkVersion 23`, `compile/targetSdk 35`; our project uses minSdk 29 (NFR-17) and SDK 36 per the `android-capacitor` skill — compatible, verify at the first `cap sync`.
