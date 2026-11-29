# Code review — Phase 5 build (`git diff main...phase5/build`, `app/`)

Reviewer: code-reviewer · Date: 2026-11-29 · Branch head reviewed: `340e32a`
Scope: everything under `app/` changed since `main` (excluding `app/android/app/build` and generated assets), plus the code it calls (`@capacitor-community/sqlite` 8.1.1 Android sources in `node_modules`, `sqlcipher-android` `DatabaseUtils` / `SQLiteSession` sources).

## Summary

| Severity | Count |
|---|---|
| BLOCKER | 2 |
| MAJOR | 8 |
| MINOR | 21 |

Executed in this session (read-only, nothing committed):
- `npx vitest run` → 12 files, **119/119 passed**.
- `npx tsc --noEmit` → committed code is clean; the only errors come from the **untracked** `app/tests/e2e/*` (another agent's work in progress: `@playwright/test` is not in `devDependencies`). CI will fail on `tsc` once those files are committed unless Playwright is added or `tests/e2e` is excluded from `tsconfig`.
- `npm run lint` → 0 errors, 1 warning (in the untracked e2e file); font check passes.
- `npm run build` / `pio` not run (no firmware in this project; build is the frontend's gate).

Checked and found correct (no finding):
- **Static export**: `output: "export"`, `trailingSlash`, `images.unoptimized`; no dynamic segments, server actions, `next/headers` or route handlers; detail routes use query params.
- **Plugin registration**: `MainActivity` registers `WindowSecurity`, `PdfPrinter`, `FilePicker` before `super.onCreate()` (correct for Capacitor 8); npm plugins (`sqlite`, `filesystem`, `share`, `app`, `biometric-auth`, `barcode-scanning`) are in `capacitor.plugins.json`. `setRecentsScreenshotEnabled(false)` on API 33+ matches ADR-008 option C.
- **`execute()`/`run()` auto-transaction**: the driver always passes `transaction: false`. In the plugin, `Database.execute` and `Database.runSQL` call `beginTransaction()` only `if (transaction)` (Database.java:411, :622), so they do **not** clash with the driver's `beginTransaction` (which would throw "Already in transaction"). `query()` never opens a transaction. All plugin methods run on Capacitor's single plugin thread, so the SQLite session transaction is thread-consistent. **But nested `SAVEPOINT` rollback is broken on Android, see MAJOR-1.**
- Money: integer-only columns, `assertInt` (safe integers) on every input, largest-remainder proration, cumulative-rounding return refunds, per-variant weighted average in whole Toman with `max(on_hand,0)`; `checkStockIntegrity` / `checkOrderIntegrity` and the property tests hold. Report aggregates (`figures`, `debtOutstanding`) are done in SQL on indexed columns.
- Restore: all-or-nothing in one transaction; column names validated against `pragma_table_info` (no SQL injection from the file); `device_local` survives; restore marker + idempotent orphan cleanup after commit.
- Invoice HTML for the PDF is React-rendered `outerHTML` (text escaped); the offscreen WebView blocks network loads.

### Data-layer gaps reported by the frontend — verdict

| Gap | Wrong numbers for a real shop? | Finding |
|---|---|---|
| Customer screen built from the last 20 orders | **Yes** for any regular customer with > 20 orders: installments, the payment button, the reminder target and the payment history ignore older orders while the debt figure includes them | MAJOR-6 |
| "Overdue" customer filter applied to the first page client-side | **Yes**: with ~500 customers it shows "no customer found" while overdue customers exist | MAJOR-7 |
| Debt total from ≤ 1,000 debtors | No at ~500 customers; silently short only above 1,000 debtors (design limit 5,000) | MINOR-1 |
| Expenses month total from ≤ 1,000 rows | No (a boutique does not record 1,000 expenses a month); unbounded scan and no truncation marker | MINOR-2 |
| Supplier detail total from ≤ 500 purchases; supplier list unpaged (N+1) | No (≈ 50 purchases/year per supplier; tens of suppliers) | MINOR-3 |

---

## BLOCKER

### BLOCKER-1 — Privacy PIN bypass on the phone through the demo panel
- **File:** `app/app/more/page.tsx:57`, `app/components/Shell.tsx:40` (also `:27-48`)
- **What is wrong:** The "demo" button on More is rendered on the native build too (only the banner is hidden by CSS, `globals.css:143`). The demo panel has a switch `onChange={(v) => setPrivacy(!v)}` that turns privacy mode **off without the PIN**.
- **Failure scenario:** A staff member holding the unlocked phone opens More → demo → flips "privacy" → purchase prices, average cost, profit and stock value are shown. FR-62 ("turning it off needs the PIN"), SEC-03 and the owner's whole reason for the PIN are defeated in two taps.
- **Fix:** Render the demo entry and `DemoPanel` only when `!useIsNativeData()` (or behind `NEXT_PUBLIC_ENABLE_DEMO`). Make the session API unable to turn privacy off without the PIN: expose `lockPrivacy()` and keep `setPrivacyState(false)` reachable only from the PIN-success callback. Add an e2e test: on a native-flagged build, More has no demo entry.
- **Owner:** frontend-developer

### BLOCKER-2 — First-run setup can be re-run on a configured phone: new PIN without the old one, app lock off without the phone prompt, restore without the "will be replaced" warning
- **File:** `app/app/more/page.tsx:55` (link to `/setup`), `app/components/Providers.tsx:59-63` (no redirect away from `/setup` when the route is `home`), `app/components/screens/SetupScreen.tsx:19-25, 69-79, 200`
- **What is wrong:** `SetupScreen` never checks `setup_complete`. On a set-up phone it runs the full 5-step flow and `finish()` calls `deviceLocal.setPin()` and `setAppLock(appLock)` directly; step 1 also offers `RestoreSheet replacing={false}`.
- **Failure scenario:** Anyone with the unlocked app: More → "first run" → sets a new 4-digit PIN (SEC-04: "reset without phone credential is impossible") and turns the app-open lock off (ADR-008: turning it off needs a successful prompt) → then turns privacy off with the new PIN. Or picks an old backup from S01 and replaces all current data with no "current data will be replaced" warning (FR-68, FR-71: S01 restore only while `setup_complete = false` and tables are empty).
- **Fix:** (1) `Startup`: when `startupRoute()` is `home`, redirect `/setup` to `/`. (2) Remove the "first run" link from More on native (keep it on the web preview if wanted). (3) Data layer, never trust the UI: add `deviceLocal.completeSetup({ pin, appLock, settings })` that runs in **one** transaction and throws `already_set_up` when `setup_complete = 1`; `setPin` from outside setup only through `resetPinAfterDeviceAuth` / change-PIN with the old PIN. (4) `RestoreSheet` with `replacing={false}` must refuse when `hasBusinessData`.
- **Owner:** frontend-developer (routing, UI), backend-developer (repository guard)

---

## MAJOR

### MAJOR-1 — Native driver: `ROLLBACK TO <savepoint>` ends the whole outer transaction on Android
- **File:** `app/lib/native/sqlite-driver.ts:65-78` (nested `transaction`), `:94-103`
- **What is wrong:** `rawExec("ROLLBACK TO sp_n")` goes `execute()` → `Database.execute` → `_db.execSQL()` (plugin `Database.java:420`). sqlcipher-android classifies SQL by its first three letters (`DatabaseUtils.getSqlStatementType`: `"ROL"` → `STATEMENT_ABORT`) and `SQLiteSession.executeSpecial` handles `STATEMENT_ABORT` as `endTransaction()`: the session pops the plugin's transaction and, since it was never marked successful, issues a full `ROLLBACK`. The following `RELEASE sp_n` fails (swallowed). The driver contract (`driver.ts:9-11`) promises SAVEPOINT nesting; sql.js implements it correctly, so the 119 tests cannot see this.
- **Failure scenario:** Today the only nested path is restore → `migrate()`, and its error propagates, so the data is still rolled back. But any code that catches a nested failure and continues (the documented contract allows it) runs its remaining statements in **autocommit**, outside any transaction; `commitTransaction` then throws "No transaction active" after those writes are already durable: a half-written sale (movements without the variant cache, or the reverse), breaking NFR-12 and NFR-11 on the device only.
- **Fix:** Give both drivers the same, achievable semantics: a nested `transaction` failure **poisons** the outer transaction (no partial rollback). Implement as: nested call runs `fn` without SQL savepoints; on error set `failed = true`, and every later statement on that `tx` throws until the outer `transaction` rolls back; update `SqlJsTx` identically and the `driver.ts` contract text. (If real partial rollback is ever needed, issue it so the classifier does not see `ROL` — e.g. a leading `/* sp */` comment — and prove it on a device first.) Add a device test to the ADR-009 real-device list: nested failure caught → outer commit must fail and leave no rows.
- **Owner:** mobile-developer (driver), backend-developer (sql.js driver + contract)

### MAJOR-2 — Full backup and restore are built in WebView memory; at the expected volume they cannot complete (ADR-004 deviation)
- **File:** `app/lib/db/backup.ts:87-129` (whole zip via `zipSync`, all photos read into memory, inside one DB transaction), `:146-214` (`unzipSync` of the whole file, every row of every table parsed into arrays), `app/lib/native/backup-files.ts:21-47` (`bytesToBase64` of the whole zip over the bridge; acknowledged in the comment at :18-19), `:53-65` (`Filesystem.readFile` of the whole picked file as base64), `app/components/BackupSheets.tsx` (bytes kept in state, then `restoreBackup` validates/unzips a second time)
- **What is wrong:** ADR-004 specifies native `zip()`/`pick()` that stream to and from a staging directory, a free-space check, and "big bytes never cross the bridge". None of that exists; there is no `BackupArchivePlugin`.
- **Failure scenario:** Expected volume (2,000 photos, ≈ 310–610 MB full file): building needs the zip bytes + a ~0.4–0.8 GB base64 string + its bridge copy → the WebView renderer is killed (OOM) on a mid-range phone; the owner can never make a full backup (FR-66) or restore one on a new phone (FR-68/71); NFR-10 fails. While a backup builds, the `EXCLUSIVE` transaction blocks every other read, so the whole UI freezes. A quick restore at the design limit (≈ 1.4 M rows) also holds all rows as JS objects.
- **Fix:** Implement ADR-004 as written: TS exports NDJSON parts (5,000-row pages) into `Data/backup-staging/` with `Filesystem.appendFile`; native `BackupArchivePlugin.zip({ includePhotos })` streams staging + `photos/` into the zip with per-entry SHA-256 and writes the manifest last; `freeSpace()` before both; restore: native `pick()` copies, unzips and verifies into `Data/restore-staging/`, TS reads one NDJSON part at a time and inserts it inside the restore transaction. Until it exists, disable "full backup" above a measured size with a clear Persian message rather than crashing.
- **Owner:** mobile-developer (native plugin), backend-developer (`backup.ts` streaming)

### MAJOR-3 — Installments are never reconciled with returns or order edits: phantom debts that cannot be cleared
- **File:** `app/lib/db/repositories/returns.ts:77-131` (`recordReturn` never touches `installment`), `app/lib/db/repositories/orders.ts:184-234` (`updateOrder`), `:342-348` (`dueInstallments`), `app/lib/db/repositories/reports.ts:129` (Home aggregates), `orders.ts:117-136` (`setInstallments` requires sum = remaining and ≥ 1 row)
- **What is wrong:** Due/overdue lists and Home totals read `installment.amount - paid_amount` only, never the order's remaining balance.
- **Failure scenario:** Credit sale 1,200,000, plan 3 × 400,000. The customer returns an item worth 400,000 → remaining 800,000. She pays 800,000 → #1 and #2 paid, order `paid`. Installment #3 (400,000) stays unpaid forever: it shows as overdue on Home and S20, in the customer screen, and the WhatsApp reminder asks her for 400,000 she does not owe. A payment is refused (`payment_exceeds_balance`, remaining 0) and the plan cannot be replaced (sum must equal 0 with ≥ 1 installment). Same drift after an exchange that adds items, or editing a `new` order that already has a plan.
- **Fix:** In the same transaction as every write that changes `total`, `returned` or `paid` downward (return, exchange, `updateOrder`, voiding a refund), rebalance the plan: cap the unpaid tail so Σ(amount − paid) = remaining (reduce/remove from the newest installment backwards; raise the last one when the remaining grows). Also filter the due queries with `o.total - o.returned - o.paid > 0` and allow `setInstallments(n, [])` when remaining is 0. Add tests for return/exchange/edit with a plan.
- **Owner:** backend-developer

### MAJOR-4 — FR-16 drafts are not implemented: an unsaved order is lost on app kill
- **File:** `app/components/OrderForm.tsx:37-45` (entry kept only in React state), `app/components/screens/QuickSaleScreen.tsx`, dead `app/lib/db/repositories/settings.ts:91-100` (`saveDraft`/`getDraft`/`clearDraft` have no callers)
- **What is wrong:** `docs/screens.md` S05 requires a `draft` state ("پیش‌نویس ناتمام دارید: ۲ کالا" with continue / start fresh) and FR-16's acceptance test is "leave S05 with 2 lines, kill the app, reopen → draft offered".
- **Failure scenario:** The owner is typing a WhatsApp order, switches to WhatsApp to check a size, Android kills the app in the background → the order is gone. This hits the project's first success measure ("every WhatsApp/Telegram order recorded, none lost").
- **Fix:** Debounced (≈ 500 ms) `repo.settings.saveDraft("order-new", {customerId, source, lines, fees, notes})` called **directly on the repo** (not through `useRun`, so it does not bump the version); `getDraft` on mount → banner; `clearDraft` in the same transaction as `createOrder` (add an optional `draftKey` to `createOrder`). Same for quick sale.
- **Owner:** frontend-developer (screens), backend-developer (`createOrder` draft clear)

### MAJOR-5 — FR-63: privacy does not turn on when the phone locks
- **File:** `app/components/Providers.tsx:81-102`, `app/android/app/src/main/java/com/ahmedalefan/boutique/MainActivity.java` (no pause handling)
- **What is wrong:** Only "time away ≥ auto-lock minutes" turns privacy on. FR-63 ("It also turns on when the phone locks, except with 'only on app restart'") and ADR-008 ("a native check in MainActivity on pause: screen not interactive / keyguard locked") are not implemented.
- **Failure scenario:** Auto-lock 15 min. The owner unhides profit, presses the power button and leaves the phone on the counter; 5 minutes later he unlocks it in front of a staff member → profit and costs are on screen.
- **Fix:** In `MainActivity.onPause`/`onStop` record `!PowerManager.isInteractive() || KeyguardManager.isKeyguardLocked()` and expose it (e.g. `WindowSecurity.consumeLockedWhileAway()`); on `appStateChange(isActive)` set privacy on when it is true and the setting is not "restart". Device test on Android 10 and the newest Android.
- **Owner:** mobile-developer (native), frontend-developer (`AppLifecycle`)

### MAJOR-6 — Customer detail (S19) uses only the newest 20 orders
- **File:** `app/components/screens/CustomerScreen.tsx:24-29, 56-70`
- **What is wrong:** Installments, the oldest unpaid installment (reminder target), `debtOrder` (pay button) and the payment list are derived from `listOrders({ customerId, limit: 20 })` + 20 × `getOrder`; the debt figure comes from SQL over all orders. FR-27: "Customer detail shows orders, payments, balance owed, store credit and installments".
- **Failure scenario:** A regular customer with 25 orders still owes on order #3 (3 installments). The card shows debt 1,200,000 but "قسطی ندارد"; the primary button is "سفارش جدید" instead of "ثبت پرداخت"; the reminder cannot be prepared. The two numbers on one screen contradict each other. Each view also costs ≈ 120 bridge queries and re-runs after every write.
- **Fix:** Repository functions: `customerOpenOrders(id)` (delivered, remaining > 0, unbounded — few rows), `customerInstallments(id)` (unpaid, joined in SQL), `customerPayments(id, before, limit)` keyset-paged, and a paged order list with "show more". The screen derives nothing from a capped list.
- **Owner:** backend-developer (queries), frontend-developer (screen)

### MAJOR-7 — "Overdue" customer filter is applied client-side to the loaded page
- **File:** `app/components/screens/CustomersScreen.tsx:30-38, 57-62`
- **What is wrong:** With filter `overdue`, `usePaged` loads all customers 40 at a time sorted by name, then `items.filter(late.has)`.
- **Failure scenario:** 500 customers, 6 overdue, none among the first 40 by name → "مشتری‌ای پیدا نشد" is shown although 6 customers are overdue; the filter sheet shows "0 results". Owners chasing late payers miss them.
- **Fix:** `listCustomers({ overdueOnly: true, today })` with `EXISTS (SELECT 1 FROM installment i JOIN orders o … WHERE o.customer_id = c.id AND o.status = 'delivered' AND i.paid_amount < i.amount AND i.due_date < ?)` (index `idx_installment_due` / `idx_orders_customer`), paged like the others; counts from SQL.
- **Owner:** backend-developer, frontend-developer

### MAJOR-8 — Banned pattern (ui-quality §3): generic button label "ارسال"
- **File:** `app/components/screens/ImportExportScreen.tsx:358`
- **What is wrong:** Every exported dataset row gets a small button labelled only "ارسال" (send); the skill requires buttons to name action and object, and screen readers read a list of identical "ارسال" buttons.
- **Failure scenario:** After exporting products and orders, a TalkBack user hears "ارسال, button" twice with no way to tell which file is sent.
- **Fix:** `tr("ارسال فایل {label}", { label: d.label })` (or keep the short visual label and set `aria-label` with the dataset name).
- **Owner:** frontend-developer

---

## MINOR

### MINOR-1 — Customer debt total from a 1,000-row list
- **File:** `app/components/screens/CustomersScreen.tsx:33-35`
- **Wrong:** `listCustomers({ debtOnly, limit: 1000 })` then sums in JS; per-row correlated subqueries for every customer.
- **Scenario:** Above 1,000 debtors (design limit 5,000 customers) the header total and count are silently short. Not reached at ~500 customers.
- **Fix:** One aggregate in `parties`: `SELECT COUNT(DISTINCT customer_id), COALESCE(SUM(MAX(0, total - returned - paid)), 0) FROM orders WHERE status = 'delivered' AND customer_id IS NOT NULL AND total - returned - paid > 0`.
- **Owner:** backend-developer, frontend-developer

### MINOR-2 — Expenses screen: client-side month total, unindexed filter, wasteful query, dead code
- **File:** `app/components/screens/ExpensesScreen.tsx:26-28, 58-68`; `app/lib/db/repositories/expenses.ts:49-58`
- **Wrong:** Total and per-category sums from ≤ 1,000 rows (no truncation marker); `expense_date` has no index (only `business_date`) → full scan; `dayClosed` is obtained by running the whole `homeSummary()`; `const inPeriod = all; … void inPeriod` is dead. The screen groups by `expense_date` and drops voided rows entirely, while close-the-day books by `business_date` and books voids on the void day, so a backdated or voided expense gives different numbers on the two screens without explanation.
- **Scenario:** Not wrong for a real boutique (well under 1,000/month); slower than needed; confusing mismatch after a backdated expense on a closed day.
- **Fix:** `expensesSummary(from, to)` with `SUM … GROUP BY category` in SQL; index `expense(expense_date)` in a new migration; `reports.isDayClosed(date)`; remove the dead lines; one-line hint when `business_date ≠ expense_date`.
- **Owner:** backend-developer, frontend-developer

### MINOR-3 — Supplier totals from ≤ 500 purchases; supplier list N+1
- **File:** `app/components/screens/SupplierScreen.tsx:19-22`, `app/components/screens/SuppliersScreen.tsx:22-25`
- **Wrong:** Total spend and piece count summed from a capped list; one extra query per supplier for the last purchase date.
- **Scenario:** Correct for any realistic shop (≈ 50 purchases/year/supplier, tens of suppliers).
- **Fix:** `purchases.supplierTotals(id)` and `MAX(business_date)` in the list query (`LEFT JOIN … GROUP BY`).
- **Owner:** backend-developer

### MINOR-4 — `usePaged.loadMore` is not guarded against a concurrent refresh
- **File:** `app/lib/data/provider.tsx:144-157`
- **Wrong:** The load-more result is appended whenever `s.sig === sig`; it ignores a version refresh that replaced the list meanwhile, and `loaded.current.count += …` runs even after `sig` changed.
- **Scenario:** Owner scrolls the orders list ("نمایش بیشتر") while a delivery from a sheet commits → the refreshed list plus the stale page → duplicated rows and React key collisions.
- **Fix:** Keep a request token (`sig` + `version`) in a ref; drop results whose token is stale; reset `more` when `sig` changes.
- **Owner:** frontend-developer

### MINOR-5 — Reads routed through `useRun` bump the global version
- **File:** `app/components/OrderForm.tsx:82`, `app/components/screens/QuickSaleScreen.tsx:61`
- **Wrong:** `run((x) => x.catalog.findByBarcode(code))` marks a read as a write.
- **Scenario:** Every barcode scan re-runs every mounted query (Home caches, pickers) — needless bridge traffic during a fast checkout.
- **Fix:** Call `repo.catalog.findByBarcode` directly (as `PurchaseScreen.tsx:86` does).
- **Owner:** frontend-developer

### MINOR-6 — Restore compares row counts after running the newer migrations
- **File:** `app/lib/db/backup.ts:265-282`
- **Wrong:** `backupCounts(tx)` vs `manifest.counts` runs after `migrate()` K+1..N.
- **Scenario:** The first future migration that inserts or deletes rows (default expense categories, a data transform) makes every older backup fail with `backup_count_mismatch` — the protected contract "old backups must stay restorable" breaks.
- **Fix:** Check counts right after `insertRows` (before the post-migrations), then migrate, then FK and stock checks. Add a test with a fake migration 2 that inserts a row.
- **Owner:** backend-developer

### MINOR-7 — ADR-003 pre-migration snapshot and the "data unchanged / Export backup" screen are missing
- **File:** `app/lib/db/open.ts:18`, `app/components/Providers.tsx:16-37`
- **Wrong:** `prepareDatabase` migrates without a data-only snapshot; a failed migration, `schema_too_new` (older APK installed) or `migration_edited` lands on a generic error with the raw English message and only "retry".
- **Scenario:** Latent with one migration; with 0002 a failing migration leaves the owner with no way to export his data, and a downgrade gives no "install the newer APK" guidance.
- **Fix:** Before `migrate` when `currentVersion < latest` and business data exists: build a data-only snapshot (keep last 2). DataGate: map `schema_too_new` / migration errors to Persian text and offer **Export quick backup** (raw read-only export does not need the new schema).
- **Owner:** backend-developer, frontend-developer

### MINOR-8 — A dangling native transaction survives a WebView reload
- **File:** `app/lib/native/sqlite-driver.ts:137-147`
- **Wrong:** On "connection already exists" the old native connection is reused; if the JS side died inside `transaction()`, the session transaction is still open.
- **Scenario:** After a WebView reload every `beginTransaction` fails "Already in transaction" and autocommit writes join the dangling transaction, which is never committed → lost on the next kill.
- **Fix:** After `open`, `if ((await isTransactionActive()).result) await rollbackTransaction()`, and log it.
- **Owner:** mobile-developer

### MINOR-9 — Plugin rewrites SQL it is given
- **File:** plugin `Database.java:910-958` (`deleteSQL`), `UtilsSQLite.java:44-73` (`getStatementsArray`); affects `app/lib/native/sqlite-driver.ts:41-52` and `app/lib/db/migrations/0001_initial.sql:4`
- **Wrong:** (a) Every `DELETE … WHERE` first scans the columns of every table (cost on `setInstallments`, `updateOrder`, draft and log rotation) and becomes `UPDATE … SET sql_deleted = 1` if any table ever has both `last_modified` and `sql_deleted` columns. (b) `execute()` cuts everything after `--` on every line, including inside string literals, and splits on `;\n`.
- **Scenario:** A future migration with a `'--'` default, or a sync-style column pair, silently changes behaviour on the phone only.
- **Fix:** Extend the migration header rule to "no `--` inside literals" and forbid the column names `last_modified`/`sql_deleted` (CI grep); keep DELETEs rare.
- **Owner:** backend-developer

### MINOR-10 — `verifyPin` is not atomic
- **File:** `app/lib/db/repositories/deviceLocal.ts:49-67`
- **Wrong:** Read lockout → write failures+1 → compare → write lock are separate statements outside a transaction.
- **Scenario:** Two overlapping verifications read the same counter, so attempts are under-counted and the lock check can be passed concurrently (SEC-02). Security-auditor to judge severity.
- **Fix:** Derive the PBKDF2 hash first, then read-check-update in one `inTx`.
- **Owner:** backend-developer

### MINOR-11 — Low stock excludes sold-out variants (FR-08 text)
- **File:** `app/lib/db/repositories/stock.ts:43`
- **Wrong:** `v.on_hand > 0 AND available <= threshold`; FR-08 says available ≤ threshold. A variant sold out by sales disappears from S16 and the Home count, while one fully reserved stays.
- **Scenario:** The best seller sells its last unit → it leaves the low-stock list instead of being the most urgent item.
- **Fix:** Confirm with the orchestrator whether the prototype rule supersedes FR-08; otherwise drop `on_hand > 0` or add a sold-out count to Home.
- **Owner:** backend-developer (after orchestrator decision)

### MINOR-12 — Multi-step writes split across transactions
- **File:** `app/components/screens/SetupScreen.tsx:72-79`; `app/components/screens/CustomersScreen.tsx:121-125`; `app/lib/db/repositories/stock.ts:18-24` (`setCountedStock` reads `on_hand` outside the adjustment transaction)
- **Wrong:** Setup finish = 4 transactions; new customer = `addCustomer` + `updateCustomer` (while `addCustomer` already accepts `extra.city`); counted stock computes the delta from a read outside the transaction.
- **Scenario:** A kill between steps leaves PIN set but setup incomplete; a sale between the read and the adjustment makes the count wrong by that sale.
- **Fix:** One repository call per user action (`completeSetup`, `addCustomer(name, phone, { city })`, read `on_hand` inside `adjustStock`'s transaction).
- **Owner:** backend-developer, frontend-developer

### MINOR-13 — `PdfPrintHelper` / `PdfPrinterPlugin` lifecycle
- **File:** `app/android/app/src/main/java/android/print/PdfPrintHelper.java:64-85`; `.../plugins/PdfPrinterPlugin.java:76-91`
- **Wrong:** `adapter.onFinish()` is not called on layout failure/cancel or write failure/cancel; the 10 s timeout destroys the WebView without cancelling the `CancellationSignal` while `onWrite` may still be running; concurrent renders of the same invoice share one output file.
- **Scenario:** A slow first render (fonts) times out mid-write → possible native crash or a truncated PDF shared to the customer.
- **Fix:** Call `onFinish()` on every terminal path; `signal.cancel()` before `destroy()`; write to a unique temp file and rename on success.
- **Owner:** mobile-developer

### MINOR-14 — `FilePickerPlugin` threading, space and cleanup
- **File:** `.../plugins/FilePickerPlugin.java:54-87`; `app/lib/native/backup-files.ts:55-64`
- **Wrong:** The copy runs on the shared plugin thread (`getBridge().execute`), blocking every other plugin call, SQLite included; no free-space check; a failed copy leaves `picked.bin` because JS calls `clear()` only after a successful pick; staging is in `cacheDir` (OS may purge) instead of ADR-004's `Data/restore-staging/`.
- **Scenario:** Picking a 500 MB file freezes all reads for the copy; low storage leaves a half file in cache.
- **Fix:** Own executor; `getUsableSpace()` check with the size from `OpenableColumns.SIZE`; delete the partial file on error; `clear()` in a `finally` around `pick()`.
- **Owner:** mobile-developer

### MINOR-15 — Dead code and an import validation gap
- **File:** `app/lib/data/orders.ts` (no importers; duplicates money rules from the domain), `app/lib/db/repositories/settings.ts:84-89` (`logApp` never called, so `app_log` is never written although ADR-001 relies on it for diagnostics), `app/components/screens/ImportExportScreen.tsx:110, 117`
- **Wrong:** Dead duplicated logic; Excel import accepts a decimal price in the preview and then the whole import aborts at the repository (`not_integer`).
- **Fix:** Delete `lib/data/orders.ts`; log open/migrate/backup/restore outcomes through `logApp`; validate `Number.isSafeInteger(price)` in the preview row.
- **Owner:** frontend-developer, backend-developer

### MINOR-16 — `prorate` loses exactness above 2^53
- **File:** `app/lib/domain/pricing.ts:31`
- **Wrong:** `(amount * w) / total` in floating point.
- **Scenario:** Extra costs 10,000,000 over a 1,000,000,000-Toman wholesale line → product 1e16 > 2^53; floors can sum to `amount + 1`, `left` goes negative and shares no longer sum exactly (NFR-13).
- **Fix:** Integer arithmetic: `q = Math.floor(amount / total)`, work with remainders, or `BigInt` for the product; add a property test with large values.
- **Owner:** backend-developer

### MINOR-17 — FR-70 size estimate and FR-72 notice missing
- **File:** `app/app/settings/page.tsx:92, 193`; `app/components/BackupSheets.tsx`
- **Wrong:** The backup card shows the size only after a backup; FR-70/ADR-004 require "≈ N MB" for each kind before tapping. After a quick restore there is no one-time "N products have no photo on this phone" notice (`RestoreResult.absentPhotos` is computed but unused).
- **Fix:** `backupCounts()` × bytes-per-row constants + `photos.list()` sizes; show `absentPhotos` in the post-restore toast/notice.
- **Owner:** frontend-developer

### MINOR-18 — ADR-004 text does not describe what the code writes
- **File:** `docs/adr/004-backup-restore-format.md` vs `app/lib/db/backup.ts:118, 269`
- **Wrong:** The code writes thumbnail entries `photos/<photo_id>_t.jpg`, not in the documented layout; on a full restore photos already on disk but not in the archive are kept as present, whereas the ADR says `absent = true` for ids not in the archive.
- **Scenario:** The format is frozen at the first release; an undocumented entry type becomes a compatibility trap for a future reader.
- **Fix:** Amend ADR-004 (before release, still `format_version` 1) to list thumbnails and the full-restore rule actually implemented (or change the code to the ADR).
- **Owner:** system-architect

### MINOR-19 — Authentication fallbacks are too permissive
- **File:** `app/lib/native/biometric.ts:73-77`; `app/app/settings/page.tsx:75`; `app/lib/session.tsx:90, 94`
- **Wrong:** `biometryNotEnrolled` / `biometryNotAvailable` thrown by `authenticate()` are mapped to `no-device-lock`, and Settings accepts `no-device-lock` as permission to turn the app lock off; `?lock=off` and `?privacy=off` are honoured on the native build.
- **Scenario:** On a phone with a screen lock but no enrolled fingerprint, if the plugin throws instead of showing the credential prompt, the lock turns off with no prompt.
- **Fix:** Return `no-device-lock` only when `checkBiometry().deviceIsSecure === false`; ignore the test query parameters when `isNative()`. Security-auditor to confirm.
- **Owner:** mobile-developer, frontend-developer

### MINOR-20 — Home "today" ignores sales made after closing the day
- **File:** `app/lib/db/repositories/reports.ts:125-139` (uses `tehranDate(now)`), `app/lib/db/repositories/shared.ts:29-32` (writes use `businessDate(now, lastClosed)`)
- **Wrong:** After the owner closes today at 20:00, later sales are booked on tomorrow's business date (FR-46), but Home keeps showing today's closed figures.
- **Scenario:** A sale at 21:00 does not appear anywhere on Home until midnight; the owner thinks it was not saved. (The Expenses screen explains this; Home and Quick sale do not.)
- **Fix:** Home shows the current open business date (`businessDate(now, lastClosed)`) with a one-line hint "حساب امروز بسته شده؛ فروش‌های جدید در حساب فردا".
- **Owner:** backend-developer, frontend-developer

### MINOR-21 — The first close-the-day always starts from opening cash 0
- **File:** `app/components/screens/CloseDayScreen.tsx:15-21, 57-60`; `app/lib/db/repositories/reports.ts:95`
- **Wrong:** `closeDay`/`previewClose` accept `openingCash`, but the screen never asks for it when there is no previous close.
- **Scenario:** First day with 2,000,000 already in the drawer → "اضافی ۲٬۰۰۰٬۰۰۰" and a forced note.
- **Fix:** When `listDayCloses` is empty, show an "opening cash" field and pass it.
- **Owner:** frontend-developer

---

## Notes for the orchestrator

- Skills: `mcu-reference`, `platformio-project` and `ota-rollback` do not apply (no firmware in this project); the embedded checklist of the review brief was skipped for that reason.
- Skill gap (`android-capacitor`): it should record that `@capacitor-community/sqlite` on Android runs SQL through sqlcipher-android's `SQLiteSession`, which treats statements starting with `BEGIN`/`COMMIT`/`END`/`ROLLBACK` (including `ROLLBACK TO`) as session transaction commands (MAJOR-1), and that `execute()` strips `--` per line and rewrites `DELETE` when `sql_deleted`/`last_modified` columns exist (MINOR-9).
- Skill gap (`ui-quality` §3): the banned generic labels are listed in Arabic only; add the Persian ones ("ارسال"، "تأیید"، "باشه"، "بله") for Persian projects.
- The review brief refers to `docs/ux.md`; this project has `docs/screens.md` in that role (used here).
- Untracked `app/tests/e2e/*` (in progress elsewhere) needs `@playwright/test` in `devDependencies` or an exclude in `tsconfig`, or CI `tsc` fails.
