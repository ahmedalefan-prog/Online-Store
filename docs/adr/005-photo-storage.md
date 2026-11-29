# ADR-005 — Photo storage and compression

Status: Proposed · Date: 2026-11-29

## Context
One main photo per product and an optional photo per colour (FR-02); A17: longest side ≤ 1,200 px, ≤ 300 KB. Expected 2,000 photos, design limit 5,000 (≤ 1.5 GB). Storage total ≤ 2 GB (NFR-16). Photos appear in lists (thumbnails), product detail, the order editor and (optionally) labels are text-only.

## Options considered
| Option | For | Against |
|---|---|---|
| A. BLOBs in SQLite | One file, transactional with the product | Every image crosses the Capacitor bridge as base64 (+33 %) for every list render; DB file grows to GBs, slowing VACUUM, export and backup; WAL churn |
| **B. Files in app-private storage, metadata row in SQLite** | Images served to the WebView by URL (`Capacitor.convertFileSrc`), no bridge traffic per render; DB stays small; backup zips files natively | Two stores to keep consistent (orphans) |
| C. Shared media storage (gallery) | Visible to other apps | Needs storage permissions; other apps can read/delete them; breaks SEC-08 |

## Decision
**B.**
- Location: `Directory.Data/photos/<photo_id>.jpg` (app-private, removed on uninstall, not readable by other apps).
- Table `product_photo(id, product_id, colour NULL=main, width, height, bytes, created_at)`. The file name is the row id.
- Write order: compress → write file → insert row in a transaction. A crash between the two leaves an orphan file, never a row without a file. A cleanup pass (after restore and weekly at start) deletes files without rows.
- **Compression in the WebView**: decode with `createImageBitmap` (respects EXIF orientation via `imageOrientation: "from-image"`, UNVERIFIED on all WebView versions — test on device), draw on a canvas with longest side 1,200 px, `canvas.toBlob("image/jpeg", q)` starting at q = 0.82 and stepping down by 0.07 until ≤ 300 KB (floor 0.5; if still larger, scale to 1,000 px). JPEG, not WebP, so the backup is readable anywhere.
- **Thumbnails**: a second file `photos/<id>_t.jpg`, 240 px, ≈ 15–25 KB (UNVERIFIED typical), so lists of 50 rows load ≈ 1 MB instead of ≈ 10 MB. Included in the backup (cheap) to avoid regeneration.
- **Source of images**: `<input type="file" accept="image/*">` in the WebView (camera or gallery chooser). Capacitor's WebView client is expected to handle the file chooser (UNVERIFIED for Capacitor 8; if it does not, add `@capacitor/camera` with an ADR amendment). No storage permission is requested.
- Archiving a product keeps its photos (nothing deleted).

## Consequences
- + Small DB, fast lists, simple backup of photos as files.
- + No extra permission.
- − Orphan cleanup needed (bounded, tested).
- Size: expected 2,000 photos × (≤ 300 KB + ~20 KB thumb) ≤ 640 MB, design limit ≤ 1.6 GB: within NFR-16 with the DB (≤ 400 MB) only if photos average well under the cap; measured on the design-limit seed.
