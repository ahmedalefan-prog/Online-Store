# User flows — Online Store

All data is on the phone, so every flow works with no internet unless it says otherwise (NFR-03). Only cloud backup/restore needs the network. Sharing (WhatsApp/Telegram) hands the file to the other app; if there is no network, that app queues the message, and this app's work is already saved.

Screen IDs refer to `sitemap.md`. Requirement IDs refer to `requirements.md`.

---

## F1 — WhatsApp / Telegram order
1. Owner taps **New order** (S02 or S04) and opens S05.
2. Picks the customer by name or phone, or adds one (name + phone).
3. Adds items: searches or scans the product, then picks size and colour. The available quantity is shown for each variant.
4. Optionally applies a line discount or an invoice discount (amount or %), and sets the delivery fee and the source (WhatsApp/Telegram).
5. Saves. The order is `new` / `unpaid`, and the stock of each line is **reserved** (available decreases, on-hand unchanged).
6. Records a full or partial payment (S09), or none.
7. Opens the invoice (S07) and shares the PDF through the share sheet to the customer's chat.
8. When the parcel goes out or is handed over, taps **Delivered**. Reserved stock is deducted and the sale counts in today's figures (A2).

Errors / edge paths:
- E1 Variant available < quantity → warning "only N available"; owner can lower the quantity or confirm to oversell (A9).
- E2 Customer phone already exists → offer the existing customer; no duplicate created.
- E3 Payment > balance → blocked: "amount exceeds the remaining balance N".
- E4 Owner leaves S05 without saving → draft kept; reopening S05 offers to resume it.
- E5 Order cancelled while `new` → reservation released; payments must be refunded or kept as customer credit before cancel completes.
- E6 Share sheet cancelled → nothing changes; invoice can be shared again from S06.

```mermaid
flowchart TD
  A[New order] --> B[Choose / add customer]
  B --> C[Add items: product, size, colour]
  C --> D{Enough available?}
  D -- no --> D1[Warn: only N available] --> D2{Oversell?}
  D2 -- no --> C
  D2 -- yes --> E
  D -- yes --> E[Discounts, delivery fee, source]
  E --> F[Save: status new, stock reserved]
  F --> G{Payment now?}
  G -- full/partial --> H[Record payment]
  G -- none --> I
  H --> I[Share PDF invoice via share sheet]
  I --> J[Mark delivered: stock deducted, sale counted]
  F -.-> X[Cancel: reservation released]
```

---

## F2 — In-store quick sale
1. Owner opens **Quick sale** (S08); the camera scanner opens.
2. Scans each item's label; each scan adds 1 unit of that variant to the cart (repeat scan = +1).
3. Optionally applies line/invoice discounts.
4. Chooses the payment method; may split between methods (e.g. part cash, part card).
5. If paid in full: saves with no customer. If not paid in full: a customer is required, and the rest becomes a debt (optionally an installment plan, F5).
6. Saves. Stock is deducted at once, and the sale counts today. Optional: share or print the invoice.

Errors / edge paths:
- E1 Barcode not found → "barcode not found", with options: search by name or create a product with this barcode.
- E2 Camera permission denied → explain why, and offer manual search; scanning stays off until permission is granted.
- E3 Poor light / damaged label → manual search by name.
- E4 Stock would go negative → same as F1-E1.
- E5 Payment < total and no customer → save blocked: "choose a customer for a credit sale".

```mermaid
flowchart TD
  A[Quick sale] --> B[Scan barcode]
  B --> C{Found?}
  C -- no --> C1[Search by name / create product] --> D
  C -- yes --> D[Add to cart]
  D --> B
  D --> E[Discounts]
  E --> F[Payment methods, split allowed]
  F --> G{Paid in full?}
  G -- yes --> H[Save: stock deducted]
  G -- no --> I{Customer chosen?}
  I -- no --> I1[Require customer] --> I
  I -- yes --> H
  H --> J[Optional: share / print invoice]
```

---

## F3 — Receive a purchase from a supplier
1. Owner opens **New purchase** (S23). If privacy mode is on, the PIN prompt (S32) appears first.
2. Chooses or adds the supplier.
3. Adds lines: existing variant (scan or search), or a new product/variant created inline; quantity; unit cost.
4. Optionally adds extra costs (e.g. shipping), spread over the lines by value.
5. Chooses the payment method (A13: paid at receipt).
6. Saves. On-hand stock rises, and each variant's weighted average cost is recalculated: `new_avg = (old_qty × old_avg + qty × unit_cost) / (old_qty + qty)`; if old_qty ≤ 0, `new_avg = unit_cost`.
7. The app offers **Print labels** for the received quantities (F7).

