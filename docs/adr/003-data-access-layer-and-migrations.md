# ADR-003 — Data access layer, transactions, migrations, money and time

Status: Proposed · Date: 2026-11-29

## Context
Screens in the approved prototype call hooks and actions from `app/lib/data/*` (`useData()`, `useActions()`), backed by an in-memory store (`store.tsx`) whose header already says Phase 5 replaces its body. Business rules partly live in `lib/data/orders.ts`. The data model (`docs/data-model.md`) fixes: integer Toman, UTC instants, Tehran business day, nothing deleted, stock = sum of movements with cached totals.

Prototype deviations found: weighted average cost is per **product** and rounded to 10,000 Toman (FR-07 requires per variant, whole Toman); movements are partly derived instead of stored; dates are Solar strings; ids embed size/colour.

## Options considered
| Option | For | Against |
|---|---|---|
| A. ORM / query builder (Drizzle, Kysely) over the driver | Typed queries, migration tooling | Another dependency and its own driver adapters for the Capacitor bridge (sqlite-proxy style, UNVERIFIED for Capacitor 8); migration tooling assumes Node file access, which a static export does not have |
| **B. Hand-written SQL in a thin repository layer + pure domain module** | No extra runtime; SQL is visible and testable on both drivers; migrations are plain strings bundled into the app | More boilerplate; types maintained by hand |
| C. Keep a JS in-memory model and persist snapshots | Minimal change to the prototype | Fails at 100,000 orders; snapshot writes are not atomic per action |

## Decision
**B.** Three layers:

1. **`app/lib/domain/`** — pure functions, no I/O: `money` (parse any digit system → integer, format), `pricing` (effective price), `orderTotals`, `prorateInvoiceDiscount` (largest-remainder so shares sum exactly), `allocate` (installments, oldest first), `weightedAverage` (data-model formula, per variant, `Math.round` to whole Toman, `max(on_hand,0)` rule), `spreadExtraCosts`, `closeDay` (A14), `tehranDate(instant)`, `normaliseSearch` (digits, ی/ي, ک/ك, ZWNJ).
2. **`app/lib/repo/`** — one exported function per user action. Each opens **one transaction**, reads what it needs, validates again (never trust the UI), writes all rows, and commits. Examples: `createOrder`, `updateOrder` (reservation diff), `deliverOrder`, `cancelOrder`, `saveQuickSale`, `recordPayment`, `voidPayment`, `setInstallments`, `recordReturn`, `receivePurchase`, `purchaseReturn`, `adjustStock`, `saveProduct`, `archive*`, `addExpense`, `voidExpense`, `closeDay`, `importProducts`, `exportNdjson`, `importNdjson`.
3. **`app/lib/data/`** — React facade kept for screens: per-screen query hooks (`useHomeSummary`, `useOrders(filter, cursor)`, `useOrder(n)`, `useProduct(id)`, `useCustomer(id)`, `useDueInstallments`, `useDayFigures(date)` …) and the same action names. After a commit the repo emits `changed(tables[])`; hooks subscribed to those tables re-query. No global snapshot of all data.

### Rules
- **Stock**: every change inserts a `stock_movement` (types per data model) and updates `variant.on_hand` / `variant.reserved` in the same transaction. `checkStockIntegrity()` = `SELECT … WHERE on_hand <> SUM(qty_on_hand_delta) OR reserved <> SUM(qty_reserved_delta)`; must return 0 rows (NFR-12). Run in tests, after restore and after each migration.
- **Cost snapshot**: `order_line.unit_cost` = `variant.avg_cost` at the moment the sale counts (quick sale save / delivery); returns reverse at that stored cost (FR-36).
- **Money**: `INTEGER` columns, whole Toman (A5). JS `number` is exact up to 2^53 (≈ 9 × 10^15 Toman), far above any total. Percent discounts → `Math.round(amount × pct / 100)` once, stored as Toman. No floats are stored. Rial = display only (× 10).
- **Time**: instants as `INTEGER` epoch milliseconds UTC (`created_at`, `updated_at`, `received_at`, …). Every row that counts in a day also stores `business_date TEXT 'YYYY-MM-DD'` (Gregorian calendar, Tehran), assigned at write time as `max(tehranDate(now), last_closed_date + 1)` (FR-46). Solar Hijri appears **only in presentation** (`lib/jalali`) and in Excel's Solar column.
- **Tehran offset**: implemented as fixed UTC+03:30, not via the WebView's time-zone database, so an outdated WebView on a phone without Play updates cannot apply an old DST rule. Basis: Iran stopped observing DST in 2022 (general knowledge, **UNVERIFIED** in this session — test-engineer adds a test and the source).
- **IDs**: `crypto.randomUUID()` (WebView is a secure context). Order numbers from a `sequence` table incremented inside the same transaction (FR-21).
- **Nothing deleted**: no `DELETE` in repo code except `draft`, staging and `app_log` rotation; a lint rule (grep in CI) enforces it.
- **Indexes** (initial): `variant(barcode)` unique; `variant(product_id)`; `customer(phone)` unique where not null; `customer(search_text)`, `product(search_text)`; `order(number)` unique; `order(status, business_date)`; `order(customer_id)`; `order(source)`; `order_line(order_id)`, `order_line(variant_id)`; `payment(order_id)`, `payment(business_date, method)`; `installment(order_id, seq)`, `installment(due_date)`; `stock_movement(variant_id, at)`; `expense(business_date)`; `purchase(business_date)`; `day_close(business_date)` unique.
- **Lists** use keyset pagination (50 rows) on indexed columns.
- **Search** (FR-60): `LIKE '%q%'` on normalised `search_text` columns; measure on the design-limit seed; FTS5 only if NFR-05 fails and FTS5 is confirmed in the SQLCipher build (UNVERIFIED).
- **Device-local table** `device_local` (PIN hash, lockout, printer MAC, restore marker) is **excluded from backup**.

### Migrations
- `app/lib/db/migrations/NNNN_name.ts` exports an `up` SQL string (and optionally a `up(tx)` function for data transforms). Bundled into the static build; no file system access needed.
- Version in `PRAGMA user_version`. At open: if `user_version < latest`, take a data-only snapshot (ADR-004 format, no photos, kept last 2), then run all pending migrations **in one transaction**; on error roll back and show the blocking "data unchanged" screen with **Export backup**.
- **Append-only**: a released migration is never edited (protected contract, replaces `supabase/migrations/` in `PROJECT_STATE.md`). Downgrades are not supported (`user_version > latest` → refuse to open, tell the owner to install the newer APK).
- Every migration has a test: build DB at N−1 from fixture data → migrate → integrity checks pass.

## Consequences
- + Business rules in one pure module with unit tests; SQL identical on device and in tests.
- + Screen code changes only where `useData()` was used for whole tables.
- − Hand-maintained row types; mitigated with a `schema.ts` that declares column types once and is used by both the repo and the backup exporter.
- − Detail routes must move from `[id]` segments to query params for static export (`android-capacitor` skill §1).
