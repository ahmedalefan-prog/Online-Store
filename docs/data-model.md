# Data model — Online Store

Logical model only. The storage engine is decided in Phase 3 (ADR). All data lives on the phone; a backup file copies everything except `DEVICE_LOCAL` (A16 as amended 2026-11-29: unencrypted, no password).

Conventions:
- Money: whole Toman, integer (A5). Rial is a display setting only.
- Time: stored as UTC instants; business day computed in Asia/Tehran (A4); shown in Solar Hijri.
- IDs: generated on the phone (no server), unique without coordination (for example UUID).
- **Nothing is deleted** (round 5). Records are archived (`archived_at`), cancelled (`status`), or voided (`voided_at` + `void_reason`).
- Every row has `created_at`, `updated_at`.
- Stock quantities are never edited directly: they are the sum of `STOCK_MOVEMENT` rows (a cached `on_hand`/`reserved` may be kept on the variant, and must equal that sum).

## Diagram

```mermaid
erDiagram
  SIZE_SYSTEM ||--o{ CATEGORY : "used by"
  CATEGORY ||--o{ PRODUCT : contains
  PRODUCT ||--|{ VARIANT : "has sizes/colours"
  PRODUCT ||--o{ PRODUCT_PHOTO : has
  VARIANT ||--o{ STOCK_MOVEMENT : "changes stock"
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ ORDER_LINE : contains
  VARIANT ||--o{ ORDER_LINE : "sold as"
  ORDER ||--o{ PAYMENT : "paid by"
  ORDER ||--o{ INSTALLMENT : "split into"
  CUSTOMER ||--o{ PAYMENT : makes
  ORDER ||--o{ RETURN : "returned in"
  RETURN ||--|{ RETURN_LINE : contains
  ORDER_LINE ||--o{ RETURN_LINE : "returned as"
  RETURN ||--o{ ORDER : "exchange creates"
  SUPPLIER ||--o{ PURCHASE : supplies
  PURCHASE ||--|{ PURCHASE_LINE : contains
  VARIANT ||--o{ PURCHASE_LINE : "bought as"
  EXPENSE_CATEGORY ||--o{ EXPENSE : groups
  DAY_CLOSE ||--o{ PAYMENT : "covers (by date)"
  CUSTOMER ||--o{ REMINDER_LOG : receives

  SIZE_SYSTEM {
    id id PK
    string name
    string kind "letters | numbers | free"
    string_list values "ordered, e.g. S,M,L,XL or 36..46"
  }
  CATEGORY {
    id id PK
    string name
    id size_system_id FK
    int low_stock_threshold "nullable, overrides global"
    timestamp archived_at
  }
  PRODUCT {
    id id PK
    string name
    id category_id FK
    int sale_price "Toman"
    int low_stock_threshold "nullable"
    string notes
    timestamp archived_at
  }
  PRODUCT_PHOTO {
    id id PK
    id product_id FK
    string colour "null = main photo"
    blob image "<=1200px, <=300KB; not in a quick backup"
    bool absent "derived: record exists but image not on this phone (FR-72)"
  }
  VARIANT {
    id id PK
    id product_id FK
    string size "value from size system"
    string colour
    int price_override "nullable, Toman"
    string barcode UK "generated Code 128 or manufacturer"
    int avg_cost "weighted average, Toman"
    int on_hand "cache of movements"
    int reserved "cache of movements"
    int low_stock_threshold "nullable"
    timestamp archived_at
  }
  STOCK_MOVEMENT {
    id id PK
    id variant_id FK
    string type "purchase | sale | reserve | release | return_in | damaged | adjust | purchase_return"
    int qty_on_hand_delta
    int qty_reserved_delta
    int unit_cost "Toman, at time of movement"
    string ref_type "order | purchase | return | adjustment"
    id ref_id
    string reason "required for adjust"
    timestamp at
  }
  CUSTOMER {
    id id PK
    string name
    string phone UK "E.164, nullable"
    string city
    string address
    string notes
    int credit_balance "store credit from returns"
    timestamp archived_at
  }
  ORDER {
    id id PK
    int number UK "sequential, shown on invoice"
    string kind "order | quick_sale"
    string source "whatsapp | telegram | in_store | instagram | other"
    id customer_id FK "nullable for fully paid quick sale"
    string status "new | delivered | cancelled"
    string payment_status "unpaid | partial | paid (computed)"
    int invoice_discount "Toman, after % converted"
    int delivery_fee
    int total "computed"
    date balance_due_date "nullable, when no plan"
    id exchange_of_return_id FK "nullable"
    timestamp delivered_at
    timestamp cancelled_at
    string notes
  }
  ORDER_LINE {
    id id PK
    id order_id FK
    id variant_id FK
    int qty
    int unit_price "effective price at sale"
    int line_discount
    int unit_cost "avg_cost snapshot when sale counted"
  }
  PAYMENT {
    id id PK
    id order_id FK "nullable for credit top-up"
    id customer_id FK "nullable"
    string direction "in | refund"
    string method "cash | card | transfer | store_credit"
    int amount
    string reference "optional, transfer tracking"
    timestamp received_at
    timestamp voided_at
    string void_reason
  }
  INSTALLMENT {
    id id PK
    id order_id FK
    int seq
    date due_date
    int amount
    int paid_amount "allocated oldest first"
  }
  REMINDER_LOG {
    id id PK
    id customer_id FK
    id installment_id FK "nullable"
    timestamp prepared_at
  }
  RETURN {
    id id PK
    id order_id FK
    string kind "return | exchange"
    string refund_method "cash | card | transfer | store_credit | none"
    int refund_amount
    string reason
    timestamp at
  }
  RETURN_LINE {
    id id PK
    id return_id FK
    id order_line_id FK
    int qty
    bool restock
    int refund_unit_amount
  }
  SUPPLIER {
    id id PK
    string name
    string phone
    string notes
    timestamp archived_at
  }
  PURCHASE {
    id id PK
    id supplier_id FK
    string kind "purchase | purchase_return"
    int extra_costs
    string payment_method "cash | card | transfer"
    int total
    timestamp received_at
    string notes
  }
  PURCHASE_LINE {
    id id PK
    id purchase_id FK
    id variant_id FK
    int qty
    int unit_cost "incl. share of extra costs"
  }
  EXPENSE_CATEGORY {
    id id PK
    string name "rent, shipping, salaries, utilities, other"
  }
  EXPENSE {
    id id PK
    id category_id FK
    int amount
    string method "cash | card | transfer"
    date expense_date
    string note
    timestamp voided_at
  }
  DAY_CLOSE {
    id id PK
    date business_date UK "Tehran date"
    int opening_cash
    int expected_cash
    int counted_cash
    int cash_taken_out
    string difference_note
    json totals_snapshot "sales, payments by method, expenses, profit"
    timestamp closed_at
  }
  SETTINGS {
    string shop_name
    blob logo
    string shop_phone
    string shop_address
    string invoice_footer
    string ui_language "fa | ar"
    string currency_display "toman | rial"
    string digits "local | latin"
    int low_stock_default "2"
    int privacy_rehide_minutes "default 5; 1..1440; null = only on app restart"
    string backup_interval "weekly | monthly; reminder only, default monthly"
    timestamp last_backup_at "when a backup file of either kind was last handed to an app"
    string last_backup_kind "full | data_only"
    timestamp last_full_backup_at "nullable; last full backup handed to an app"
    int next_order_number
  }
  DEVICE_LOCAL {
    string privacy_pin_hash "salted slow hash; never in backups"
    string privacy_pin_salt
    int pin_failures
    timestamp pin_locked_until
    string printer_id "bonded printer address; per phone"
    bool setup_complete "false until the PIN is set on this phone; never restored from a file (FR-71)"
    bool app_lock_enabled "default true; phone's enrolled biometrics/screen lock at open; device-only so it is asked again on a new phone (FR-71, ADR-008)"
  }
  BACKUP_LOG {
    id id PK
    timestamp at
    string kind "full | data_only"
    string result "shared | failed"
    string error "e.g. not enough free space"
    string file_name
    int size_bytes
    int photo_count
  }
```

