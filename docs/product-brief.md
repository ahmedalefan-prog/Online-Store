# Product brief — Online Store (store management back office)

> Source: discovery rounds 1–6 in `PROJECT_STATE.md` (2026-11-29). Items marked **[analyst]** are the analyst's additions, not said by the user; the concept must surface them for confirmation.

## Goal
A women's clothing and accessories shop in Iran takes orders today through WhatsApp and Telegram and sells in the shop, with payments in cash, by card or by transfer. Orders are scattered across chats, and stock, sales and profit are worked out by hand.

The product is a **back office on the owner's Android phone**: one place for every order, every sale, stock per size and colour, customers' debts and installments, supplier purchases, expenses, and a daily close. It is not a customer-facing shop, and it does not take payments online.

Success after 3 months (all of them):
1. Every WhatsApp/Telegram order is recorded in the app, and none is lost.
2. Daily stock, sales and profit are known without manual calculation.

## Users and roles
| Role | Where / device | Main tasks | Must not see or do |
|---|---|---|---|
| Owner (the only user) | In the shop in Iran, and from outside Iran; one Android phone; VPN usually on inside Iran | Everything: orders, quick sales, stock, purchases, expenses, customers, installments, reports, close the day, labels, backups, settings | — |
| Bystander (staff or a customer looking at the screen) | Same phone, while **privacy mode** is on | Can see the screens the owner leaves open | Purchase prices, cost, profit, margins, stock value at cost, in any screen, report, PDF or export |

No accounts, no logins, no roles. Privacy mode is a display state protected by a PIN, not a user account.

## Scope
| Now (v1) | Later | Never |
|---|---|---|
| Products and categories; each category has its own size system (S–XL, 36–46, free size) | Official accounting / tax filing | In-app online payments |
| Stock per size and colour; weighted average cost | Automatic import of orders from WhatsApp/Telegram | Customer-facing shop / storefront |
| One price per product, overridable per size/colour; discounts per line and per invoice at sale time | | Multiple branches |
| Orders (manual quick entry, < 60 s) with status; stock reserved on save | | |
| In-store quick sale with phone-camera barcode scanning | | |
| Payments recorded (cash / card / transfer), full or partial | | |
| Customers, debts, installments with due dates; home reminder; prepared WhatsApp reminder the owner sends himself | | |
| Returns and exchanges | | |
| Supplier purchases (raise stock, set cost) and expenses (rent, shipping, ...) | | |
| Home: today's sales and profit, new orders, low stock, debts due today, last backup | | |
| Close the day: sales by payment method, expenses, profit, cash count against recorded cash | | |
| Low-stock alerts; daily sales/profit/stock report | | |
| PDF invoice in Persian with Persian digits, shared through the phone's share sheet (WhatsApp, Telegram, ...) | | |
| Barcodes and 40×30 mm label printing on a Bluetooth label printer | | |
| Excel export; Excel import of an existing product list | | |
| Arabic / Persian UI, switchable; Toman (Rial option); Solar Hijri calendar | | |
| Privacy mode (PIN) hiding cost and profit everywhere | | |
| Data on the phone, fully usable offline; backup = one unencrypted file the owner sends anywhere through the share sheet: **full** (data + photos) or optional **quick** (data only, ~10 MB); monthly reminder by default (weekly option), never forced; restore either kind from a picked file, in Settings or at first-run setup | | |
| App-open lock with the phone's enrolled fingerprint / screen lock, on/off in Settings, on by default (any fingerprint enrolled on the phone opens it) | | |
| Privacy PIN of exactly 4 digits | | |

"Share via WhatsApp" means the Android share sheet with the PDF attached; the owner taps send. The app sends no messages by itself.

## Success measures
- 100% of orders received in a 4-week sample exist in the app (owner spot-check of chats against the order list at the end of month 3).
- A typical order (existing customer, 3 items) is entered in ≤ 60 s.
- The close-the-day report is produced in ≤ 2 minutes with no calculation outside the app.
- Stock counted by hand for 20 random variants matches the app in ≥ 19 of 20 (≥ 95%) after month 3.
- A backup file (full or quick) is shared at least once per chosen interval + 3 days (date and kind of the last shared file on Home).

