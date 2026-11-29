# Requirements — Online Store

Sources: `product-brief.md` (scope, assumptions A1–A24), `sitemap.md` (S01–S33), `user-flows.md` (F1–F9), `data-model.md`.
Every requirement is testable. "Reference phone" = Android 10+, 4 GB RAM, ~2023 mid-range (A21). "Full data set" = 1,000 products, 6,000 variants, 500 customers, 20,000 orders, 2,000 photos.

## Functional — FR

### Catalogue and stock
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-01 | Categories each have one size system: letters, numbers or free size, with an ordered list of values. | Create "Dresses" (S–XL) and "Shoes" (36–46); a new product in "Shoes" offers only 36–46 in that order. |
| FR-02 | A product has name, category, sale price, one main photo, optional photo per colour, notes. | Product saved with 1 main + 2 colour photos; the variant of each colour shows its photo, others show the main one. |
| FR-03 | Variants are created as a size × colour grid; each has stock, reserved, optional price override, barcode, optional threshold. | Grid 4 sizes × 3 colours creates 12 variants in one save; override on one variant changes only that variant's effective price. |
| FR-04 | The app generates a unique barcode per variant; a manufacturer barcode can replace it. | 12 generated barcodes are unique; entering a barcode already used is rejected with the product it belongs to. |
| FR-05 | Stock changes only through movements (purchase, sale, reserve, release, return, damaged, adjust, purchase return); each shows in stock history with date and reference. | After 1 purchase, 1 order, 1 delivery, 1 return, S14 lists 5 movements and on-hand equals their sum. |
| FR-06 | Stock adjustment sets a counted quantity or a +/− change with a required reason. | Adjustment without reason cannot be saved; with reason it appears in S14. |
| FR-07 | Weighted average cost per variant is recalculated on each purchase line using the formula in `data-model.md`. | on_hand 10 @ 100,000; buy 10 @ 120,000 → avg 110,000. on_hand −2; buy 5 @ 90,000 → avg 90,000. |
| FR-08 | Low stock: a variant whose available ≤ threshold (variant ?? product ?? category ?? global, default 2) is listed in S16 and counted on Home. | Variant with available 2, default threshold → appears in S16 and Home count within 1 s of the sale that caused it. |
| FR-09 | Products, customers and suppliers can be archived, never deleted; archived items are hidden from lists and pickers but stay in history and reports. | Archived product absent from S12 default list and from S05 picker; past orders still show it. No delete action exists anywhere. |

### Orders and quick sale
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-10 | Order entry (S05): customer, lines by variant, line discount, invoice discount (amount or %), delivery fee, source, notes. | All fields saved and shown on S06 and the invoice. |
| FR-11 | Saving an order reserves stock for every line (available decreases, on-hand unchanged). | Variant on_hand 5 → order qty 2 → on_hand 5, available 3. |
| FR-12 | Order status: `new → delivered`, or `new → cancelled`. Payment status `unpaid / partial / paid` is computed from payments (A1). | Order with total 1,000,000 and payment 400,000 shows "new · partial"; after delivery "delivered · partial". |
| FR-13 | Marking delivered deducts the reserved stock and records the unit cost snapshot; the sale counts on the delivery date (A2). | After delivery: on_hand 3, reserved 0; sale appears in the delivery day's report, not the order day's. |
| FR-14 | A `new` order can be edited (reservations adjust) or cancelled (reservations released; payments must first be refunded or turned into customer credit). | Cancel with a 200,000 payment prompts refund/credit; afterwards available is restored. |
| FR-15 | When a line exceeds available stock, the app shows the available quantity and allows the line only after explicit confirmation. | Available 1, qty 2 → warning "only 1 available"; confirm → saved, available −1, variant in S16. |
| FR-16 | Unsaved order entry is kept as a draft and offered on reopening S05. | Leave S05 with 2 lines, kill the app, reopen S05 → draft with 2 lines offered. |
| FR-17 | Quick sale (S08): camera scan adds 1 unit per scan; repeat scan increments; manual search available. | Scanning the same label 3 times → 1 line qty 3. |
| FR-18 | Quick sale saves with no customer only when paid in full; otherwise a customer is required. | Total 500,000, paid 300,000, no customer → save blocked with "choose a customer for a credit sale". |
| FR-19 | A quick sale deducts stock at save and counts as a sale at once. | on_hand 5 → quick sale qty 1 → on_hand 4; Home today's sales increases by the net total. |
| FR-20 | Unknown barcode in a scan offers search by name or creating a product with that barcode. | Scan unknown code → both options shown; "create" pre-fills the barcode. |
| FR-21 | Order numbers are sequential, unique and never reused, including after cancellation. | Orders 1, 2, 3; cancel 2; next order is 4. |
| FR-22 | Order source: WhatsApp, Telegram, in-store, Instagram, other; filterable in S04 and reports. | Filter "Telegram" shows only Telegram orders. |