## Key rules
| Rule | Detail |
|---|---|
| Effective price | `variant.price_override ?? product.sale_price` |
| Available stock | `on_hand − reserved`; may go negative only after an oversell confirmation (A9) |
| Order save (`new`) | `reserve` movement per line (+reserved) |
| Delivered | `release` + `sale` movements (−reserved, −on_hand); `unit_cost` snapshot taken; sale counts on `delivered_at` (A2) |
| Quick sale | `sale` movement at save; `kind = quick_sale`, `status = delivered` at once |
| Cancel | `release` movements; allowed only while `new` |
| Weighted average cost | On purchase: `new_avg = round((max(on_hand,0) × avg + qty × unit_cost) / (max(on_hand,0) + qty))`; returns to stock re-enter at the line's `unit_cost` |
| Low stock | `available ≤ threshold`, threshold = variant ?? product ?? category ?? `low_stock_default` |
| Payment status | `paid` when Σ in − Σ refund (not voided) ≥ total − returned value; `partial` when > 0; else `unpaid` |
| Installment allocation | Each incoming payment fills the lowest `seq` with `paid_amount < amount` first |
| Customer balance | Σ order totals (not cancelled) − Σ returns − Σ net payments; plus `credit_balance` held |
| Day close | One per Tehran date; immutable after `closed_at`; totals snapshot stored |
| Privacy | `avg_cost`, `unit_cost`, purchase amounts and every profit value are hidden in UI, reports, PDF and exports while privacy mode is on |
| Backup content | **Full** (`kind = full`): every entity except `DEVICE_LOCAL`, with photo images. **Quick** (`kind = data_only`): every entity except `DEVICE_LOCAL`, with `PRODUCT_PHOTO` records but no images. No encryption, no password for either. `last_backup_at`, `last_backup_kind` (and `last_full_backup_at` for a full one) and a `BACKUP_LOG` row (`shared`, with `kind`) are written only when the share sheet hands the file to an app; closing the sheet without choosing an app writes nothing; building the file fails (e.g. storage full) → `failed` row with the kind and the error |
| Backup overdue | `now − last_backup_at > 7 days` (weekly) or `> 30 days` (monthly, default); a backup of either kind resets it (A23). Reminder only, never blocking |
| Restore | Replaces every entity except `DEVICE_LOCAL`, so the current PIN, lockout state and paired printer stay. A full backup also replaces photo images. A quick backup keeps images already on the phone that match restored `PRODUCT_PHOTO` records; records without an image on the phone are `absent` (FR-72). Matching key and clean-up: ADR-004 |
| First-run restore | Restore runs before any PIN exists; `DEVICE_LOCAL.setup_complete` stays false until the PIN is set, so an interrupted setup resumes at the PIN step (FR-71). `DEVICE_LOCAL.app_lock_enabled` is device-only, so it is asked again on a new phone |