## Assumptions (accepted defaults)
From the user (accepted defaults):
- Single user on one Android phone; no accounts or roles — round 2.
- Up to 1,000 products with several sizes/colours each; about 500 customers — round 5.
- Start with empty data; import products from Excel if a file exists — round 5 (no answer, default).
- Keep all history; nothing is deleted — round 5.
- Search by product name, barcode, customer name or phone — round 5.
- Data on the phone only — round 6. ~~Cloud used for backups only~~ — superseded 2026-11-29: backup is a file the owner shares through the share sheet; no cloud service.
- Android app (needed for Bluetooth printing and on-device data) — round 6.
- Label size 40×30 mm; printer chosen by the team, budget not a constraint — round 6.

Added by the analyst **[analyst]**, to confirm in the concept. Status at the design freeze (2026-11-29, `PROJECT_STATE.md` Decisions): A1, A2, A6, A7, A11, A13, A14 accepted; A15 and A16 superseded (see each); the others stand as defaults.
- A1. **Order status vs payment status.** The user's lifecycle "new → paid → delivered" does not fit partial payments or delivery on credit. Modelled as two fields: order status `new → delivered` (or `cancelled`) and payment status `unpaid / partial / paid` (computed from payments). Both are shown together.
- A2. **When a sale counts.** A WhatsApp order counts as a sale (revenue, cost of goods, profit) when it is marked delivered; a quick sale counts when it is saved. Payments count on the day they are received. Cash for the day comes from payments, not from sales.
- A3. **Profit.** Gross profit = net sales (after discounts and returns) − cost of goods at weighted average cost at the moment of sale. The home screen shows gross profit; close the day shows gross profit, expenses and net (gross − expenses). Delivery fees charged to customers are shown as a separate line and are included in net.
- A4. **Business day and time zone:** Asia/Tehran, even when the owner is outside Iran. The day boundary is 00:00 Tehran time.
- A5. **Money** in whole Toman (no fractions); Rial display = Toman × 10. Weighted average cost is rounded to the nearest whole Toman.
- A6. **Digits in the app UI:** Persian UI uses Persian digits (۰–۹), Arabic UI uses Arabic-Indic digits (٠–٩); a setting allows Latin digits. Invoices and labels always use Persian digits; only the human-readable text under a barcode is Latin.
- A7. **Invoices are always in Persian**, whatever the UI language. Invoice page size A5 portrait.
- A8. **Barcodes:** one barcode per variant (size + colour), generated by the app (Code 128); an existing manufacturer barcode can be entered instead.
- A9. **Selling above available stock:** the app warns and allows the sale after confirmation; the variant shows negative stock and appears in low stock.
- A10. **Low-stock threshold:** 2 units per variant by default, changeable globally and per product.
- A11. **Editing:** an order can be edited while it is `new`. After delivery, changes go through return/exchange. A payment is never deleted: it can be voided with a reason. Products and customers are archived, not deleted.
- A12. **Installments** are a plan over an order's remaining balance (number, amounts, due dates). A payment is applied to the oldest unpaid installment first. A credit balance without a plan may have an optional due date.
- A13. **Supplier purchases** are recorded as paid at receipt (cash/card/transfer). Supplier credit and supplier balances are not in v1 — confirm.
- A14. **Close the day / cash:** expected cash = opening cash + cash received − cash refunds − cash expenses − cash paid to suppliers. At close the owner enters counted cash and the cash taken out; the next opening cash = counted − taken out. A closed day cannot be edited; later corrections appear on the day they are made.
- A15. **Superseded 2026-11-29** (owner's correction at concept review). ~~Privacy mode is on whenever the app starts and re-enables itself 5 minutes after the app goes to the background.~~ Now: privacy mode is on whenever the app starts and re-enables itself after the app has been in the background for the auto-lock time the owner sets (presets 1/5/15/30/60 min, any 1–1,440 min, or "only on app restart"; default 5 min). Unchanged: turning it on takes one tap; turning it off needs the PIN; it hides cost, purchase prices and profit, not sales totals, expenses or customer debts. Also settled the same day: an app-open lock with the phone's fingerprint/screen lock (on by default), and forgotten-PIN reset through the phone's screen lock.
- A16. **Superseded 2026-11-29** (owner's correction). ~~Backup encrypted with a backup password; a lost password means the backup cannot be restored; the cloud keeps the last 6 backups.~~ Now: a backup is one **unencrypted** file with **no password**, containing all data and photos but never the PIN; the owner sends it wherever he wants (WhatsApp, Telegram, Drive, phone files…) through the share sheet; there is no cloud service and the app keeps no copies. Anyone who gets the file can read it (owner accepted). Overdue = more than the chosen interval (7 or 30 days) since the last file was shared; the app reminds, it never backs up by itself.
- A17. **Photos** are stored compressed (longest side ≤ 1,200 px, ≤ 300 KB each).
- A18. **Order source** field: WhatsApp / Telegram / in-store / Instagram / other.
- A19. **Transfer payments** may carry an optional reference (tracking code or last 4 digits of the card). Card = the shop's POS terminal, recorded only.
- A20. **Volume:** up to 50 orders/sales per day; the app must stay fast with 100,000 orders (several years).
- A21. **Reference phone:** Android 10 or newer, 4 GB RAM, about 2023 mid-range.
- A22. **No analytics or tracking** sends shop or customer data to third parties.
- A23. **A quick backup clears the reminder** (added with change #1, 2026-11-29). The reminder counts a backup of either kind; Settings also shows the date of the last full backup, so the owner sees when photos were last saved. Not forced, no second reminder for full backups — confirm.
- A24. **App-open lock is asked again on a new phone** (added with change #2, 2026-11-29). After a restore at first-run setup the app-open lock switch is shown (default on) instead of copying the old phone's value, because the lock depends on the new phone's own fingerprints and screen lock — confirm.

Owner's decisions 2026-11-29 (settled, `PROJECT_STATE.md`): privacy PIN exactly 4 digits; backup reminder default monthly, never forced; app-open lock uses the phone's own biometrics / screen lock, on/off in Settings, default on, and any fingerprint enrolled on the phone opens the app (owner informed); `/change` #1 optional quick backup (data only); `/change` #2 restore from backup at first-run setup.

## Open decisions
- ~~Backup destination reachable from Iran (with VPN) and from abroad~~ — resolved 2026-11-29: no backup service; the owner shares the file himself.
- Label printer model and how it receives labels (bitmap vs commands), Persian font embedding in PDF — model settled (Xprinter XP-365B, 2026-11-29); bitmap method and PDF fonts in Phase 3 ADRs, waiting for the architecture gate.
- Local storage engine and the ADR replacing the default "Supabase as main database" — Phase 3 ADRs proposed, waiting for the architecture gate.
- ~~Whether an app-open lock is wanted~~ — resolved 2026-11-29: yes, with the phone's fingerprint/screen lock.
- ~~How a forgotten privacy PIN is reset~~ — resolved 2026-11-29: through the phone's screen lock.
- ~~Supplier credit (A13) and the sale-recognition rule (A2)~~ — resolved 2026-11-29: both accepted.

## Revision 2026-11-29
Aligned with the settled decisions in `PROJECT_STATE.md`.
- Scope: backup row rewritten (file via share sheet, no cloud, no encryption); app-open lock row added.
- Success measures: backup measure restated as "file shared".
- Accepted defaults: round-6 "cloud for backups" marked superseded.
- A15 and A16 marked superseded with the 2026-11-29 decisions; status line for A1–A22 added.
- Open decisions: resolved items struck through.

## Revision 2026-11-29 (changes #1, #2)
- Scope: backup row (full + optional quick backup, monthly default, never forced, restore of either kind also at first-run setup); app-open lock row (phone biometrics, on/off, default on, any enrolled fingerprint); new row "PIN exactly 4 digits".
- Success measures: backup measure counts either kind.
- Assumptions: A23 (quick backup clears the reminder) and A24 (app-open lock asked again on a new phone) added; owner's decisions of 2026-11-29 listed.