### Payments, customers, installments
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-23 | Payments are recorded only (no online processing): method cash, card or transfer (optional reference), any amount up to the remaining balance; a sale may be split across methods. | Payment of 300,000 cash + 200,000 card on a 500,000 sale → status paid; both appear by method in close the day. |
| FR-24 | A payment larger than the remaining balance is rejected. | Remaining 100,000, enter 150,000 → blocked with the remaining amount shown. |
| FR-25 | A payment cannot be deleted; it can be voided with a required reason, and stays visible as voided. | Voided payment shown struck through with reason; balance recalculated. |
| FR-26 | Customer record: name (required), phone (unique when present, normalised: 09xxxxxxxxx → +989xxxxxxxxx), city, address, notes. | Entering 09121234567 for a second customer when +989121234567 exists offers the existing customer. |
| FR-27 | Customer detail shows orders, payments, balance owed, store credit and installments. | Balance equals Σ open order balances, verified on a customer with 3 orders. |
| FR-28 | Installment plan: split the remaining balance into N (1–24) installments with amounts and due dates; default equal monthly amounts starting in 30 days; amounts must sum to the remaining balance. | Remaining 1,200,000, N=3 → 400,000 × 3 due +30/+60/+90 days; changing one amount so the sum ≠ balance blocks save. |
| FR-29 | Incoming payments are allocated to the oldest unpaid installment first; overpayment of one installment carries to the next. | Installments 400,000 × 3; pay 500,000 → #1 paid, #2 paid 100,000. |
| FR-30 | Home shows the count and total of installments due today and overdue; S20 lists due today, overdue and next 7 days. | Installment due today appears on Home on that Tehran date at 00:00 and in S20. |
| FR-31 | WhatsApp reminder: the app opens WhatsApp on the customer's number with a Persian text (name, amount, Solar Hijri due date, shop name) filled in; the owner sends it. The app never sends messages itself. | Tap reminder → WhatsApp chat opens with text; nothing is sent until the owner taps send; REMINDER_LOG gets a row. |
| FR-32 | If WhatsApp is missing, the reminder text is copied and the share sheet opens; if the customer has no phone, the button is disabled with a hint. | Verified on a phone without WhatsApp and on a customer without phone. |

### Returns and exchanges
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-33 | Return of delivered lines: choose quantities, restock yes/no, refund method or store credit; refund = price paid after the line's share of discounts. | Line 2 × 500,000 with 10% invoice discount; return 1 → refund 450,000. |
| FR-34 | Exchange: return lines and add replacement variants in one step; the difference is shown as to-pay or to-refund. | Return 450,000, new item 600,000 → "to pay 150,000". |
| FR-35 | Returned quantity cannot exceed sold minus already returned. | Sold 2, returned 1, try 2 → blocked. |
| FR-36 | Revenue and cost of goods of a return are reversed on the return date, using the original line's unit cost. | Return on day 2 of a day-1 sale → day 1 report unchanged, day 2 shows the negative. |

### Purchases and expenses
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-37 | Purchase (S23): supplier, lines (variant or inline new product, qty, unit cost), extra costs spread by line value, payment method; save raises on-hand and updates average cost. | 2 lines, extra 100,000 on values 600,000/400,000 → 60,000/40,000 added to line costs. |
| FR-38 | Purchase lines require unit cost > 0; cost above sale price gives a warning only. | Cost 0 blocked; cost > price warns and saves. |
| FR-39 | A saved purchase cannot be deleted; a purchase return lowers stock with a reason. | Purchase return of 3 units → on_hand −3, movement "purchase_return". |
| FR-40 | After saving a purchase the app offers to print labels for the received quantities. | Prompt shows the received quantities as label copies. |
| FR-41 | Expenses: amount, category (rent, shipping, salaries, utilities, other; editable list), method, date, note; voidable with reason, not deletable. | Expense of 2,000,000 rent in cash appears in close the day and reduces expected cash. |