Errors / edge paths:
- E1 Unit cost 0 or empty → blocked: "enter the unit cost".
- E2 Unit cost above the product's sale price → warning, can continue.
- E3 Wrong purchase saved → cannot be deleted; correct with a reverse purchase (return to supplier) that lowers stock, with reason.

```mermaid
flowchart TD
  A[New purchase] --> P{Privacy on?}
  P -- yes --> P1[PIN prompt] --> B
  P -- no --> B[Choose supplier]
  B --> C[Add lines: variant, qty, unit cost]
  C --> D[Extra costs, payment method]
  D --> E[Save: stock up, average cost updated]
  E --> F{Print labels?}
  F -- yes --> G[F7 labels]
  F -- no --> H[Done]
```

---

## F4 — Return or exchange
1. Owner finds the order or sale (S06 via Orders or Search, or scan the item's barcode then pick the order).
2. Taps **Return / exchange** (S11) and picks the lines and quantities.
3. For each line: back to stock (yes) or damaged (no → stock movement "damaged").
4. **Return:** chooses the refund method (cash/card/transfer) or "keep as customer credit". The refund amount = price paid for the line after its share of discounts.
5. **Exchange:** adds the replacement variants; the app shows the difference to pay or to refund.
6. Saves. Revenue and cost of goods for the returned lines are reversed on **today's** date, using the cost recorded on the original line.

Errors / edge paths:
- E1 Quantity above what was sold minus what was already returned → blocked.
- E2 Order not delivered yet → use cancel or edit (A11), not return.
- E3 Refund larger than the cash expected in the drawer → warning only.

```mermaid
flowchart TD
  A[Find order / sale] --> B[Return / exchange]
  B --> C[Pick lines and quantities]
  C --> D{Restock?}
  D --> E{Return or exchange?}
  E -- return --> F[Refund method or customer credit]
  E -- exchange --> G[Add replacement items] --> H[Pay / refund difference]
  F --> I[Save: stock and profit reversed today]
  H --> I
```

---

## F5 — Record an installment payment, and send a reminder
Setup (once per order): in S06, **Installment plan** (S10) splits the remaining balance into N installments with due dates (default: equal amounts, monthly, starting in 30 days).

Payment:
1. Home shows "Debts due today: N" → S20 lists installments due today and overdue.
2. Owner taps an installment → **Record payment** (S09), pre-filled with the installment amount.
3. Enters the amount actually received and the method. The amount is applied to the oldest unpaid installment first (A12); any extra goes to the next one.
4. Saves. The order's payment status and the customer's balance update.

Reminder:
1. In S20 or S19, owner taps **WhatsApp reminder**.
2. The app prepares a Persian message (customer name, amount due, due date in Solar Hijri, shop name) and opens WhatsApp on that customer's chat with the text filled in.
3. The owner reads it and taps send in WhatsApp. The app records "reminder prepared" with the date.

Errors / edge paths:
- E1 WhatsApp not installed → copy the text to the clipboard and open the share sheet.
- E2 Customer has no phone → button disabled, with "add a phone number".
- E3 Phone number not in international form → the app normalises Iranian numbers (09… → +989…); other numbers must start with +.

```mermaid
flowchart TD
  A[Home: debts due today] --> B[Debts due list]
  B --> C{Action}
  C -- payment --> D[Record payment, prefilled] --> E[Apply to oldest installment] --> F[Balances updated]
  C -- reminder --> G{Phone + WhatsApp?}
  G -- yes --> H[Open WhatsApp with Persian text] --> I[Owner taps send]
  G -- no WhatsApp --> J[Copy text + share sheet]
  G -- no phone --> K[Ask to add phone]
```

---

## F6 — Close the day
1. Owner opens **Close the day** (S26) from Home or More.
2. The app shows, for today (Tehran time, A4): sales (gross, discounts, returns, net), payments received by method (cash/card/transfer), refunds, expenses by category, delivery fees, gross and net profit (hidden in privacy mode), and **expected cash** (A14).
3. Owner counts the drawer and enters **counted cash**; the app shows the difference.
4. If the difference is not 0, a note is required.
5. Owner enters **cash taken out** (optional).
6. Confirms. The day is closed and saved; the report can be exported (Excel) or shared (PDF).

Errors / edge paths:
- E1 Orders still `new` from today → listed as information; closing is not blocked.
- E2 Day already closed → shows the saved close; a transaction recorded after it appears in the next day.
- E3 Previous day not closed → offered first; can be skipped.

```mermaid
flowchart TD
  A[Close the day] --> B[Today's totals by method, expenses, profit]
  B --> C[Enter counted cash]
  C --> D{Difference = 0?}
  D -- no --> E[Note required]
  D -- yes --> F
  E --> F[Cash taken out]
  F --> G[Confirm: day closed]
  G --> H[Export / share report]
```

---

## F7 — Print labels
1. From a product (S13), a purchase (after F3), or More → **Labels** (S28).
2. Chooses variants and copies (default: the received quantity, or 1).
3. Previews the 40×30 mm label: shop name, product name, size, colour, price (Persian digits, current display currency), barcode with Latin digits under it.
4. Taps **Print**. The app connects to the paired Bluetooth printer and prints, showing progress "printed N of M".

Errors / edge paths:
- E1 No printer paired → open pairing in Settings (S31).
- E2 Printer off / out of range / Bluetooth off → "printer not reachable — turn it on and keep it within 5 m", with retry; printed count kept so retry continues from the next label.
- E3 Out of labels or cover open (if the printer reports it) → pause and show the cause.
- E4 Fallback → **PDF sheet** of labels to share or print elsewhere.

```mermaid
flowchart TD
  A[Choose variants + copies] --> B[Preview 40x30 label]
  B --> C{Printer paired?}
  C -- no --> C1[Pair in Settings] --> C
  C -- yes --> D[Print over Bluetooth]
  D --> E{Error?}
  E -- unreachable / paper --> F[Show cause, retry from next label]
  F --> D
  E -- none --> G[Done: N printed]
  B --> H[PDF label sheet fallback]
```

---

## F8 — Backup and restore
Scheduled backup:
1. At the chosen interval (weekly or monthly), when the phone has internet, the app uploads an encrypted backup (A16). It retries every 6 hours if it fails.
2. Home shows "Last backup: <date>". When overdue, a banner with **Back up now** appears.

Manual backup / export:
1. S30 → **Back up now** (cloud) or **Export to file** (encrypted file through the share sheet, e.g. to Drive, Telegram Saved Messages, a computer).

Restore (new phone, or after reinstall):
1. First run (S01) offers **Restore from backup**; or S30 → Restore.
2. Chooses the cloud backup or a file; enters the backup password.
3. The app shows the backup date and counts (products, orders, customers) and warns that current data will be replaced.
4. Confirms. Data is restored; the app restarts on Home.

Errors / offline paths:
- E1 No internet / VPN off / service unreachable → "backup failed: no connection to the backup service", kept as overdue; offer **Export to file**.
- E2 Wrong backup password → "wrong password"; after 5 failures wait 60 s.
- E3 Backup file damaged or from a newer app version → refuse with the reason; current data untouched.
- E4 Restore interrupted → current data untouched (restore is all-or-nothing).
- E5 Not enough phone storage → show the space needed.

```mermaid
flowchart TD
  A[Backup due or Back up now] --> B{Internet + service reachable?}
  B -- yes --> C[Upload encrypted backup] --> D[Last backup updated]
  B -- no --> E[Mark failed, retry in 6 h, banner on Home]
  E --> F[Offer Export to file]
  R[Restore] --> R1[Choose cloud or file] --> R2[Backup password]
  R2 --> R3{Valid?}
  R3 -- no --> R4[Show reason, data untouched]
  R3 -- yes --> R5[Show date + counts, confirm replace] --> R6[Restore all-or-nothing] --> R7[Home]
```

---

## F9 — Privacy mode toggle
1. Privacy mode is **on** when the app starts (A15). Cost, purchase prices, profit and stock value show as "••••".
2. To see them, owner taps the eye icon in the header → PIN prompt (S32) → correct PIN → privacy off.
3. To hide again: one tap on the eye icon (no PIN).
4. Privacy turns on by itself when the app has been in the background for 5 minutes, or when the phone locks.
5. While privacy is on, screens S23/S24 ask for the PIN, and every export and PDF omits cost and profit.

Errors / edge paths:
- E1 Wrong PIN → "wrong PIN"; after 5 wrong attempts, wait 30 s; doubling up to 15 minutes.
- E2 Forgotten PIN → reset after confirming the phone's screen lock (open decision in the brief).

```mermaid
flowchart TD
  A[App start: privacy ON] --> B[Tap eye]
  B --> C[PIN prompt]
  C --> D{Correct?}
  D -- no --> E[Count failure, back-off after 5] --> C
  D -- yes --> F[Privacy OFF: cost/profit visible]
  F --> G{Tap eye, or 5 min in background, or phone locked}
  G --> A
```
