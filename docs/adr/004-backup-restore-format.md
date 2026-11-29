# ADR-004 — Backup and restore file format

Status: Proposed · Date: 2026-11-29

## Context
Settled decisions (2026-11-29): backup = a file the owner shares anywhere through the share sheet (WhatsApp, Telegram, Drive…); no cloud service integration; **not encrypted, no password**; interval weekly or monthly with an overdue banner; restore from a file replaces everything after confirmation. Requirements still valid: FR-66, FR-67, FR-68 (all-or-nothing, survives a kill), SEC-09 (validate format, version, integrity first).

## Size estimate (expected volume: 1,000 products, 6,000 variants, 20,000 orders, 2,000 photos)
| Part | Estimate | Basis |
|---|---|---|
| Rows | ≈ 275,000 (orders 20k, lines ~50k, payments ~30k, movements ~160k, installments ~5k, variants 6k, rest small) | data-model volumes; ≈ 3 movements per delivered line |
| Data as NDJSON | ≈ 55 MB raw → ≈ 6–10 MB deflated | ≈ 200 B/row; JSON typically deflates 6–10× (UNVERIFIED ratio, measure) |
| Photos | 2,000 × 150–300 KB ≈ **300–600 MB**, stored without recompression | A17 cap 300 KB |
| **File** | **≈ 310–610 MB** | photos dominate |
| Design limit (100k orders, 5,000 photos) | data ≈ 30–50 MB deflated; photos ≤ 1.5 GB | data-model design limits |

Share-target size limits (WhatsApp/Telegram document caps) are **UNVERIFIED** in this session; a 2 GB-class limit is commonly reported. Uploading 400 MB at 5 Mbit/s takes ≈ 11 min — the owner's messaging app does that, not ours.

## Options considered
| Option | For | Against |
|---|---|---|
| A. Copy of the SQLite file (+ photos) in a zip | Fast, independent of row count | Needs native file swaps and DB path knowledge (plugin internals); old-version files need opening an arbitrary DB path (plugin "NC" APIs, native only); SQLCipher-built file format must be confirmed readable as plain SQLite (UNVERIFIED) |
| **B. Zip: `manifest.json` + NDJSON per table + photos** | Engine-independent; restore is one SQLite transaction (atomic for free); same code testable end-to-end in Node; human-inspectable | Slower at the design limit (≈ 1.5 M rows through the bridge); more code than a file copy |
| C. One big JSON document | Simplest | Must be held in memory whole; hundreds of MB at the design limit crash a WebView |
| D. Plugin's `exportToJson` | Built-in | Plugin-specific format, in memory, ties backups to one plugin |

## Decision
**B.** File name `store-backup-YYYY-MM-DD.zip` (Gregorian, Latin digits, safe for every share target).

```
manifest.json
data/<table>.<nnnn>.ndjson   one row per line, ≤ 10,000 rows per part, columns by name
photos/<photo_id>.jpg
log/app_log.ndjson           diagnostics (ADR-001)
```

`manifest.json`:
```json
{
  "format": "online-store-backup",
  "format_version": 1,
  "schema_version": 7,
  "app_version": "1.0.0",
  "created_at": 1764400000000,
  "created_solar": "1405/09/08",
  "counts": { "product": 1000, "variant": 6000, "order": 20000 },
  "photos": { "count": 2000, "bytes": 412000000 },
  "files": { "data/order.0001.ndjson": "sha256:…", "photos/…jpg": "sha256:…" }
}
```
(Values illustrative.) Excluded: `device_local` (PIN hash, lockout, printer MAC), `draft`, staging tables.

### Backup
1. Free-space check (`BackupArchivePlugin.freeSpace()`), need ≈ data size + 10 %.
2. TS exports tables in pages of 5,000 rows into a staging dir in `Directory.Data` (`Filesystem.appendFile`), computing counts.
3. Native `zip()` streams staging + `photos/` into the zip in the cache dir, computing sha256 per entry (written into the manifest, then the manifest is added last). JPEGs use STORE, NDJSON uses DEFLATE.
4. Share sheet. On success: `settings.last_backup_at = now`, `backup_log(ok, size)`; zip and staging deleted. On dismiss: nothing changes. The app cannot know whether the target really received the file; the banner logic treats "shared" as backed up (limitation shown in `docs/ux.md`).
5. Data-only variant (no `photos/`) uses the same code: used for pre-migration and pre-restore snapshots kept in app storage (last 2), and proposed as a user-facing "quick backup" via `/change`.

### Restore
1. Native `pick()` (system document picker) copies the file into `Data/restore-staging/`, unzips, verifies every sha256 and the zip CRCs. Not enough space → show the space needed (F8-E5).
2. TS validates: `format` matches; `format_version` ≤ supported; `schema_version` ≤ current (newer → refuse: "update the app first"); counts present. Any failure → refuse with the reason, data untouched (SEC-09).
3. Confirmation names the backup date and counts and says current data will be replaced.
4. A data-only snapshot of the current data is saved first (kept 7 days, no UI in v1).
5. **One transaction**: drop app tables → run migrations 1..K (file's version) → insert NDJSON rows in batches → run migrations K+1..N → `PRAGMA foreign_key_check`, stock integrity, counts equal the manifest → write `restore_pending` in `device_local` → commit. A kill before commit leaves old data intact (FR-68).
6. After commit: move `photos/*` from staging into the photos dir (ids are unique; same id = same photo), delete photo files no longer referenced, clear `restore_pending`, delete staging. A kill here resumes on the next start from the marker.
7. The current PIN stays; on a fresh install S01 asks for a new PIN before restore.

### Compatibility rule
A file is readable by every app version whose latest schema ≥ the file's `schema_version`. `format_version` changes only if the container layout changes; readers support all previous format versions.

### Reminder logic
`interval_days` = 7 (weekly) or 30 (monthly). Overdue when `now − last_backup_at > interval_days` (or never backed up and the app has ≥ 1 order). Home shows "last backup <Solar date>" always (FR-67) and the banner with **Back up now** while overdue. No background job, no notification in v1.

## Consequences
- + One format for user backups, safety snapshots and CI round-trip tests.
- + Atomic restore by SQLite itself; schema upgrades reuse the normal migrations.
- − Files are large because of photos; risk #1 in `architecture.md`.
- − **Unencrypted**: anyone with access to the chat, drive or file can read customer names, phones, addresses, debts, costs and profit. Owner's decision; stated again in the backup screen text and `docs/ux.md`.
- − Full backup time at the design limit must be measured on the reference phone (restated NFR-10: build the file ≤ 10 min).