### Home, close the day, reports
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-42 | Home shows: today's net sales, today's gross profit (hidden in privacy mode), orders with status `new`, low-stock count, installments due today/overdue, last backup date and kind (full / quick, FR-67). | All six values match S27 for today on a seeded data set; the backup line names the kind of the last backup. |
| FR-43 | Close the day shows, for the Tehran business date: gross sales, discounts, returns, net sales, delivery fees, payments in and refunds by method, expenses by category, gross profit, net profit, opening cash, expected cash (A14). | Seeded day with known transactions → every figure matches a hand calculation. |
| FR-44 | The owner enters counted cash and optional cash taken out; a non-zero difference requires a note; confirming stores an immutable close with a totals snapshot. | Difference 50,000 without note cannot be confirmed; after confirm, figures for that date cannot be edited. |
| FR-45 | Next day's opening cash = previous counted cash − cash taken out. | Counted 3,000,000, taken out 2,000,000 → next opening 1,000,000. |
| FR-46 | Transactions recorded after a day is closed belong to the day they are recorded. | Payment at 00:10 after closing yesterday → appears today. |
| FR-47 | Reports (S27) for a day or date range: sales, payments by method, gross/net profit, top 10 products by quantity and by revenue, stock quantity and stock value at cost, debts outstanding, by source. | Range report over 30 days of seeded data matches a reference calculation to the Toman. |
| FR-48 | Close-the-day and reports can be exported to Excel and shared as PDF. | Exported totals equal on-screen totals. |

### Invoices, labels, import/export
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-49 | PDF invoice in Persian, A5 portrait: shop logo, name, phone, address; order number; Solar Hijri date; customer; lines (product, size, colour, qty, unit price, discount, amount); invoice discount; delivery fee; total; paid; remaining; installments if any; footer text. All digits Persian. Never shows cost or profit. | Generated invoice checked against a reference: all fields present, Persian digits only, correct RTL order, text selectable. |
| FR-50 | The invoice is shared through the Android share sheet and can be saved to a file. | Share to WhatsApp and Telegram attaches the PDF. |
| FR-51 | Label 40×30 mm: shop name, product name, size, colour, price (Persian digits, display currency), barcode with Latin digits below. | Printed label scanned by the app's own scanner returns the right variant; text readable at arm's length. |
| FR-52 | Print N copies of selected variants over Bluetooth with progress; on failure, retry continues from the next unprinted label. | Print 10, switch printer off at #4, on, retry → total 10 labels, no duplicates beyond the one in progress. |
| FR-53 | Label PDF sheet as a fallback when no printer is available. | PDF with the selected labels at 40×30 mm scale. |
| FR-54 | Excel export (.xlsx) of products/variants with stock, orders with lines, customers with balances, payments, purchases, expenses. Headers in the UI language; dates in Solar Hijri plus an ISO date column. | Each export opens in Excel and Google Sheets with correct Persian/Arabic text and row counts equal to the app. |
| FR-55 | Excel import of products: downloadable template; preview with per-row errors before commit; import all-or-nothing. | File with 200 rows, 3 invalid → preview lists 3 errors with row numbers; nothing imported until fixed or the 3 rows skipped. |

### Settings, language, locale
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-56 | UI language switch Arabic ↔ Persian applies to every screen at once, without restart; layout RTL in both. | Switch on S13 → all labels change on the same screen; no untranslated string in a full screen tour. |
| FR-57 | Currency display Toman (default) or Rial (× 10) applies to all screens, invoices, labels and exports; stored values unchanged. | 250,000 Toman shows 2,500,000 Rial after switch; invoice and export follow. |
| FR-58 | All dates shown in Solar Hijri; business day boundary 00:00 Asia/Tehran regardless of phone time zone (A4). | Phone set to Europe/Berlin, sale at 23:00 Tehran time → counted on that Tehran date. |
| FR-59 | Digits: UI uses Persian digits in Persian, Arabic-Indic in Arabic, or Latin by setting; one system per screen. Input accepts any of the three. | Typing "۱۲۳", "١٢٣" or "123" in a price field saves 123. |
| FR-60 | Search (S03) by product name, barcode, customer name or phone, order number; matches partial text and normalises digits and Arabic/Persian letter variants (ي/ی, ك/ک). | "كريم" finds "کریم"; "0912" finds +98912…. |
| FR-61 | First-run setup (S01, 5 steps) collects shop profile, language, currency, a 4-digit privacy PIN (SEC-01), privacy auto-lock time, app-open lock on/off (default on) and backup reminder interval (default monthly, FR-65). There is no backup password. It points to Excel import for an existing product list. Step 1 also offers restoring from a backup file (FR-71). | Fresh install reaches Home only after shop name and a confirmed 4-digit PIN; no step asks for a backup password; a fresh install shows "monthly" preselected; the chosen values appear in S31 afterwards. |

