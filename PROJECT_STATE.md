# Project state

> The orchestrator reads this file first in every session and updates it before ending every session.
> It is the project's memory: decisions recorded here are not reopened without the user.

## Project
**Online Store** (`ahmedalefan-prog/online-store`). Idea as given by the user: an online store. No further details yet — everything else comes from discovery. Not an electronics project so far (firmware/hardware phases skipped unless discovery says otherwise).

## Current phase
Phase 2 — Concept revision 1 done (auto-lock setting, unencrypted backup file shared via share sheet, app-open lock, forgot-PIN, first-run setup, full Arabic UI, invoice fix). Three visual directions sent (A ویترین, B دفتر کل, C میز کار; designer recommends B). Owner picked D + glass. Applied to the whole prototype (v3): D tokens light/dark with a Light/Dark/System setting, glass on chrome only, Home sales chart, Home create pill hidden until the action row scrolls away. Owner feedback on v3 (2026-11-29): light mode too glaring; add-product not discoverable and placeholder pages unacceptable; barcode scanning must really work. v4 built: warm light tokens (contrast ≥ 4.5:1 measured), all 9 placeholder screens real (no placeholders left), visible add buttons, real camera scanning (bundled ML Kit, offline) and real share sheet (reminder text, invoice as PNG, backup JSON). Still simulated: Bluetooth printing; restore-from-file. docs/screens.md still lists some screens as P2 — update at freeze. Branch `concept/prototype`: 18 P1 screens + 2 sheets, 13 placeholders, Persian default with Arabic switch, Android project; 375 screenshots, 0 automated issues; `docs/concept.md` in Arabic.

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
- **Data lives on the phone only, with a cloud backup** (option ج). This replaces the template's default of Supabase as the main database: local-first storage on the device. Architecture must confirm in Phase 3 with an ADR.
- Offline: quick sale and order entry work with no internet (follows naturally from on-device data).
- Backup: weekly or monthly (owner's choice in settings), plus manual export. Phone is Android.
- Android app: implied by Bluetooth printing and on-device data (default (أ) not contested).
- Label printer: owner will buy the one the team recommends; budget is not a constraint. Label 40×30 mm (default, not contested).

## Risks noted during discovery
- Barcode/label printing implies a printer (and maybe a scanner): model, connection (Bluetooth/USB/Wi-Fi) and label size to settle; phone camera can scan barcodes.
- Bluetooth label printing from a web app: Web Bluetooth is unsupported on iOS and uneven on Android; if chosen, it likely requires the Android (Capacitor) app. Settle in Phase 3; PDF label sheet is the fallback.
- "Send PDF by WhatsApp" means the phone's share sheet, not automatic sending (say so in the brief).
- Persian digits/RTL text in the PDF invoice and on labels: the PDF generator needs embedded Persian fonts; many cheap Bluetooth label printers accept only bitmaps (render the label as an image). Settle in Phase 3.
- Iran: US cloud services may be geo-blocked or unreliable from Iran; Telegram is filtered. Mitigated by the round-6 choice: data on the phone, cloud only for backups (backup target must work with the VPN the owner uses; decide in Phase 3).
- Single phone holds all data: phone loss between backups loses data since the last backup. Weekly/monthly backups were chosen; show 'last backup' on the home screen and remind when overdue.

## Approvals
| Gate | Date | Link |
|---|---|---|
| Concept & prototype (design freeze) | | |
| Architecture & parts | | |
| Visual direction | | |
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
| 2026-11-29 | Default UI language Persian; invoice always Persian with Persian digits; Latin digits under barcodes | Owner accepted | A6, A7 |

## Protected contracts
Changing these needs an ADR and the user's approval, never as part of a bug fix:
- `docs/protocol.md` + `docs/schemas/` (device ↔ cloud messages)
- `supabase/migrations/` already applied (schema: add new migrations, never edit old ones)
- `hardware/pinout.md` after parts are ordered
- Screens and flows after the design freeze

## In progress
- v5 (2026-11-29): owner said orders were chaotic and the search/filter-chip bar on every page should be collapsible → list pattern (collapsed search, one filter sheet, segmented Orders tabs باز/تحویل‌شده/لغوشده, two-line rows, pills only when outstanding). Open question: a delivered-but-unpaid order appears in both باز and تحویل‌شده.
- Label printer recommendation written (`hardware/label-printer.md`): Xprinter XP-365B USB+Bluetooth (TSPL, bitmap printing), alternative XP-P323B (battery). Waiting on: do power cuts happen often in the shop? Bench test before writing printer code.
- Fix loops so far: 1 (middle-dot separator read as Persian zero, found by orchestrator review).
- Skill gaps found during discovery, to fix in the template's `product-discovery/references/questions.md` (and log in `docs/lessons.md`): store-management list lacks variants, expenses, order status, messaging-app intake; Data lacks a retail/clothing sub-list (size systems, variant pricing, cost method, installments); Constraints lack hosting reachability per country + VPN, backup/restore/device loss, native-vs-web for Bluetooth/background features; printing lacks Persian digits/fonts on invoices and labels.

## Open questions / waiting on the user
- Owner expects the prototype to behave like the real app (no placeholders, real scanning). Prototype scope widened to all screens; Bluetooth printing stays simulated until a printer model is chosen (Phase 3).
- Expected cash in close-the-day under privacy mode: owner did not answer; stays visible (default) unless he says otherwise.
- Owner wants to see visual design proposals before the freeze (moved earlier than Phase 4 for this project).
To confirm at the design freeze (analyst assumptions that change behaviour; the prototype uses the assumption until then):
- A1: order status (new → delivered / cancelled) separate from payment status (unpaid / partial / paid), replacing the single "new → paid → delivered".
- A2: a WhatsApp order counts as a sale when delivered; quick sale when saved.
- A13: supplier purchases recorded as paid at receipt; no supplier credit in v1.
- A14: close-the-day cash model with opening cash and "cash taken out".
- A15: privacy mode scope and behaviour (on at start, PIN to turn off; expenses and debts stay visible).
- A16: encrypted backups with a backup password that cannot be recovered.
- Phone loss exposure: app-open lock beyond privacy mode? Forgotten PIN reset via phone screen lock?

## Change and bug log
| # | Date | Type | Summary | PR | Fix rounds |
|---|---|---|---|---|---|

## Last session
2026-11-29 — Discovery (6 rounds), documents, screen specs, prototype, concept. Next: user feedback on the concept and the APK, revise, then design freeze.
