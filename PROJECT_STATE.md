# Project state

> The orchestrator reads this file first in every session and updates it before ending every session.
> It is the project's memory: decisions recorded here are not reopened without the user.

## Project
**Online Store** (`ahmedalefan-prog/online-store`). Idea as given by the user: an online store. No further details yet — everything else comes from discovery. Not an electronics project so far (firmware/hardware phases skipped unless discovery says otherwise).

## Current phase
Phase 5 — Build (contracts frozen 2026-11-29: requirements FR 72 / NFR 18 / HW 3 / SEC 10, architecture + ADR-001…010 amended for changes #1 #2, docs/visual-direction.md final).

## Discovery answers
**Round 1 (2026-11-29):**
- Owner: the user's own business.
- Product type: **store management** (back office), not a customer-facing shop.
- Sells women's clothing and accessories.
- Payment: in store, by card, or by transfer.
- Orders arrive today via WhatsApp or Telegram.
- **The store is in Iran** — language, currency, calendar and payment methods must fit Iran (user's note).
- Success measure: see round 2.

**Round 2 (2026-11-29):**
- Single user: the owner only, on a phone.
- No roles. But if a staff member sees the screen, purchase prices and profit can be hidden behind a PIN ("privacy mode").
- UI language: the user can switch between Arabic and Persian.
- Currency Toman with Solar Hijri (Shamsi) calendar; a setting to switch display to Rial.
- Success after 3 months, all of: every WhatsApp/Telegram order recorded in one place, none lost; and daily stock, sales and profit known without manual calculation.
- Payments are recorded only, not processed online (stated in the round-2 summary, not corrected).

**Round 3 (2026-11-29):**
- v1 includes ALL listed: products and categories; stock per size and colour; orders with status (new → paid → delivered); low-stock alerts; daily sales/profit/stock report; returns; **PDF invoice shared via WhatsApp; barcode and label printing; Excel export** (the user moved the last three from "later" into v1).
- Order intake: manual quick entry (< 1 minute).
- Customers with debts, installments and partial payments from v1.
- Supplier purchases (increase stock, set cost) and expenses (rent, shipping) from v1.
- Never: in-app online payments; customer-facing shop; multiple branches.
- Removed from the proposed "never" list, status unclear (ask in round 4): official accounting / tax filing; automatic import from WhatsApp/Telegram.

**Round 4 (2026-11-29) — all proposed defaults accepted:**
- Home: today's sales and profit (profit hidden in privacy mode), new orders waiting, low stock, debts due today. "Close the day": sales by payment method (cash/card/transfer), expenses, profit, and a cash count against recorded cash.
- WhatsApp order flow: New order → customer → items by size/colour → delivery fee → save (stock reserved) → full or partial payment → share PDF invoice via WhatsApp → "Delivered".
- In-store "quick sale": scan barcode with the phone camera → cart, discount, payment method, save; customer name required only for credit sales.
- Labels: small Bluetooth label printer printing directly from the phone (barcode, price, size, colour).
- Official accounting/tax filing and automatic WhatsApp/Telegram import: **later** (not v1, not never).

**Round 5 (2026-11-29):**
- Scale: up to 1,000 products (each with several sizes/colours); customers ~500 (default, not contested).
- Existing data: not answered → default: start fresh, import from Excel if a file exists.
- Sizes: each category has its own system (letters S–XL, numbers 36–46, or free size).
- Price: one price per product, overridable per size/colour. Photos: one main photo per product, optional per colour.
- Sale price fixed, discount applied at sale; discounts per item and per invoice; cost = weighted average cost.
- Installments: due date per installment, reminder on home screen, plus a button that prepares a WhatsApp reminder message the owner sends himself (no automatic messages).
- Invoice: shop name, logo, phone, address; invoice in Persian; Persian digits on invoices and labels, Latin digits under the barcode only.
- Defaults stated and not corrected: keep all history (no deletion); search by product name, barcode, customer name or phone.

**Round 6 (2026-11-29):**
- The owner uses the app both inside Iran (in the shop) and from outside Iran. In Iran a VPN is usually on.
- **Data lives on the phone only, with a backup file** (option ج; later refined: no cloud service, file shared via share sheet). This replaces the template's default of Supabase as the main database: local-first storage on the device. Architecture must confirm in Phase 3 with an ADR.
- Offline: quick sale and order entry work with no internet (follows naturally from on-device data).
- Backup: weekly or monthly (owner's choice in settings), plus manual export. Phone is Android.
- Android app: implied by Bluetooth printing and on-device data (default (أ) not contested).
- Label printer: owner will buy the one the team recommends; budget is not a constraint. Label 40×30 mm (default, not contested).

## Risks noted during discovery
- Android developer verification: required globally on certified devices in 2027 (Brazil, Indonesia, Singapore, Thailand from 2026-09-30). Register the owner as a verified developer before 2027 for sideloaded APK updates.
- Barcode/label printing implies a printer (and maybe a scanner): model, connection (Bluetooth/USB/Wi-Fi) and label size to settle; phone camera can scan barcodes.
- Bluetooth label printing from a web app: Web Bluetooth is unsupported on iOS and uneven on Android; if chosen, it likely requires the Android (Capacitor) app. Settle in Phase 3; PDF label sheet is the fallback.
- "Send PDF by WhatsApp" means the phone's share sheet, not automatic sending (say so in the brief).
- Persian digits/RTL text in the PDF invoice and on labels: the PDF generator needs embedded Persian fonts; many cheap Bluetooth label printers accept only bitmaps (render the label as an image). Settle in Phase 3.
- Iran: US cloud services may be geo-blocked; resolved by design — no server or cloud dependency at all.
- Single phone holds all data: phone loss between backups loses data since the last backup. Weekly/monthly backups were chosen; show 'last backup' on the home screen and remind when overdue.

## Approvals
| Gate | Date | Link |
|---|---|---|
| Concept & prototype (design freeze) | 2026-11-29 | PR #1 https://github.com/ahmedalefan-prog/Online-Store/pull/1 (prototype v5) |
| Architecture & parts | 2026-11-29 | PR #2 https://github.com/ahmedalefan-prog/Online-Store/pull/2 |
| Visual direction | 2026-11-29 | Direction D + glass, seen applied to all real screens in prototype v3–v5 and approved at the design freeze |
| Release | | |

## Decisions (settled — do not reopen without the user)
| Date | Decision | Why | Ref |
|---|---|---|---|
| 2026-11-29 | Order has two statuses: delivery (new → delivered / cancelled) and payment (unpaid / partial / paid) | Delivery on credit and partial payment before delivery | concept review, A1 accepted |
| 2026-11-29 | WhatsApp order counts as a sale on delivery; quick sale on save; payments on the day received | Owner accepted | A2 |
| 2026-11-29 | Supplier purchases recorded as paid at receipt; no supplier credit in v1 | Owner accepted | A13 |
| 2026-11-29 | Close-the-day cash formula with opening cash and cash taken out | Owner accepted | A14 |
| 2026-11-29 | Privacy mode auto-lock time is freely configurable in Settings (replaces fixed 5 minutes) | Owner's correction | concept review |
| 2026-11-29 | Backups are NOT encrypted and have no backup password | Owner's correction | replaces A16 |
| 2026-11-29 | Backup destination = a file the owner shares anywhere (WhatsApp, Telegram, Drive…) via the phone's share sheet; no cloud service integration | Owner's correction | replaces "cloud backup" |
| 2026-11-29 | App-open lock: yes (in addition to privacy PIN) | Owner ticked the phone-loss risk | concept review |
| 2026-11-29 | Forgotten PIN reset via the phone's screen lock (fingerprint/pattern) | Owner ticked | concept review |
| 2026-11-29 | No undo for "delivered"; correct via a return | Owner accepted | A11 |
| 2026-11-29 | Visual direction **D (Cooin-style, "ویترین روشن")** approved, with the orchestrator's three list-density rules | Owner's choice after seeing A–D | `docs/visual-direction-options.md` section D |
| 2026-11-29 | **Glass effect added at the owner's request** (overrides the ui-quality "glassmorphism" ban for this project): on chrome only — sticky header, tab bar, "ایجاد" button, sheets/dialogs, sticky action bars. Content cards with numbers stay solid | Owner's request; readability and performance on mid-range Android | concept review |
| 2026-11-29 | **Design freeze** on prototype v5 (all screens, direction D + glass on chrome, list pattern). Scope/screen/flow changes from now on go through `/change` | Owner: "موافق" | PR #1 |
| 2026-11-29 | A delivered-but-unpaid order appears in both "باز" and "تحویل‌شده" tabs | Owner: acceptable | v5 review |
| 2026-11-29 | Label printer: **Xprinter XP-365B, USB + Bluetooth version** (desktop, mains). Power is always available in the shop. Bench test on arrival before printer code is final | Owner: power always on | `hardware/label-printer.md` |
| 2026-11-29 | **Architecture approved** (local-first SQLite, zip backup, PDF invoice, SPP/TSPL labels, biometric lock, sideloaded signed APK) | Owner: "نعم" | PR #2, ADR-001…010 |
| 2026-11-29 | Privacy PIN is exactly 4 digits | Owner | replaces "4–6" in SEC-01 |
| 2026-11-29 | App-open lock uses the phone's own biometrics / screen lock; it is a Settings option (on/off) | Owner | SEC-10 |
| 2026-11-29 | Backup reminder default **monthly**; backups are never forced, only reminded | Owner | FR-65 |
| 2026-11-29 | `/change` #1: add a data-only quick backup (no photos) next to the full backup; optional, no forced schedule | Owner request | approved in the same message |
| 2026-11-29 | `/change` #2: "restore from backup" button on the first screen of first-run setup (S01) | Owner request | approved in the same message |
| 2026-11-29 | Quick backup also clears the monthly reminder; Settings shows the last full backup date (A23) | Architect + analyst default; owner informed | ADR-004 |
| 2026-11-29 | App-open lock setting is device-only (`DEVICE_LOCAL.app_lock_enabled`), asked again on a new phone (A24) | Architect decision; owner informed | ADR-008 |
| 2026-11-29 | No permanent screenshot block: Android 13+ hides only the app-switcher thumbnail; Android 10–12 sets FLAG_SECURE only while privacy is off | Owner shares screenshots | ADR-008 |
| 2026-11-29 | Default UI language Persian; invoice always Persian with Persian digits; Latin digits under barcodes | Owner accepted | A6, A7 |
| 2026-11-29 | Data layer (Phase 5) technical choices: UTC ISO text timestamps (amends ADR-003 epoch ms; manifest `created_at` stays epoch ms); migrations as `.sql` + generated index with `schema_version` checksums (not `user_version`); money INTEGER only; phones stored E.164; barcodes EAN-13 prefix 20; extra tables `draft`, `app_log`, `customer_reminder`; partial index for the Open orders tab | backend-developer, accepted by orchestrator | ADR-003/004 amendment pending |
| 2026-11-29 | Business-rule defaults pending owner confirmation: (a) a damaged return reverses the sale but keeps the cost (counts as a loss); (b) cancelling an order that has a payment requires choosing refund or store credit; (c) payments cannot be backdated; voids book on the day they happen, closed days never change | backend-developer default | FR-36, FR-40 |
| 2026-11-29 | With privacy on, making/sharing a backup requires the PIN (SEC-F03) | Owner | SEC-03 |
| 2026-11-29 | Low-stock list includes sold-out variants, marked «نفد» (FR-08 wording stands; review MINOR-11) | Owner | FR-08 |

## Protected contracts
Changing these needs an ADR and the user's approval, never as part of a bug fix:
- `app/lib/db/migrations/` (append-only; never edit an applied migration)
- Backup file format (ADR-004) — old backups must stay restorable
- `hardware/pinout.md` after parts are ordered
- Screens and flows after the design freeze

## In progress
- Phase 5 (branch `phase5/build`, draft PR #4): native layer committed (b9de17e); data layer committed (c284acc): lib/domain + lib/db, 115 tests green incl. NFR-12 invariants and 100k-order perf smoke; CI now runs `npm test`. Screens wired to the repositories (79db362): DataProvider, query-param detail routes, backup/restore UI (changes #1/#2), bug #3 fixed with check-fonts in lint; 119 tests green; CI green; debug APK sent to owner. Data-layer gaps reported by frontend (aggregates for debts/supplier totals/expenses, per-customer payments, supplier paging, backup progress/size, invoice logo) → address in Phase 7 if reviewers rate them MAJOR. Phase 6 run: security (2 BLOCKER, 5 MAJOR), code review (2 BLOCKER, 8 MAJOR), UI review (0 BLOCKER, 7 MAJOR) reports in reports/. test-engineer was stopped early (weekly usage limit) — rerun it. Untracked app/tests/e2e/* from it: needs @playwright/test in devDependencies or tsconfig exclude before committing.
- NEXT (Phase 7, fix loop 1): send to owners in one batch — frontend: SEC-F01/B2 setup re-run, SEC-F02/B1 demo panel out of native, SEC-F03 PIN before backup, SEC-F04 PIN before restore + restorable snapshot, M4 drafts, M5 privacy on keyguard, M8 + U-01…U-07 (state routes, shop name, masked PIN, invoice dark mode, Debts list pattern, chart gaps, return unit refund); backend: B2 completeSetup, M3 installments after return/edit, M6/M7 per-customer and overdue queries, SEC-F06 photo checks before commit, low stock incl. sold-out; mobile: M1 savepoint ROLLBACK TO on sqlcipher, M2/SEC-F05 native streaming backup, M5 keyguard, SEC-F07 release signing (owner adds keystore to GitHub secrets). Then rerun test-engineer + affected reviews. Add the skill lessons from the three reports to the template.
- Phase 3 architecture written (docs/architecture.md, ADR-001…010), PR #2; product docs aligned with settled backup/security decisions (SEC-10 added). Architect follow-ups after approval: ADR-008 (auto-lock has no 0, "only on restart", FLAG_SECURE), §10 coverage table (SEC-10, FR-65/69), backup file name per ADR-004.
- Phase 5 notes from architecture: detail routes → query params; average cost per variant in whole Toman (prototype bug); per-screen queries instead of loading all tables.
- v5 (2026-11-29): owner said orders were chaotic and the search/filter-chip bar on every page should be collapsible → list pattern (collapsed search, one filter sheet, segmented Orders tabs باز/تحویل‌شده/لغوشده, two-line rows, pills only when outstanding). Open question: a delivered-but-unpaid order appears in both باز and تحویل‌شده.
- Label printer recommendation written (`hardware/label-printer.md`): Xprinter XP-365B USB+Bluetooth (TSPL, bitmap printing), alternative XP-P323B (battery). Waiting on: do power cuts happen often in the shop? Bench test before writing printer code.
- Fix loops so far: 1 (middle-dot separator read as Persian zero, found by orchestrator review).
- Skill gaps found during discovery, to fix in the template's `product-discovery/references/questions.md` (and log in `docs/lessons.md`): store-management list lacks variants, expenses, order status, messaging-app intake; Data lacks a retail/clothing sub-list (size systems, variant pricing, cost method, installments); Constraints lack hosting reachability per country + VPN, backup/restore/device loss, native-vs-web for Bluetooth/background features; printing lacks Persian digits/fonts on invoices and labels.

## Open questions / waiting on the user
- Three business-rule defaults (damaged return cost, cancel with payment, no backdated payments): no reply yet, proceeding with the defaults.
- Printer purchase (XP-365B USB+Bluetooth) before printer code.

## Change and bug log
| # | Date | Type | Summary | PR | Fix rounds |
|---|---|---|---|---|---|
| 1 | 2026-11-29 | change | Data-only quick backup (optional) — documented (FR-70, FR-72, ADR-004) | PR #3 | — |
| 2 | 2026-11-29 | change | Restore button on first-run setup — documented (FR-71, ADR-004) | PR #3 | — |
| 3 | 2026-11-29 | bug (fixed 79db362) | `font-bold`/`font-medium` generate no CSS (globals.css resets `--font-weight-*`); 9 uses in ui.tsx/ListBar.tsx render at 400. Fix in Phase 5 via /bug with a CSS-class check | — | — |

## Last session
2026-11-29 (late) — Phase 5 built (native, data layer, screens wired, CI green, debug APK sent; owner told not to enter real data yet). Phase 6 reviews done except tests. Paused by owner at 95% weekly usage. Resume at Phase 7 fix loop 1 (see In progress).
