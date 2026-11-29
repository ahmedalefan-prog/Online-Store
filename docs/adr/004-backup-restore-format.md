# ADR-004 — Backup and restore file format

Status: Accepted (architecture gate 2026-11-29, PR #2) · Amended 2026-11-29 for `/change` #1 (data-only quick backup) and `/change` #2 (restore at first run, S01)

> **Protected contract** (`PROJECT_STATE.md`): every file written by any released version must stay restorable. This amendment is made **before the first release** (no backup file exists in the field yet), so it does **not** bump `format_version`: it stays `1` and the `kind` field is part of version 1 from the start. A file without `kind` is read as `full`.

## Context
Settled decisions (2026-11-29): backup = a file the owner shares anywhere through the share sheet (WhatsApp, Telegram, Drive…); no cloud service integration; **not encrypted, no password**; reminder interval weekly or monthly, **default monthly**; backups are **never forced, only reminded**; restore from a file replaces everything after confirmation. Change #1: a data-only quick backup (no photos) next to the full backup, optional, no schedule of its own. Change #2: a "restore from backup" button on the first screen of first-run setup (S01). Requirements: FR-65–FR-69, FR-70 (quick backup; file ≤ 15 MB at the expected volume), FR-71 (restore at first run: restore first, then the 4-digit PIN), FR-72 (photos after a quick restore), SEC-05, SEC-09 (validate format, version and integrity first), NFR-10. Data-model names used here: `PRODUCT_PHOTO` (photo metadata rows, key `photo_id`), `DEVICE_LOCAL.setup_complete`.

## Size estimate (expected volume: 1,000 products, 6,000 variants, 20,000 orders, 2,000 photos)
| Part | Estimate | Basis |
|---|---|---|
| Rows | ≈ 275,000 (orders 20k, lines ~50k, payments ~30k, movements ~160k, installments ~5k, variants 6k, rest small) | data-model volumes; ≈ 3 movements per delivered line |
| Data as NDJSON | ≈ 55 MB raw → ≈ 6–10 MB deflated | ≈ 200 B/row; JSON typically deflates 6–10× (UNVERIFIED ratio, measure) |
| `app_log` | ≤ 5,000 rows ≈ 1 MB raw, < 0.2 MB deflated | ADR-001 cap |
| Photos | 2,000 × 150–300 KB ≈ **300–600 MB**, stored without recompression | A17 cap 300 KB |
| **Full file** | **≈ 310–610 MB** | photos dominate |
| **Data-only file** | **≈ 6–10 MB** (UNVERIFIED) — FR-70 ceiling **≤ 15 MB** | data + log, no photos |
| Design limit (100k orders, 5,000 photos) | full: data ≈ 30–50 MB deflated + photos ≤ 1.5 GB; **data-only ≈ 30–50 MB** (above the FR-70 ceiling, which applies to the expected volume only) | data-model design limits |

**Phase 5 measurement task (test-engineer, owner of the result: this ADR):** seed the expected-volume data set and the design-limit data set; build a data-only and a full file on the reference phone 3 times each; record file size, build time and restore time in `reports/test-report.md`; record the measured bytes per row (deflated) per table here. FR-70 fails if the expected-volume data-only file exceeds 15 MB; then the fix order is (1) drop derivable columns/caches from the export (`on_hand`, `reserved`, `search_text` are rebuilt on import), (2) shorten NDJSON keys via a per-table column list in the manifest — both stay within `format_version` 1 only if done before the first release.

**Live size estimate in the UI:** before the owner taps, the backup sheet shows "≈ N MB" for each kind: data = Σ(rows per table × measured deflated bytes per row, constants from the measurement task, initial guess 30 B/row); full = data + Σ photo file sizes (returned by `BackupArchivePlugin.listPhotos()` together with the ids). Row counts come from one `COUNT(*)` query per table; target < 300 ms, recomputed each time the sheet opens.

Share-target size limits (WhatsApp/Telegram document caps) are **UNVERIFIED** in this session; a 2 GB-class limit is commonly reported. Uploading 400 MB at 5 Mbit/s takes ≈ 11 min — the owner's messaging app does that, not ours. A data-only file of ≈ 10 MB uploads in ≈ 16 s at the same rate. Build time of a data-only file is dominated by reading rows through the bridge; target well under NFR-10's 10 min, to be measured on the reference phone (UNVERIFIED estimate: ≤ 1–2 min at the expected volume).

## Options considered

**Container**
| Option | For | Against |
|---|---|---|
| A. Copy of the SQLite file (+ photos) in a zip | Fast, independent of row count | Needs native file swaps and DB path knowledge (plugin internals); old-version files need opening an arbitrary DB path (plugin "NC" APIs, native only); SQLCipher-built file format must be confirmed readable as plain SQLite (UNVERIFIED) |
| **B. Zip: `manifest.json` + NDJSON per table + photos** | Engine-independent; restore is one SQLite transaction (atomic for free); same code testable end-to-end in Node; human-inspectable | Slower at the design limit (≈ 1.5 M rows through the bridge); more code than a file copy |
| C. One big JSON document | Simplest | Must be held in memory whole; hundreds of MB at the design limit crash a WebView |
| D. Plugin's `exportToJson` | Built-in | Plugin-specific format, in memory, ties backups to one plugin |

**Quick backup (change #1)**
| Option | For | Against |
|---|---|---|
| **Q1. Same container, `kind: "data_only"`, no `photos/` dir** | One reader, one validator, one restore transaction; already used internally for safety snapshots | Restore must handle photos that are not in the file |
| Q2. Separate format (e.g. one NDJSON stream, no zip) | Slightly smaller code path for export | Second format to keep restorable forever; second validator |
| Q3. Incremental backup (changes since the last file) | Smallest files | A chain of files must all survive in the owner's chats; one lost link breaks restore; much more code |

**File name**
| Option | For | Against |
|---|---|---|
| Solar Hijri date in the name (`…-1405-09-08`) | Matches what the owner reads in the app | Sorting across years is fine, but tools, Drive and Files show Gregorian modification dates next to it; Persian digits in names break some targets |
| **Gregorian ISO date + time, Latin digits** | Sorts correctly as text in every file manager and chat; safe characters on every share target | Owner reads the Solar date from the restore preview (manifest), not from the name |

## Decision
**B** for the container, **Q1** for the quick backup, Gregorian ISO file names.

### File name (the frontend must use exactly this)
```
<prefix>-<kind>-<YYYY-MM-DD>-<HHmm>.zip
  prefix  lowercase a–z, 0–9 and "-" only, ≤ 24 chars: the shop's Latin name slugified
          when the shop profile has Latin letters, otherwise the fixed word "store"
  kind    "full" | "data"            (manifest kind "full" | "data_only")
  date    Gregorian calendar date in Asia/Tehran, Latin digits
  HHmm    Asia/Tehran 24-hour time, Latin digits (several quick backups per day stay distinct)
examples  boutique-yas-full-2026-11-29-1430.zip
          boutique-yas-data-2026-11-29-1815.zip
          store-full-2026-11-29-0905.zip
```
One function `backupFileName(kind, now, shopName)` in `app/lib/domain/` builds it (unit-tested: Persian-only shop name → `store`, Tehran date across UTC midnight, zero padding). **The file name is informational only**: restore never parses it; kind, date and counts come from `manifest.json`.

### Layout
```
manifest.json
data/<table>.<nnnn>.ndjson   one row per line, ≤ 10,000 rows per part, columns by name
photos/<photo_id>.jpg        kind "full" only; absent for "data_only"
log/app_log.ndjson           diagnostics (ADR-001)
```

`manifest.json`:
```json
{
  "format": "online-store-backup",
  "format_version": 1,
  "kind": "full",
  "schema_version": 7,
  "app_version": "1.0.0",
  "created_at": 1764400000000,
  "created_solar": "1405/09/08",
  "shop_name": "بوتیک یاس",
  "counts": { "product": 1000, "variant": 6000, "order": 20000, "product_photo": 2000 },
  "photos": { "count": 2000, "bytes": 412000000 },
  "files": { "data/order.0001.ndjson": "sha256:…", "photos/…jpg": "sha256:…" }
}
```
(Values illustrative.) `kind` is `"full"` or `"data_only"`. For `data_only`: `photos` = `{ "count": 0, "bytes": 0 }` and no `photos/` entry exists, but **all `PRODUCT_PHOTO` records are still in the data** (`counts.product_photo` gives their number); only the JPEG files are left out. Photo files are always keyed by `photo_id` (`photos/<photo_id>.jpg` in a full file, `<photo_id>.jpg` in the app's photos dir). A reader that finds no `kind` treats the file as `"full"` (defensive only; every v1 writer sets it; no `format_version` bump, see top). Excluded from both kinds: `DEVICE_LOCAL` (PIN hash, salt, lockout state, `app_lock_enabled`, printer MAC, `setup_complete`, restore marker), `draft`, staging tables.

### Backup (both kinds)
1. Free-space check (`BackupArchivePlugin.freeSpace()`): need ≈ data size + 10 % (photos are zipped from where they are, not copied).
2. TS exports tables in pages of 5,000 rows into a staging dir in `Directory.Data` (`Filesystem.appendFile`), computing counts.
3. Native `zip({ includePhotos })` streams staging (+ `photos/` for `full`) into the zip in the cache dir, computing sha256 per entry (written into the manifest, then the manifest is added last). JPEGs use STORE, NDJSON uses DEFLATE.
4. Share sheet. On success: `settings.last_backup_at = now` (both kinds), `settings.last_full_backup_at = now` (full only), `backup_log(kind, ok, size)`; zip and staging deleted (FR-69). On dismiss: nothing changes, "file not sent; backup not recorded". The app cannot know whether the target really received the file; the reminder treats "shared" as backed up (limitation shown in `docs/ux.md`).
5. Internal safety snapshots (not user backups, never shared): a `data_only` file in app storage before each migration (last 2 kept) and before each restore over existing data (kept 7 days). No UI in v1.

### Restore — common path
1. Native `pick()` (system document picker) copies the file into `Data/restore-staging/`, unzips, verifies every sha256 and the zip CRCs. Not enough space → show the space needed (F8-E5). Big bytes never cross the bridge.
2. TS validates: `format` matches; `format_version` ≤ supported; `kind` ∈ {full, data_only}; `schema_version` ≤ current (newer → refuse: "update the app first"); counts present; for `data_only` no `photos/` entry, for `full` the photo entries equal `photos.count`. Any failure → refuse with the reason, data untouched (SEC-09).
3. Preview names the kind, the **Solar date** from `created_solar`, the shop name and counts. Over existing data it says that current data will be replaced. For `data_only` it adds: "this file has no photos; photos already on this phone are kept for products that still exist, the others show a placeholder".
4. Over existing data only: a data-only safety snapshot of the current data is saved first (step 5 above).
5. TS lists the `photo_id`s whose file is present on disk (`BackupArchivePlugin.listPhotos()`, ≤ 5,000 ids with sizes) before the transaction.
6. **One transaction**: drop app tables → run migrations 1..K (file's version) → insert NDJSON rows in batches → run migrations K+1..N → set `PRODUCT_PHOTO.absent` for every restored record: `full` → false for ids in the archive, true otherwise; `data_only` → false for ids present on disk (step 5), true otherwise → `PRAGMA foreign_key_check`, stock integrity, counts equal the manifest → `settings.last_backup_at = created_at` of the file (the data is covered up to then; `last_full_backup_at` likewise for `full`) → write `restore_pending` in `DEVICE_LOCAL` → commit. A kill before commit leaves the old data (or the empty first-run database) intact (FR-68).
7. After commit:
   - `full`: move `photos/*` from staging into the photos dir (same `photo_id` = same photo, overwrite is harmless).
   - both kinds — **orphan cleanup**: build the set of `photo_id`s referenced by the restored `PRODUCT_PHOTO` rows **from the committed database**, then delete only files in the photos dir whose id is **not** in that set. A file whose id is referenced is never deleted, whatever its `absent` flag says. Then clear `restore_pending` and delete staging. A kill here resumes on the next start from the marker; every step is idempotent.
8. `data_only` result (FR-72): files of referenced `photo_id`s already on this phone are kept and shown; `PRODUCT_PHOTO` rows whose file is missing have `absent = true` and show the existing "no photo" placeholder everywhere (lists, S11; labels and invoices carry no photos). After the restore a one-time notice gives the count ("N products have no photo on this phone"). Attaching a new photo in the product editor clears the flag; a later full restore brings the files back. Image loading also falls back to the placeholder on a load error, so a missing file never breaks a screen.
9. Device-local state is never in the file: over existing data the current PIN, `app_lock_enabled` and printer pairing stay; at first run they are set afterwards (below).

### Restore at first run (S01, FR-71) — restore first, then the PIN
Offered as a button on the first S01 screen **only while `DEVICE_LOCAL.setup_complete = false` and the business tables are empty** (fresh install or cleared app data). Setup completion lives in `DEVICE_LOCAL`, not `SETTINGS`, because `SETTINGS` travels in backups and a restored file must never mark a new phone as set up. Order:
1. S01 screen 1 → **Restore from backup** → common steps 1–3 (no "will be replaced" warning: there is nothing to replace) → confirm. No PIN is asked before the restore. Step 4 (safety snapshot) is skipped.
2. Common steps 5–8 as above.
3. The file's settings apply: shop profile, logo, language, currency, digits, privacy auto-lock time, reminder interval. The S01 screens for these are **skipped**; all stay editable in S31. The restore preview is shown in the language chosen on screen 1 (default Persian); after commit the file's language applies.
4. **PIN setup** (required, cannot be skipped): enter and confirm a 4-digit privacy PIN (ADR-008). The PIN is device-local and never in a backup, so a restored phone always needs a new one.
5. **App-open lock** choice: on (default) or off (ADR-008). If the phone has no screen lock, the warning from ADR-008 is shown.
6. `DEVICE_LOCAL.setup_complete = true` → Home with privacy on. **Printer pairing is not part of setup**: the bonded MAC is device-local; the owner pairs from S31 → Printer at the first label print.
7. Start-up routing: `setup_complete = false` and no business data → S01 screen 1; `setup_complete = false` and business data present (killed after the restore commit) → finish `restore_pending`, then open straight at the PIN step, never at Home and never at S01 screen 1; `setup_complete = true` → normal start (app lock, Home).
8. The normal (non-restore) S01 path is unchanged and ends in the same PIN and app-lock steps, then sets `setup_complete = true`.

### Compatibility rule
A file is readable by every app version whose latest schema ≥ the file's `schema_version`. `format_version` changes only if the container layout changes; readers support all previous format versions. Both kinds share `format_version` 1.

### Reminder logic
`interval_days` = 7 (weekly) or **30 (monthly, default)**. Overdue when `now − last_backup_at > interval_days` (or never backed up and the app has ≥ 1 order). A backup of **either kind** clears the reminder (the data is what cannot be recreated; photos can be retaken). Home shows "last backup <Solar date>" with its kind always (FR-67) and, while overdue, a banner with one button **Back up** that opens a choice sheet: **Full backup** (with photos, ≈ N MB) or **Quick backup** (data only, ≈ N MB), sizes from the live estimate. S31 offers the same two actions. S31 shows both `last_backup_at` and `last_full_backup_at`. Nothing is ever forced: no blocking dialog, no background job, no notification in v1; the banner can be ignored indefinitely.

## Consequences
- + One format for full backups, quick backups, safety snapshots and CI round-trip tests; one validator, one restore transaction.
- + Atomic restore by SQLite itself; schema upgrades reuse the normal migrations.
- + Quick backup (≈ 10 MB) is small enough to send every day over a slow or VPN link; it closes most of the "phone lost between backups" gap for the data.
- + A new phone is usable from a backup in one flow, without first entering shop data that would be overwritten.
- − Full files are large because of photos; risk #1 in `architecture.md`. An owner who only ever makes quick backups loses photos with the phone; S31 shows the last full backup date so this stays visible.
- − Restoring an older data-only file deletes photo files added after it was taken (their rows are no longer in the data). The pre-restore safety snapshot is data-only, so it does not bring those photos back.
- − **Unencrypted**: anyone with access to the chat, drive or file can read customer names, phones, addresses, debts, costs and profit. Owner's decision; stated in the backup screen text, the share step and `docs/ux.md` (SEC-05). Quick backups make more copies of the same data in more chats.
- − Schema items the data model / migrations must carry: `PRODUCT_PHOTO.absent`, `BACKUP_LOG.kind`, `SETTINGS.last_full_backup_at`, `DEVICE_LOCAL.setup_complete`, `DEVICE_LOCAL.app_lock_enabled` (app lock is device-local: decided here and in ADR-008, matches the analyst's A24 "asked again on a new phone").
- − Full backup and restore time at the design limit must be measured on the reference phone (NFR-10: ≤ 10 min each).