## Searchable fields
Product name, variant barcode, customer name, customer phone (any part, digits normalised so Persian/Arabic/Latin digits all match), order number.

## Retention
Keep everything, forever, on the phone (round 5). No automatic deletion. Archived records are hidden from lists by default and stay in reports and history. The app keeps no copies of user backup files; old backups live wherever the owner shared them, and he decides how many to keep (A16 as amended, FR-69).

## Expected volumes (sizing)
| Entity | Expected | Design limit |
|---|---|---|
| Products | ≤ 1,000 | 2,000 |
| Variants | ~6,000 | 15,000 |
| Customers | ~500 | 5,000 |
| Orders + quick sales | ≤ 50/day | 100,000 |
| Photos | ~2,000 | 5,000 (≤ 1.5 GB) |

## Revision 2026-11-29
Aligned with the settled decisions in `PROJECT_STATE.md` and the backup contract in ADR-004.
- Intro: backups copy everything except `DEVICE_LOCAL`; unencrypted, no password.
- `SETTINGS`: `privacy_rehide_minutes` now 1–1,440 or null ("only on app restart"), default 5; `app_lock` added; `backup_interval` is a reminder only; `privacy_pin_hash` and `printer_id` moved out.
- New `DEVICE_LOCAL` (not in backups): PIN hash, salt, lockout state, paired printer.
- `BACKUP_LOG`: `target` (cloud | file) removed; `result` = shared | failed; `file_name`, `photo_count` added.
- Key rules: backup content, overdue and restore rules added. Retention: "cloud keeps the last 6 backups" removed.

## Revision 2026-11-29 (changes #1, #2)
- `BACKUP_LOG`: `kind` (full | data_only) added.
- `SETTINGS`: `backup_interval` default monthly; `last_backup_kind`, `last_full_backup_at` added; `app_lock` note (asked again after first-run restore).
- `DEVICE_LOCAL`: `setup_complete` added (device-only, so a restored file can never mark setup done before a PIN exists).
- `PRODUCT_PHOTO`: images excluded from quick backups; derived `absent` state.
- Key rules: backup content per kind, overdue (either kind), restore of a quick backup, first-run restore.
- PIN length (4 digits, SEC-01) is a validation rule only; no field change.
- Orchestrator reconciliation 2026-11-29: `app_lock` moved from SETTINGS to `DEVICE_LOCAL.app_lock_enabled` (ADR-008); the auto-lock setting keeps the name `privacy_rehide_minutes` in ADRs too.