### Privacy mode
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-62 | Privacy mode is on at app start; one tap turns it on; turning it off needs the PIN (A15). | Cold start → cost and profit show "••••"; tap eye → PIN prompt. |
| FR-63 | Privacy mode turns on by itself after the app has been in the background for the auto-lock time the owner sets in S01/S31: presets 1, 5, 15, 30, 60 min, any whole number of minutes from 1 to 1,440, or "only on app restart" (no background timer). Default 5 min. It also turns on when the phone locks, except with "only on app restart". | Set 15 → 14 min in background keeps privacy off, 15 min turns it on. Set 1,441 or 0 → rejected with the allowed range. Set "only on app restart" → 2 h in background keeps privacy off; cold start turns it on. |
| FR-64 | While privacy is on: cost, average cost, purchase prices, purchase totals, profit, margin and stock value at cost are hidden in every screen, report, chart, PDF and Excel export; S23/S24 require the PIN. | Automated scan of every screen and export in privacy mode finds none of the seeded cost/profit values. |

### Backup and restore
| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-65 | Backup reminder interval: weekly (7 days) or monthly (30 days), set in S01/S31, **default monthly** (owner's decision 2026-11-29). The app never backs up or uploads by itself and never forces a backup; the interval only decides when the reminder shows (FR-67). A full or a quick backup (FR-70) both count as a backup for the reminder (A23). | Fresh install → S31 shows "monthly". Interval monthly, no action for 35 days → no file created, no network use, banner shown from day 31. Switching to weekly shows the banner from day 8. No screen blocks any work because a backup is overdue. |
| FR-66 | **Full backup** (data + photos): the action **Create full backup and send** (S31 backup card, Home banner sheet) builds a single unencrypted `.zip` with all data and photos (device-only items excluded, SEC-01/SEC-05) and opens the Android share sheet; the owner chooses where it goes (WhatsApp, Telegram, Drive, phone files, …). No cloud service is built in. | The file shared to phone files restores on a clean install with equal record and photo counts. Closing the share sheet without choosing an app → "file not sent; backup not recorded", last backup date unchanged. |
| FR-67 | Home and the S31 backup card always show the date **and kind** (full / quick) of the last backup file that was handed to an app from the share sheet; when the latest backup is a quick one, S31 also shows the date of the last full backup (or "never"). When the last backup of either kind is older than the interval, a banner with **Back up** shows on Home until a backup file is shared; its button offers the same two actions as S31 (full / quick). The banner is a reminder only: it never blocks a screen. The app cannot confirm the destination received it. | Last backup 31 days ago, monthly interval → banner visible; after sharing a quick backup → banner gone, Home shows today's date with "quick", S31 shows the older full-backup date. |
| FR-68 | Restore from a backup file picked with the phone's file picker (no password), from S31 or from first-run setup (FR-71): the app accepts a full or a quick backup, checks the file (SEC-09), shows its date, kind (full / quick) and record counts, warns that current data will be replaced, and replaces all data only after confirmation; all-or-nothing. The current privacy PIN stays (on a fresh install there is none yet; FR-71). | Restore of a full data set → counts match the file; preview names the kind; killing the app during restore leaves the previous data intact; PIN before = PIN after. |
| FR-69 | The app keeps no copies of user backups: the shared `.zip` and its temporary files are removed from app storage once the share sheet closes. Keeping or deleting old backup files is up to the owner in the destination he chose. | After 3 backups, app storage holds no user backup `.zip`; app storage size before and after a backup differs by < 1 MB. |
| FR-70 | **Quick backup** (data only, change #1, 2026-11-29): a second, optional action **Create quick backup and send** next to the full backup (S31 backup card, Home banner sheet) builds an unencrypted `.zip` with all data, including which products/colours have a photo, but **no photo files**, and opens the share sheet like FR-66. The card shows its estimated size from the current data (about 10 MB at expected volume). Neither backup kind is ever required or scheduled; both follow FR-66/FR-69 for sharing, cancel and clean-up. The backup log records the kind (`full` / `data_only`). | On the full data set: quick backup file ≤ 15 MB and contains no image files; restores on a clean install with equal record counts. Share cancelled → nothing recorded. After a share, BACKUP_LOG has a row with kind `data_only`. The size shown before building differs from the real file by ≤ 25 %. |
| FR-71 | **Restore at first run** (change #2, 2026-11-29): step 1 of S01 has a secondary action **بازیابی از نسخهٔ پشتیبان** → phone file picker → preview (backup date, kind, counts of products, orders, customers) → confirm → restore (FR-68). After a successful restore, setup shows only the steps still needed: the 4-digit privacy PIN (always; PIN is never in backups, SEC-01) with the restored auto-lock time preselected, then the app-open lock choice (always asked on a new phone, default on, SEC-10). Shop profile, language, currency and reminder interval come from the file and are not asked again. Setup is complete only when the PIN is set; if the app is closed after the restore and before the PIN, the next start resumes at the PIN step with the restored data kept. | Fresh install → restore a full backup from step 1 → only PIN and app-lock steps shown → Home shows the file's data. Kill the app at the PIN step, reopen → PIN step, data present, no Home access. Invalid file → reason shown, setup stays at step 1. Cancel at preview → back to step 1, nothing stored. |
| FR-72 | Restoring a **quick backup** never loses a photo that is already on the phone: photos on the phone that belong to products and colours in the restored data are kept and shown; photos the restored data refers to but that are not on the phone are marked **absent** (placeholder with "photo not in backup" and an "add photo" action), never shown as an error. Restoring a full backup replaces photos as in FR-68. Mechanics (matching key, clean-up of unreferenced photos) are specified by the architect in ADR-004. | Phone with 100 photos, restore a quick backup of the same shop → the same 100 photos still shown. Fresh install, restore a quick backup → every product with a photo record shows the absent placeholder; adding a photo replaces it. Photo-related counts in the preview say "photos not included". |

## Non-functional — NFR
| ID | Requirement | Acceptance criteria |
|---|---|---|
| NFR-01 | Order entry: an existing customer with 3 items, 1 payment, saved, in ≤ 60 s by the owner after 1 day of use. | Timed test, median of 5 runs ≤ 60 s; ≤ 12 taps excluding typing search text. |
| NFR-02 | Quick sale of 1 scanned item paid in cash in ≤ 15 s from opening S08. | Timed, median of 5 runs. |
| NFR-03 | Every feature, including creating and restoring a backup file, works with no network (airplane mode), with no error message and no loss of data. Delivery of shared files (invoice, backup, Excel) is done by the app the owner picks, which may queue it. | Full screen tour + F1–F9 in airplane mode pass; backup saved to phone files and restored in airplane mode. |
| NFR-04 | Barcode scan to item in cart ≤ 1.5 s at shop lighting (≥ 200 lux) on the reference phone, for labels printed by the chosen printer. | 20 scans, 95th percentile ≤ 1.5 s, ≥ 19 succeed on first try. |
| NFR-05 | Search returns results ≤ 300 ms on the full data set on the reference phone. | 20 queries, 95th percentile ≤ 300 ms. |
| NFR-06 | Cold start to usable Home ≤ 3 s; any screen transition ≤ 500 ms on the full data set. | Measured 10 times on the reference phone. |
| NFR-07 | Reports for a 31-day range compute in ≤ 2 s; close the day in ≤ 1 s, on the full data set. | Timed on the reference phone. |
| NFR-08 | Invoice PDF generated in ≤ 3 s, size ≤ 500 KB, fonts embedded. | 20-line invoice measured. |
| NFR-09 | Printing 20 labels completes in ≤ 60 s once connected (target; confirm with the chosen printer in Phase 3). | Timed with the chosen printer. |
| NFR-10 | Building the full backup file of the full data set (incl. photos) takes ≤ 10 min from tap to the share sheet opening; restoring the same file takes ≤ 10 min from confirmation to Home. A quick backup (FR-70) of the same data set builds in ≤ 2 min and restores in ≤ 3 min. All on the reference phone; upload time in the app the owner picks is not counted. | Measured 3 times each on the reference phone with the full data set; the slowest full run ≤ 10 min, the slowest quick build ≤ 2 min and quick restore ≤ 3 min. |
| NFR-11 | No data loss on app kill, phone restart or battery death: every saved action is durable when the success message shows. | Kill the app 50 times right after save → 50/50 records present. |
| NFR-12 | Stock integrity: cached on-hand/reserved always equal the sum of movements. | Integrity check after a 10,000-operation random test = 0 mismatches. |
| NFR-13 | Money calculations exact in whole Toman; no floating-point rounding drift. | Property test of 10,000 random orders: totals equal integer reference. |
| NFR-14 | Phone layout: usable at 360 × 640 dp to 412 × 915 dp, one hand; tap targets ≥ 44 px; text contrast ≥ 4.5:1. | UI review screenshots at both sizes; automated contrast check. |
| NFR-15 | RTL correctness in Arabic and Persian: no physical-direction styling; numbers, phone numbers, barcodes and order numbers isolated so they never reorder. | `arabic-rtl-ui` checklist passes; screenshot review of every screen in both languages. |
| NFR-16 | App storage ≤ 2 GB on the design-limit data set (`data-model.md`). | Measured after seeding the design limit. |
| NFR-17 | Works on Android 10 and newer. | Smoke test on Android 10 and the newest stable Android. |
| NFR-18 | Works the same inside Iran (with or without VPN) and abroad: no feature depends on a remote service, and the app makes no network requests of its own. | Full screen tour + backup and restore on an Iranian network with VPN, without VPN and in airplane mode give the same results; network capture shows no requests from the app (SEC-07). |

## Hardware peripherals — HW
| ID | Requirement | Acceptance criteria |
|---|---|---|
| HW-01 | Label printer: Bluetooth connection to Android, 40×30 mm labels, barcode printable at a size the phone camera reads (NFR-04), Persian text printable (as image if the printer lacks Persian fonts). Model chosen in Phase 3. | Datasheet cited; sample label passes FR-51. |
| HW-02 | Printer reconnects without re-pairing after being switched off and on. | Power-cycle 5 times → prints each time without opening Settings. |
| HW-03 | Barcode scanning uses the phone's rear camera; no external scanner required in v1. | F2 passes with the camera only. |

## Security — SEC
| ID | Requirement | Acceptance criteria |
|---|---|---|
| SEC-01 | Privacy PIN exactly 4 digits (owner's decision 2026-11-29), stored only as a salted slow hash, never in plain text, and never in backup files in any form (not even hashed). | Entering 3 or 5 digits cannot be saved; 4 digits can. Inspection of app storage shows no plain PIN; a full and a quick backup file contain neither the PIN nor its hash or salt. |
| SEC-02 | Wrong PIN back-off: after 5 failures wait 30 s, doubling per further failure up to 15 min; survives app restart. | Test 10 failures with restart in between. |
| SEC-03 | Privacy mode leaks nothing: hidden values are not rendered (not just visually masked), not present in exports, PDFs, share previews or the app switcher thumbnail. | Accessibility tree and exported files contain no cost/profit values while privacy is on; app switcher screenshot shows masked values. |
| SEC-04 | Forgotten PIN reset requires the phone's screen-lock verification (fingerprint, pattern, PIN or password), then a new PIN (owner's decision 2026-11-29). | Reset without phone credential is impossible; after verification a new PIN is set and the old one no longer works. |
| SEC-05 | Backup files are **not encrypted** and have no password (owner's decision 2026-11-29). They must not contain device-only secrets (PIN hash, salt, lockout state), and the backup screen and share step say, before each backup, that anyone who gets the file can read it. | Backup file opens with a standard zip tool; it contains no PIN hash/salt/lockout state; the "file is not encrypted" line is visible in S31 and on the share step. |
| SEC-06 | The only secrets in the project are the release-signing keystore and its passwords, kept in CI secrets (plus the owner's offline copy); the app has no service credentials or API keys. Nothing secret is in the repository or the app bundle. | Repo and APK secret scan = 0 findings. |
| SEC-07 | No data leaves the phone except files and messages the owner shares himself through the share sheet or WhatsApp. No backup service, analytics, crash reporting or tracking; Android's automatic cloud backup of app data is disabled. | Network capture during a full screen tour, a backup and a restore shows no requests from the app; Android backup tooling reports no app data included. |
| SEC-08 | Local data stays in app-private storage; exported files go only where the owner shares them. | Other apps cannot read app data on a non-rooted phone (checked with a test app). |
| SEC-09 | Restore validates format, version and integrity before replacing any data. | Corrupted and newer-version files are refused with a reason; data untouched. |
| SEC-10 | App-open lock (owner's decisions 2026-11-29): uses the phone's own enrolled biometrics (fingerprint, face where the phone offers it) or its screen lock (pattern, PIN, password); the app stores no fingerprint and has no lock of its own. A switch in S31 (and S01 step 4) turns it on or off; default **on**. When on, the phone's prompt appears at cold start and when the app returns from the background after the privacy auto-lock time (FR-63), before any data is shown. **Any fingerprint or face enrolled on the phone can open the app**, including other people's if they were added to the phone; the owner was informed and accepted this. S31 shows this as a one-line note under the switch. | Lock on: cold start shows the phone's prompt before Home; cancelling it shows no data. Lock off in S31: cold start opens Home directly with privacy on. A second fingerprint enrolled in Android settings opens the app (expected). The note is visible under the S31 switch. |

## Out of scope (matches the brief)
- Never: in-app online payments; customer-facing shop / storefront; multiple branches.
- Later: official accounting / tax filing; automatic import of orders from WhatsApp/Telegram.
- Not in v1 (accepted at the design freeze, 2026-11-29): supplier credit/balances (A13); multi-device sync; staff accounts; automatic sending of messages.
- Not in v1 (owner's decisions 2026-11-29): any cloud backup service or upload; encrypted or password-protected backups; automatic/background backups; forced or blocking backups (reminder only); a backup of photos only.

## Assumptions
As listed in `product-brief.md` (user defaults and analyst A1–A24). A1, A2, A6, A7, A11, A13, A14 were accepted at the design freeze; A15 and A16 are superseded by the owner's decisions of 2026-11-29. Requirements depending most on analyst assumptions still open: FR-43–46 (A3), FR-58 (A4), FR-65/FR-67 (A23: a quick backup also clears the reminder), FR-71 (A24: app-open lock asked again on a new phone).

## Counts
FR 72 · NFR 18 · HW 3 · SEC 10 (total 103).

## Revision 2026-11-29
Aligned with the settled decisions in `PROJECT_STATE.md` (backups unencrypted, no backup password, file via share sheet, no cloud service; freely configurable privacy auto-lock; app-open lock; PIN reset via phone lock; PIN never in backups). IDs unchanged.
- Rewritten: FR-61, FR-63, FR-65, FR-66, FR-67, FR-68, FR-69, NFR-03, NFR-10, NFR-18, SEC-01, SEC-04, SEC-05, SEC-06, SEC-07.
- Added: SEC-10 (app-open lock), which had no requirement before.
- Out of scope and Assumptions sections updated to match `product-brief.md`.

## Revision 2026-11-29 (changes #1, #2)
`/change` #1 (optional data-only quick backup), `/change` #2 (restore from backup at first-run setup), and the owner's decisions on PIN length, reminder default and app-open lock. Existing IDs unchanged.
- Rewritten: FR-42 (last backup kind), FR-61 (4-digit PIN, monthly default, restore entry), FR-65 (default monthly, never forced, both kinds count), FR-66 (named "full backup"), FR-67 (date + kind, last full date, banner offers both kinds, never blocks), FR-68 (accepts either kind, preview shows kind, reachable from S01), NFR-10 (quick backup timings), SEC-01 (exactly 4 digits), SEC-10 (phone's enrolled biometrics / screen lock, on/off, default on, any enrolled fingerprint opens the app).
- Added: FR-70 (quick backup), FR-71 (restore at first run), FR-72 (photo handling when restoring a quick backup).
- Out of scope, Assumptions (A23, A24) and Counts updated.
