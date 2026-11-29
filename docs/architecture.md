# Architecture — Online Store (store-management back office)

Status: **approved** at the Phase 3 gate (2026-11-29, PR #2). Amended 2026-11-29 for `/change` #1 (data-only quick backup), `/change` #2 (restore at first run, S01) and the owner's security decisions (4-digit PIN, switchable app-open lock, auto-lock range, screenshot/recents protection). Author: system-architect.
Inputs: `PROJECT_STATE.md` (settled decisions), `docs/product-brief.md`, `docs/requirements.md`, `docs/data-model.md`, `docs/user-flows.md`, `docs/screens.md`, `hardware/label-printer.md`, the approved prototype in `app/`.
Decisions: `docs/adr/001`–`010` (index at the end).

> **Not an electronics project.** There is no MCU, firmware, OTA, Wokwi or device↔cloud protocol. The template's "device" is the owner's Android phone; the only peripheral is the Bluetooth label printer. The cloud-first rules in `CLAUDE.md` are mapped to their phone-app equivalents in section 9.

---

## 1. Summary

| Concern | Decision | ADR |
|---|---|---|
| Where data lives | On the phone only. No server, no accounts, no Supabase, no network needed for any feature | 001 |
| Database | SQLite inside the Android app through `@capacitor-community/sqlite` 8.1.x; `sql.js` (same SQL) for the web preview and Node tests | 002 |
| Data access | Pure domain functions + repository functions, one SQLite transaction per user action; stock as movements with cached totals; integer Toman; UTC instants + stored Tehran business date | 003 |
| Backup | One `.zip` format, two kinds: **full** (`manifest.json` + data as NDJSON per table + photos) and **data_only** quick backup (no photos, ≈ 10 MB). Unencrypted (owner's decision). Shared through the share sheet; reminder default monthly, never forced. Restore = replace everything in one transaction, also offered on the first S01 screen of a fresh install | 004 |
| Photos | JPEG files in app-private storage, ≤ 1,200 px and ≤ 300 KB, compressed in the WebView; the DB stores only metadata | 005 |
| Invoice | Real PDF with selectable Persian text: the invoice HTML is printed to PDF by an offscreen Android WebView (small in-house plugin). PNG stays as the fallback | 006 |
| Labels | 320 × 240 1-bit bitmap drawn in the WebView, sent as TSPL `BITMAP` over Bluetooth Classic SPP by a small in-house Kotlin plugin. Bench test gates the driver | 007 |
| Security | App-open lock with the phone's biometrics/screen lock via `BiometricPrompt` (`@aparajita/capacitor-biometric-auth`), on by default, switchable in S31; privacy PIN exactly 4 digits as PBKDF2 hash with lockout, stored outside the backup; auto-lock 1–1,440 min or "only on app restart"; Overview thumbnail hidden (Android 13+ recents API, `FLAG_SECURE` while privacy is off on 10–12), owner's screenshots allowed; data at rest relies on Android file-based encryption | 008 |
| Testing | Vitest in Node for domain + DB layer (sql.js), property tests for stock and money, backup round trip, Playwright on the web build, PDF golden check in Chromium, real-device list | 009 |
| Release | CI-built, release-signed APK attached to a GitHub Release, sideloaded by the owner. No Google Play in v1. No in-app update check in v1 | 010 |

---

## 2. System context

```mermaid
flowchart LR
  owner([Owner<br/>only user])
  bystander([Staff / customer<br/>looking at the screen])
  subgraph phone[Owner's Android phone, Android 10+]
    app[Store app<br/>Next.js static export in Capacitor 8 WebView]
    db[(SQLite DB<br/>app-private storage)]
    photos[(Photos<br/>app-private files)]
    cam[Rear camera<br/>ML Kit bundled model]
    lock[Phone fingerprint /<br/>screen lock]
    share[Android share sheet]
  end
  printer[Xprinter XP-365B<br/>Bluetooth Classic SPP, TSPL]
  wa[WhatsApp / Telegram /<br/>Drive / Files]
  gh[GitHub Releases<br/>signed APK]

  owner --> app
  bystander -. sees only privacy-mode screens .-> app
  app <--> db
  app <--> photos
  cam --> app
  lock --> app
  app -- label bitmaps --> printer
  app -- invoice PDF, reminders text, backup .zip, Excel --> share --> wa
  wa -- backup .zip picked for restore --> app
  gh -- APK, downloaded and installed by the owner --> phone
```

Nothing else talks to the app. There is no backend, no analytics, no crash reporting, no push (SEC-07). Network is used only by other apps the owner chooses in the share sheet, and by the owner downloading a new APK.

---

## 3. Module map

```mermaid
flowchart TB
  subgraph UI[Screens and components — kept from the prototype]
    S[app/app/** S01–S33<br/>app/components/**]
  end
  subgraph Facade[app/lib/data/* — hooks and actions used by screens]
    H[query hooks: useHomeSummary, useOrders filter, useOrder n, useProduct id, ...<br/>actions: createOrder, deliverOrder, recordPayment, receivePurchase, closeDay, ...]
  end
  subgraph Domain[app/lib/domain/* — pure TypeScript, no I/O]
    D[money, pricing, order totals, discount proration,<br/>installment allocation, weighted average cost,<br/>close-the-day maths, Tehran business date, search normalisation]
  end
  subgraph Repo[app/lib/repo/* — one transaction per action]
    R[orders, sales, payments, installments, returns,<br/>purchases, stock, customers, products, expenses,<br/>day close, settings, backup export/import]
  end
  subgraph DB[app/lib/db/*]
    DRV[SqlDriver interface]
    MIG[migrations 0001..N, PRAGMA user_version]
    CAP[driver: @capacitor-community/sqlite<br/>Android]
    SQJ[driver: sql.js in memory<br/>web preview, Playwright, Vitest]
  end
  subgraph Render[app/lib/render/*]
    INV[invoice HTML A5]
    LBL[label 320x240 1-bit + TSPL bytes]
    XLS[xlsx export / import]
  end
  subgraph Native[app/lib/native/* TypeScript wrappers]
    SCAN[scanner.ts — kept]
    SHR[share.ts — kept]
    PRN[printer.ts]
    PDF[pdf.ts]
    ARC[archive.ts]
    LCK[lock.ts]
    PHO[photos.ts]
  end
  subgraph Kotlin[app/android/app/src/main/java/.../plugins/*.kt — in-house]
    KP[LabelPrinterPlugin<br/>SPP connect/write]
    KD[PdfRenderPlugin<br/>offscreen WebView to PDF]
    KA[BackupArchivePlugin<br/>zip/unzip, sha256, pick file, free space, list photos]
    KM[MainActivity<br/>recents screenshot off API 33+, FLAG_SECURE API 29–32]
  end
  subgraph ThirdParty[Third-party Capacitor plugins]
    T1[@capacitor-community/sqlite]
    T2[@aparajita/capacitor-biometric-auth]
    T3[@capacitor-mlkit/barcode-scanning]
    T4[@capacitor/share, filesystem, app]
  end

  S --> H
  H --> R
  H --> D
  R --> D
  R --> DRV
  DRV --> CAP --> T1
  DRV --> SQJ
  MIG --> DRV
  S --> Render
  INV --> PDF --> KD
  LBL --> PRN --> KP
  R -- backup/restore --> ARC --> KA
  S --> SCAN --> T3
  S --> SHR --> T4
  S --> LCK --> T2
  LCK --> KM
  S --> PHO --> T4
```

Rules:
- Screens never import `repo/` or `db/` directly; they use `app/lib/data/*` (as in the prototype).
- `domain/` has no imports from React, Capacitor or the DB. Every rule with money or stock lives there and is unit-tested.
- `repo/` is the only code that writes SQL. Each exported action is one transaction (ADR-003).
- Every native wrapper checks `isNative()` and has a web fallback (prototype pattern), so the Vercel preview and Playwright keep working.
- Kotlin plugins move bytes only (Bluetooth, PDF, zip). Label bytes, invoice HTML and backup content are built in TypeScript, where they are unit-tested.
- Kotlin source of every in-house plugin lives under `app/android/app/src/main/java/<appId path>/plugins/` and is registered in `MainActivity`; `app/lib/native/` holds only the TypeScript wrappers.

---

## 4. Data flows

Sizes are per action at the expected volume. "Bridge" = the Capacitor JS↔native call (JSON).

### 4.1 Quick sale (F2, FR-17–FR-20, FR-23, NFR-02, NFR-04)
1. S08 opens; `scanBarcode()` starts the ML Kit camera (bundled model, offline). One scan → one barcode string (≤ 14 B) over the bridge.
2. `repo.variantByBarcode(code)` → indexed lookup on `variant.barcode` (unique index). ≈ 1 ms in SQLite; ≈ 1 KB row over the bridge. Unknown → FR-20 sheet.
3. Cart lives in React state; totals from `domain.orderTotals()` (integer Toman).
4. **Save** → `repo.saveQuickSale()` in **one transaction**: next order number from `sequence` → `order` (kind `quick_sale`, status `delivered`, `delivered_at` = now, `business_date` = Tehran date) → `order_line` rows with `unit_cost` = current `variant.avg_cost` → `stock_movement` type `sale` per line → `variant.on_hand -= qty` → `payment` rows per method → computed `payment_status` stored. Commit (≈ 5–20 rows, < 10 KB).
5. Only after the commit promise resolves does the success sheet show (NFR-11). The facade emits `changed(['order','variant','payment'])`; Home and lists re-query.

### 4.2 WhatsApp order with partial payment (F1, F5, FR-10–FR-16, FR-23–FR-29, FR-49–FR-50)
1. S05: customer picker queries `customer` by normalised name/phone (LIKE on `search_text`, ≤ 5,000 rows). Draft saved to the `draft` table on every change (debounced 500 ms, ≈ 2 KB) → FR-16 survives a kill.
2. **Save** → `repo.createOrder()` transaction: number → `order` (status `new`) → lines → `stock_movement` type `reserve` → `variant.reserved += qty` → delete draft. Oversell (FR-15) is checked in the UI before save and again inside the transaction.
3. **Partial payment** (S09) → `repo.recordPayment()` transaction: validate amount ≤ remaining (FR-24) → `payment` → `domain.allocate()` over `installment` rows (FR-29) → update `paid_amount` and `order.payment_status`.
4. **Invoice** (S07) → `render.invoiceHtml(orderView)` (≈ 30–80 KB HTML with the logo as data URL, fonts referenced from the bundled assets) → `pdf.render(html)` → native offscreen WebView prints A5 PDF to the cache dir (≈ 60–200 KB, NFR-08 ≤ 500 KB, target ≤ 3 s) → `Share.share({files:[uri]})` → owner picks WhatsApp and taps send.
5. **Delivered** (S06) → `repo.deliverOrder()` transaction: `release` + `sale` movements, `reserved -= qty`, `on_hand -= qty`, `order_line.unit_cost` snapshot, `delivered_at`, `business_date` of the sale = delivery date (FR-13, A2).

### 4.3 Purchase receipt (F3, FR-37–FR-40)
1. S23 requires the PIN while privacy is on (FR-64).
2. **Save** → `repo.receivePurchase()` transaction: `purchase` → `domain.spreadExtraCosts(lines, extra)` (largest-remainder rounding, so line costs sum exactly to lines + extra) → per line: `purchase_line` → `stock_movement` type `purchase` with `unit_cost` → `variant.avg_cost = domain.weightedAverage(on_hand, avg, qty, unit_cost)` (data-model formula, per **variant**, rounded to whole Toman) → `variant.on_hand += qty` → `payment` to supplier recorded on the purchase (A13, cash counts in close the day). Inline new products/variants are inserted in the same transaction.
3. Success sheet offers labels with the received quantities (FR-40) → flow 4.6.

### 4.4 Close the day (F6, FR-43–FR-46, NFR-07)
1. S26 → `repo.dayFigures(businessDate)`: ~8 aggregate queries using the `business_date` indexes on `order`, `payment`, `expense`, `return`, `purchase` (each `SUM … GROUP BY method/category`). At 50 transactions/day this reads a few hundred rows; target ≤ 1 s on the reference phone (indexes make it independent of the 100,000-order history). Result ≈ 2 KB over the bridge.
2. `domain.closeDay(figures, openingCash, counted, takenOut)` → expected cash and difference (A14).
3. **Confirm** → `repo.closeDay()` transaction: insert `day_close` with `totals_snapshot` JSON (≈ 2 KB), `closed_at`. Unique index on `business_date` makes a second close impossible; records written later carry the next business date (FR-46: `business_date` is assigned at write time as `max(tehranDate(now), lastClosedDate + 1)`).
4. Share as PDF (same pipeline as the invoice) or Excel (`render/xlsx`, ≈ 20 KB) through the share sheet (FR-48).

### 4.5 Backup and restore (F8 as amended by settled decisions and `/change` #1, #2; FR-65–FR-72, SEC-05, SEC-09)
Two kinds, one format (ADR-004): **full** (data + photos, ≈ 310–610 MB) and **data_only** quick backup (data only, ≈ 6–10 MB at the expected volume). Both are optional; the reminder (default monthly) only shows a banner, never forces anything.

**Backup (S31 or the Home overdue banner; "Back up now" = full, "Quick backup" = data_only):**
1. `archive.freeSpace()` checks room in app storage (needs ≈ data size + 10 %; photos are not copied, they are zipped from where they are).
2. `repo.exportNdjson()` reads each table in pages of 5,000 rows and appends NDJSON parts (`data/<table>.<nnnn>.ndjson`, ≤ 10,000 rows each) to a staging dir through `Filesystem.appendFile`. Full data set (20,000 orders): ≈ 275,000 rows, ≈ 55 MB raw.
3. `manifest.json`: format id and version, **`kind` (`full` | `data_only`)**, schema version, app version, created_at (UTC + Solar date), shop name, counts per table, photo count and bytes (0 for data_only), sha256 of every entry.
4. `BackupArchivePlugin.zip({ includePhotos })` streams staging (+ `photos/` for full) into the cache dir under the name from `domain.backupFileName()`: `<prefix>-full-YYYY-MM-DD-HHmm.zip` or `<prefix>-data-YYYY-MM-DD-HHmm.zip` (Gregorian Tehran date and time, Latin digits; prefix = Latin shop-name slug or `store`; e.g. `boutique-yas-full-2026-11-29-1430.zip`). **The frontend must use this function; restore never parses the name.** JSON deflated ≈ 6–10 MB; JPEG stored, not recompressed.
5. Share step shows the "this file is not encrypted" line (SEC-05) → `Share.share()` → owner picks WhatsApp/Telegram/Drive/Files. On success (not dismissed): `settings.last_backup_at` = now (either kind), `settings.last_full_backup_at` = now (full only), a `backup_log` row with the kind; the staging dir and the zip are deleted (FR-69). Either kind clears the overdue reminder (30-day default); the Home banner has one **Back up** button opening a full/quick choice sheet with a live size estimate per kind (ADR-004); S31 also shows the last **full** backup date.
6. FR-70 ceiling: quick file ≤ 15 MB at the expected volume. Estimate 6–10 MB (UNVERIFIED), 30–50 MB at the design limit; measured in Phase 5 (ADR-004 measurement task).

**Restore (S31 over existing data, or S01 screen 1 on a fresh install):**
1. `BackupArchivePlugin.pick()` (system file picker) copies the file into `Data/restore-staging/`, unzips it, verifies every sha256 natively, returns the manifest. Big bytes never cross the bridge.
2. JS checks format, `format_version`, `kind`, `schema_version ≤ current` (newer → refuse, SEC-09), photo entries consistent with the kind; shows kind, Solar date, shop name and counts, and asks for confirmation naming the action. For data_only it says photos are not in the file.
3. Over existing data only: data-only safety snapshot of the current data (kept 7 days).
4. `archive.listPhotos()` returns the `photo_id`s whose file is on disk. `repo.importNdjson()` in **one SQLite transaction**: drop app tables → run migrations 1..K (K = the file's schema version) → insert rows in batches (a data_only file still carries every `PRODUCT_PHOTO` record) → run migrations K+1..N → set `PRODUCT_PHOTO.absent` (full: false for ids in the archive; data_only: false for ids already on disk; true otherwise) → `PRAGMA foreign_key_check` and stock integrity check → `last_backup_at` = the file's `created_at` → write a `restore_pending` marker → commit. A kill before commit leaves the old data, or the empty first-run database, intact (FR-68).
5. After commit: full → move restored photos into the photos dir (`<photo_id>.jpg`); both kinds → orphan cleanup deletes only files whose `photo_id` is **not referenced** by any committed `PRODUCT_PHOTO` row (a referenced photo is never deleted), clear the marker, delete staging. If killed here, the marker resumes step 5 on the next start (idempotent).
6. data_only result (FR-72): rows with `absent = true` show the "no photo" placeholder (also on any image load error); a one-time notice gives the count. A new photo in the editor or a later full restore fixes them.
7. The privacy PIN, `app_lock_enabled` and printer pairing are in `DEVICE_LOCAL` and never in the file (SEC-01): over existing data they stay as they are.

**Restore at first run (S01, FR-71) — restore first, then the PIN:** the **Restore from backup** button is on S01 screen 1 and only exists while `DEVICE_LOCAL.setup_complete = false` and no business data exists. Setup completion is device-local because `SETTINGS` travels in backups. No PIN is asked before the restore.
1. Fresh install → S01 screen 1 (language, default Persian) → **Restore from backup** → steps 1, 2, 4, 5, 6 above (no snapshot, no "will be replaced" warning: there is nothing to replace).
2. The file's settings apply (shop profile, logo, language, currency, digits, auto-lock time, reminder interval); the S01 screens for them are skipped and stay editable in S31.
3. **PIN setup**: enter and confirm a 4-digit privacy PIN (required; the PIN is device-local and never in backups, ADR-008).
4. **App-open lock** on (default) / off, with the no-screen-lock warning where it applies.
5. `DEVICE_LOCAL.setup_complete = true` → Home with privacy on. Printer pairing happens later from S31 → Printer at the first label print.
6. Start-up routing: `setup_complete = false` + no business data → S01 screen 1; `setup_complete = false` + business data (killed after the restore commit) → finish the marker, open at the PIN step (never at Home without a PIN); `setup_complete = true` → normal start.

The normal S01 path (no restore) is unchanged and ends in the same PIN and app-lock steps, then sets `setup_complete = true`.

### 4.6 Label print (F7, FR-51–FR-53, HW-01–HW-02, NFR-09)
1. S28 → for each selected variant `render.labelBitmap(variant, shop, currency)`: an offscreen canvas of exactly 320 × 240 px; Persian text with the bundled Vazirmatn; price with Persian digits; Code 128 drawn with integer 2-dot modules; Latin digits under the bars; threshold to 1 bit. Packed to 9,600 bytes per label.
2. `render.tsplJob(bitmap, copies)` builds `SIZE/GAP/DIRECTION/DENSITY/CLS/BITMAP/PRINT` bytes (`hardware/label-printer.md` §5.3). Identical copies → one bitmap with `PRINT 1,N` in jobs of 5; different labels → one job per label.
3. `printer.connect(mac)` (bonded MAC stored in `settings.printer_id`) → `printer.write(base64)` per job (≈ 12.8 KB base64 per label over the bridge; Kotlin writes in chunks on a background thread) → progress "N of M" from completed jobs → `disconnect()` at the end of the run.
4. Failure → the count of completed jobs is kept in memory and in `print_run`; retry resumes at the next job (FR-52). No printer → PDF sheet built from the same bitmaps (FR-53).

---

## 5. Software split: what runs where and why

| Runs in | What | Why |
|---|---|---|
| WebView (TypeScript) | All screens, all business rules, all SQL, invoice HTML, label bitmaps, TSPL bytes, Excel, backup content | One codebase, testable in Node and in a browser; Persian shaping is native to the WebView |
| Android (Kotlin, in-house, ~400 lines total) | Bluetooth SPP socket, HTML→PDF printing, zip/unzip/sha256/file picker/free space | No maintained plugin does binary SPP; WebView print gives shaped, selectable Persian PDF text; hundreds of MB of photos must not cross the JS bridge |
| Android (third-party plugins) | SQLite, biometric/screen-lock prompt, camera scanning, share sheet, filesystem, app lifecycle | Maintained, Capacitor 8 compatible (versions in ADRs) |
| Nowhere else | — | No server is needed for a single owner with data on one phone (ADR-001) |

---

## 6. Failure modes

| Failure | Designed response | Ref |
|---|---|---|
| **App killed or battery dies mid-transaction** | SQLite transaction is atomic: either the whole action is stored or nothing. Success message only after commit (NFR-11). WAL journal + `synchronous=FULL` (verify the plugin's defaults on device, ADR-002). Order entry survives as a draft (FR-16). Restore and photo copy resume from a marker | ADR-002, 003, 004 |
| **Storage full** | SQLite returns `SQLITE_FULL` → transaction rolls back → message "phone storage is full; free about N MB" with nothing half-saved. Backup checks free space before starting. Photo saves fail cleanly without touching the product row. Storage use shown in Settings → Backup is optional later (`/change`) | ADR-003, 004, 005 |
| **Restore of a newer-version file** | Refused before any change: "this backup was made by a newer version of the app; update the app first". Older files are upgraded by the normal migrations inside the restore transaction | ADR-004 |
| **Corrupted or foreign file** | sha256 mismatch, missing manifest or wrong format id → refused with the reason; current data untouched (SEC-09) | ADR-004 |
| **Migration fails after an app update** | Migration runs in one transaction; on error it rolls back, the app shows a blocking screen "update could not convert the data; your data is unchanged" with **Export backup** (works on the old schema) and the error stored in `app_log`. Fix is shipped forward in a new APK (Android does not allow downgrade installs). A data-only snapshot is taken before each migration and kept (last 2) | ADR-003, 010 |
| **Printer offline / out of paper / Bluetooth off** | Connect timeout 5 s → "printer not reachable — turn it on and keep it within 5 m" with retry from the next unprinted job; Bluetooth off → system prompt to enable; permission denied → rationale + open settings; no printer → PDF sheet | ADR-007 |
| **Camera denied** | Rationale before the system prompt (prototype `scanner.ts`); denied → manual search and "open settings" (F2-E2). Quick sale stays usable without the camera | kept prototype |
| **Phone lost or stolen** | App-open lock (on by default) with the phone's biometrics/screen lock — any biometric enrolled on the phone opens it; Overview thumbnail hidden; data in app-private storage, encrypted at rest by Android when the phone is locked or off (FBE). Data since the last backup is lost; the overdue banner and the ≈ 10 MB quick backup limit the gap. Anyone holding a backup file can read it (unencrypted by the owner's choice) | ADR-008, 004 |
| **Phone replaced / app reinstalled** | Fresh install → S01 screen 1 → **Restore from backup** (before any data exists) → new 4-digit PIN → app-lock choice → Home. Printer paired later | ADR-004, 008 |
| **First-run restore killed or file refused** | Before commit: database still empty, S01 screen 1 again. After commit: `DEVICE_LOCAL.setup_complete = false` with data present → photo step resumes, app opens at the PIN step, never at Home without a PIN. Wrong/newer/corrupted file → refused with the reason; the owner can retry or continue normal setup | ADR-004 |
| **Quick (data_only) restore** | Photo files of referenced `photo_id`s already on the phone are kept; orphan cleanup never deletes a referenced file; rows without a file get `PRODUCT_PHOTO.absent` and show a placeholder, with a one-time count notice. Photos added after the file was made are lost (their rows are not in the file) | ADR-004 |
| **Only quick backups for a long time** | Not forced; S31 shows the last full backup date next to the last backup date, so the missing photos stay visible | ADR-004 |
| **Wrong PIN guessing** | 4 digits; 5 failures → 30 s, doubling to a 15-min cap, survives restart; reset only through the phone's screen lock | ADR-008 |
| **Release key lost** | New APK cannot install over the old one → uninstall → restore from backup. Mitigated by storing the keystore in GitHub secrets **and** an offline copy kept by the owner | ADR-010 |
| **WebView storage eviction** | Not applicable: no business data in IndexedDB/localStorage; SQLite file and photos live in app-private files | ADR-002 |
| **Clock wrong or phone in another time zone** | Business day computed in Asia/Tehran (fixed UTC+03:30 implementation, tested), not from the phone zone (FR-58). Wrong phone clock shifts dates; Home shows today's Solar date so the owner can notice | ADR-003 |
| **Excel import with bad rows** | Preview with per-row errors; import is one transaction (all-or-nothing, FR-55) | ADR-003 |
| **PDF engine fails on a phone** | Fall back to the existing PNG invoice share (prototype) with a toast; logged in `app_log` | ADR-006 |

---

## 7. Scaling note

The app is single-user on one phone; "scale" means data volume, not users.

| Volume | What changes |
|---|---|
| Expected (1,000 products, 6,000 variants, 500 customers, 20,000 orders, 2,000 photos) | Nothing special. DB ≈ 50–80 MB, photos ≈ 300–600 MB, full backup file ≈ 310–610 MB (photos dominate), quick backup ≈ 6–10 MB (FR-70 ceiling 15 MB, measured in Phase 5) |
| Design limit (2,000 products, 15,000 variants, 5,000 customers, 100,000 orders, 5,000 photos) | Lists are paged (keyset pagination, 50 rows); reports aggregate in SQL by `business_date`; never load whole tables into JS. DB ≈ 300–400 MB, photos ≤ 1.5 GB, total ≤ 2 GB (NFR-16). Data export ≈ 1.5 M rows → measure NFR-10-style time on the reference phone |
| A second phone or a staff member (not in v1) | Would need sync, which this design does not have. IDs are UUIDs and every change is an append-only movement/payment row, so a later sync layer is possible, but it is a new project (`/change`, new ADR) |

---

## 8. What changes vs the prototype code

| Prototype part | Fate | Detail |
|---|---|---|
| Screens `app/app/**`, components `app/components/**`, `ListBar`, sheets, i18n, `lib/jalali`, `arabic-rtl-ui` helpers | **Kept** | Design is frozen. Only data wiring changes |
| `app/lib/native/scanner.ts`, `share.ts`, `platform.ts` | **Kept** | ML Kit bundled model and share sheet already correct |
| `app/lib/data/store.tsx` (in-memory store, `useData()` returning every table) | **Replaced** | By query hooks per screen backed by SQL (`useOrders(filter)`, `useOrder(n)`, `useHomeSummary()` …) with table-level change events. Loading every order into React does not scale to 100,000 orders. The `actions` names stay so screen code changes little |
| `app/lib/data/orders.ts` (`orderTotals`, `allocate`, `payStatus`, `customerDebt`) | **Moved** to `app/lib/domain/` and extended | Logic kept; covered by unit tests |
| Weighted average cost in `receivePurchase` | **Replaced** | Prototype keeps `avgCost` per **product** and rounds to 10,000 Toman. FR-07 and the data model require per **variant**, rounded to whole Toman |
| Stock adjust / derived movements | **Replaced** | Every change writes a `stock_movement` row; `on_hand`/`reserved` are caches checked by the integrity test (NFR-12) |
| Dates as Solar strings (`TODAY`), frozen clock | **Replaced** | UTC epoch ms + stored Tehran `business_date`; Solar Hijri only in presentation. The frozen clock stays only in fixtures for screenshots |
| IDs like `p-001`, variant id `${productId}:${size}:${color}` | **Replaced** | UUIDs; size/colour are columns (renaming a colour must not change identity) |
| Dynamic routes with `generateStaticParams` + spare slots (`lib/params.ts`) | **Replaced** | Static export cannot know runtime ids: detail pages move to query params (`/orders/view/?n=1048`, `/products/view/?id=…`), as the `android-capacitor` skill requires. Same screens, different URL |
| `lib/fixtures/*` | **Kept for tests and preview** | Seed the sql.js driver on the web preview, Playwright and screenshots |
| `html-to-image` PNG invoice | **Kept as fallback** | Primary output becomes the PDF (ADR-006) |
| Demo banner, `?state=` routes | **Kept on web/preview builds only** | Hidden in the release APK (build flag) |
| Mock printer, mock backup | **Replaced** | ADR-007, ADR-004 |

---

## 9. Cloud-first rules in `CLAUDE.md`, mapped to this project

| Rule | Here |
|---|---|
| OTA from day one, rollback | App updates = new signed APK installed over the old one (ADR-010). No downgrade on Android, so safety comes from transactional migrations + pre-migration snapshot + export-backup escape hatch (section 6) |
| Remote logs | **Not allowed** by SEC-07 (no data leaves the phone). Replaced by a local `app_log` table (errors, migrations, restores; last 5,000 rows) that travels inside the backup file. A "share diagnostics" button is a possible later `/change` |
| Simulation in CI | No firmware. CI runs Vitest (domain + DB), Playwright on the web build, the PDF golden check, lint, type-check, `npm run build`, `cap sync`, and the APK build (ADR-009) |
| First flash documented | Becomes `docs/first-install.md` (Arabic): allow unknown apps, install the APK, first-run setup — either new shop or **restore from backup on S01 screen 1**, then the 4-digit PIN and app-lock choice — then pair the printer |
| Config without reflashing | All settings in the app (S31) |
| Offline behaviour defined | Everything works offline (NFR-03); sharing hands files to other apps, which queue them |

---

## 10. Requirement coverage

Component legend: **UI** screens; **DOM** `lib/domain`; **REPO** `lib/repo`; **DB** `lib/db` (schema/indexes/driver); **PRN** label render + `LabelPrinterPlugin`; **PDF** invoice HTML + `PdfRenderPlugin`; **ARC** backup/restore + `BackupArchivePlugin`; **SCAN** `scanner.ts`; **SHR** `share.ts`; **LCK** `lock.ts` + biometric plugin; **XLS** `render/xlsx`; **PHO** `photos.ts`.

| ID | Component(s) | Note |
|---|---|---|
| FR-01 | REPO, DB, UI | `size_system`, `category` |
| FR-02 | REPO, PHO, UI | photo per colour, ADR-005 |
| FR-03 | REPO, DOM | grid → variants in one transaction |
| FR-04 | REPO, DB | unique index on `variant.barcode`; generator in DOM |
| FR-05 | REPO, DB | movements only |
| FR-06 | REPO, UI | reason required |
| FR-07 | DOM, REPO | per-variant weighted average |
| FR-08 | REPO, DOM | threshold chain; Home re-query on change |
| FR-09 | REPO, DB | `archived_at`; no delete statements anywhere |
| FR-10–FR-16 | UI, REPO, DOM, DB | `draft` table for FR-16 |
| FR-17–FR-20 | SCAN, REPO, UI | |
| FR-21 | REPO, DB | `sequence` row in the same transaction |
| FR-22 | REPO, UI | indexed `source` |
| FR-23–FR-25 | REPO, DOM | void, never delete |
| FR-26 | DOM, REPO | phone normalisation + unique index |
| FR-27 | REPO | balance query |
| FR-28–FR-30 | DOM, REPO, UI | allocation in DOM |
| FR-31–FR-32 | SHR, REPO | `wa.me` link / share fallback; `reminder_log` |
| FR-33–FR-36 | DOM, REPO | discount proration (largest remainder), cost reversal on return date |
| FR-37–FR-41 | DOM, REPO, UI | extra cost spread, label offer, expenses |
| FR-42 | REPO, UI | `useHomeSummary()` aggregates |
| FR-43–FR-46 | DOM, REPO, DB | `business_date`, `day_close` unique |
| FR-47 | REPO, UI | SQL aggregates by range |
| FR-48 | XLS, PDF, SHR | |
| FR-49 | PDF | ADR-006 (selectable text via WebView print) |
| FR-50 | SHR, PDF | |
| FR-51–FR-53 | PRN, PDF | ADR-007 |
| FR-54–FR-55 | XLS, REPO | import is one transaction |
| FR-56–FR-59 | UI (i18n, `arabic-rtl-ui`), DOM | Tehran date in DOM |
| FR-60 | REPO, DOM, DB | normalised `search_text` columns + indexes |
| FR-61 | UI, LCK, ARC | first-run setup; no backup password; restore entry on screen 1 (FR-71); `DEVICE_LOCAL.setup_complete` |
| FR-62–FR-64 | UI, LCK | values not rendered; exports filtered in REPO/XLS/PDF; auto-lock 1–1,440 min or "only on app restart", no 0 (ADR-008) |
| FR-65 | UI, REPO, DOM | reminder interval weekly/monthly, **default monthly**; drives the overdue banner only; never forced; either backup kind clears it (ADR-004) |
| FR-66 | ARC, SHR, UI | full backup file via share sheet; **unencrypted**; name from `domain.backupFileName()` |
| FR-67 | REPO, UI | `last_backup_at` set when the share completes; banner "Back up" → full/quick choice sheet |
| FR-68 | ARC, REPO | one transaction; no password; device-local PIN/app lock kept |
| FR-69 | ARC | zip and staging deleted when the share sheet closes; internal data-only safety snapshots are not user backups (ADR-004) |
| FR-70 | ARC, SHR, UI, REPO | quick backup = manifest `kind: data_only`, no photos; ≤ 15 MB at expected volume (Phase 5 measurement); live size estimate |
| FR-71 | UI, ARC, LCK | restore on S01 screen 1 before any data exists → then 4-digit PIN → app-lock choice; start-up routing by `DEVICE_LOCAL.setup_complete` |
| FR-72 | ARC, REPO, PHO, UI | quick restore keeps referenced photo files by `photo_id`; orphan cleanup never deletes a referenced file; `PRODUCT_PHOTO.absent` → placeholder |
| NFR-01–NFR-02 | UI, REPO | timed on device |
| NFR-03 | all | no network anywhere |
| NFR-04 | SCAN, PRN | bench test on printed labels |
| NFR-05 | DB, REPO | indexes; measured |
| NFR-06 | DB, UI | paging; no full-table loads |
| NFR-07 | REPO, DB | `business_date` indexes |
| NFR-08 | PDF | |
| NFR-09 | PRN | bench test |
| NFR-10 | ARC | full file build ≤ 10 min and restore ≤ 10 min on the reference phone; upload time belongs to WhatsApp/Telegram, not the app |
| NFR-11 | DB, REPO | commit before success |
| NFR-12 | REPO, DB | integrity query + property test |
| NFR-13 | DOM | integers only, largest-remainder splits |
| NFR-14–NFR-15 | UI | kept prototype rules |
| NFR-16 | PHO, DB | measured on design-limit seed |
| NFR-17 | all | minSdk 29 (Android 10) in Gradle (ADR-010) |
| NFR-18 | — | Holds trivially: nothing depends on a remote service |
| HW-01 | PRN | XP-365B BT, ADR-007 |
| HW-02 | PRN | bonded MAC, no discovery |
| HW-03 | SCAN | |
| SEC-01 | LCK | exactly 4 digits; PBKDF2 hash + salt in `DEVICE_LOCAL`, excluded from backup |
| SEC-02 | LCK | 5 failures → 30 s, doubling to 15 min; state in `DEVICE_LOCAL` |
| SEC-03 | UI, LCK | not rendered; Overview thumbnail: `setRecentsScreenshotEnabled(false)` on Android 13+, `FLAG_SECURE` while privacy is off on 10–12 (ADR-008) |
| SEC-04 | LCK | reset via phone credential |
| SEC-05 | ARC, UI | unencrypted by the owner's decision; `DEVICE_LOCAL` excluded; "not encrypted" line in S31 and the share step |
| SEC-06 | CI | only the release keystore secrets; no service credentials exist |
| SEC-07 | all | no network calls; Android `allowBackup=false` |
| SEC-08 | DB, PHO | app-private storage |
| SEC-09 | ARC | manifest (`format`, `format_version`, `kind`, `schema_version`) + sha256 checks, both kinds |
| SEC-10 | LCK, UI | `BiometricPrompt` + device credential, any enrolled biometric opens it; `DEVICE_LOCAL.app_lock_enabled`, default on, switch in S31; cold start and return after the auto-lock time; lock cover before the prompt |

**Totals:** FR 72 · NFR 18 · HW 3 · SEC 10 = **103 IDs, all mapped** to at least one component (none superseded any more: FR-65, FR-69 and SEC-05 were rewritten by the analyst and are mapped above). Counts follow the analyst's revision of 2026-11-29 (FR-70, FR-71, FR-72 added); recheck if `docs/requirements.md` changes again.

### Items for the data model / requirements (via the orchestrator)
Names used here that `docs/data-model.md` must carry: `PRODUCT_PHOTO.absent`, `BACKUP_LOG.kind`, `SETTINGS.last_full_backup_at`, `SETTINGS.privacy_rehide_minutes` (1–1,440 or `"restart"`), `DEVICE_LOCAL.setup_complete`, `DEVICE_LOCAL.app_lock_enabled` (device-local by decision, ADR-008). SEC-03 acceptance "app switcher screenshot shows masked values" should read "shows no app content (Android 13+) / no cost or profit (Android 10–12)". FR-69 may mention that internal data-only safety snapshots (pre-migration, pre-restore) are not user backups.

---

## 11. Top risks

1. **Backup size and discipline.** Photos make the file 300–600 MB at the expected volume; some share targets or slow links may struggle, and an owner who does not back up loses everything with the phone. Mitigation: overdue banner (monthly default, never forced), small JPEGs (ADR-005), and the data-only quick backup (≈ 6–10 MB, `/change` #1, ADR-004) that can be sent daily; residual risk: an owner who only makes quick backups loses photos with the phone.
2. **Printer unknowns.** Classic vs BLE, `BITMAP` polarity and label offset on the XP-365B are unverified until the bench test. The driver interface and the PDF-sheet fallback keep the rest of the app independent.
3. **Distribution outside Google Play.** Sideloading works today, but Google's developer verification expands globally in 2027 and the release key is the app's permanent identity. Mitigation in ADR-010 (key custody, limited-distribution registration, advanced install flow).

Other notable: the WebView-to-PDF method relies on Android print classes used outside the print dialog (ADR-006, fallback PNG); unencrypted backups expose customer data to whoever can open the chat or drive where they are shared (accepted by the owner, ADR-008).

---

## 12. ADR index

| # | Title |
|---|---|
| 001 | Local-first on the phone, no backend (deviation from the default stack) |
| 002 | On-device database: SQLite via `@capacitor-community/sqlite` |
| 003 | Data access layer, transactions, migrations, money and time |
| 004 | Backup and restore file format |
| 005 | Photo storage and compression |
| 006 | Invoice output: PDF via offscreen WebView printing |
| 007 | Label printing over Bluetooth Classic SPP with TSPL bitmaps |
| 008 | On-device security: app lock, privacy PIN, data at rest |
| 009 | Testing strategy |
| 010 | Release and distribution: sideloaded signed APK |
