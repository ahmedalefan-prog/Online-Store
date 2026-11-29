# Sitemap — Online Store

One user (the owner). "Privacy" column: what changes while privacy mode is on (see `product-brief.md` A15, `requirements.md` FR-62..64, SEC-03). Bottom navigation has 5 tabs: Home, Orders, Quick sale, Products, More.

## Screens

| ID | Screen [Arabic label] | Purpose | Reached from | Privacy mode |
|---|---|---|---|---|
| S01 | First-run setup [الإعداد الأول] | Shop name, logo, phone, address; language; currency; 4-digit privacy PIN and auto-lock time; app-open lock (default on); backup reminder interval (default monthly; no backup password); pointer to Excel import. Step 1 secondary action "بازیابی از نسخهٔ پشتیبان" (restore a full or quick backup, then only PIN + app-lock steps) | First launch, or after "start fresh" | — |
| S02 | Home [الرئيسية] | Today's sales and gross profit, new orders waiting, low stock count, debts due today, last backup date and kind (full/quick) and overdue banner (opens full/quick choice), privacy toggle, quick actions (new order, quick sale) | Tab | Profit hidden |
| S03 | Search [بحث] | One box: product name, barcode, customer name or phone; results grouped by type | Header on every screen | Cost hidden |
| S04 | Orders [الطلبات] | List with filters: status (new / delivered / cancelled), payment (unpaid / partial / paid), source, date | Tab, Home | — |
| S05 | New / edit order [طلب جديد] | Customer, items by size/colour, line and invoice discount, delivery fee, source, notes; save reserves stock | Orders, Home, Customer | Line cost/margin hidden |
| S06 | Order detail [تفاصيل الطلب] | Lines, totals, payments, balance, status; actions: record payment, installment plan, invoice, mark delivered, cancel, return/exchange | Orders, Customer, Search | Profit hidden |
| S07 | Invoice preview [معاينة الفاتورة] | Persian PDF preview; share via share sheet; save to file | Order detail, Quick sale | Never shows cost |
| S08 | Quick sale [بيع سريع] | Camera scanner + cart, discounts, payment method(s), optional customer (required for credit), save | Tab, Home | Cost hidden |
| S09 | Record payment [تسجيل دفعة] (sheet) | Amount, method (cash/card/transfer), optional reference, date; void with reason | Order detail, Customer, Debts | — |
| S10 | Installment plan [خطة الأقساط] | Split the remaining balance into installments with amounts and due dates | Order detail | — |
| S11 | Return / exchange [مرتجع / تبديل] | Pick lines and quantities, restock yes/no, refund method, or exchange for other variants with price difference | Order detail, Search | Cost hidden |
| S12 | Products [المنتجات] | List with photo, price, total stock; filters: category, low stock, archived | Tab | Cost hidden |
| S13 | Product detail / edit [المنتج] | Name, category, price, photos (main + per colour), variant grid (size × colour) with stock, reserved, price override, barcode, low-stock threshold; archive | Products, Search | Average cost hidden |
| S14 | Stock history [حركة المخزون] | Every stock movement of a variant (sale, reservation, purchase, return, adjustment) with date and reference | Product detail | Unit costs hidden |
| S15 | Stock adjustment [تعديل المخزون] (sheet) | Set counted quantity or +/− with reason (count, damage, gift, lost) | Product detail, Stock history | — |
| S16 | Low stock [نقص المخزون] | Variants at or below threshold, with "add to purchase" | Home, Products filter | — |
| S17 | Categories & size systems [الفئات والمقاسات] | Categories; each with its size system (letters, numbers, free) and ordered size values | More, Product edit | — |
| S18 | Customers [الزبائن] | List with balance owed; filter: has debt, overdue | More, Home | — |
| S19 | Customer detail [الزبون] | Contact, address, orders, payments, balance, installments; actions: new order, record payment, prepare WhatsApp reminder | Customers, Order, Search | — |
| S20 | Debts due [الديون المستحقة] | Installments due today / overdue / next 7 days; one-tap reminder and record payment | Home, More | — |
| S21 | Suppliers [الموردون] | List and add/edit supplier | More | — |
| S22 | Supplier detail [المورد] | Contact and purchase history | Suppliers | Purchase amounts hidden |
| S23 | New purchase [استلام بضاعة] | Supplier, lines (variant, quantity, unit cost), extra costs, payment method; save raises stock and updates average cost; offer to print labels | Suppliers, Low stock, More | Screen locked (needs PIN) |
| S24 | Purchase detail [تفاصيل الشراء] | Lines and totals of a saved purchase | Supplier detail, Stock history | Screen locked |
| S25 | Expenses [المصاريف] | List by date and category; add expense (amount, category, method, note) | More, Close the day | — |
| S26 | Close the day [إغلاق اليوم] | Sales and payments by method, refunds, expenses, gross and net profit, expected vs counted cash, cash taken out; confirm close; past closes | Home, More | Profit hidden |
| S27 | Reports [التقارير] | Daily / range: sales, payments by method, profit, top products, stock quantity and value, debts outstanding; export Excel | More | Profit, cost, stock value hidden |
| S28 | Label printing [طباعة الملصقات] | Choose variants and copies (or from a purchase), preview a 40×30 mm label, print over Bluetooth, PDF sheet fallback | Product detail, Purchase, More | — (labels show sale price only) |
| S29 | Import / Export [استيراد / تصدير] | Import products from Excel (template download, preview, errors); export products, stock, orders, customers, payments, purchases, expenses to Excel | More, First-run | Exports omit cost/profit columns |
| S30 | Backup & restore [النسخ الاحتياطي] | Last backup date and kind, last full backup date, reminder interval (weekly/monthly, default monthly), two optional actions: full backup (data + photos) and quick backup (data only, ~10 MB), each an unencrypted file sent through the share sheet; restore from a picked file (either kind) | More, Home banner | — |
| S31 | Settings [الإعدادات] | Backup card (S30 summary with both backup actions), shop profile, language (Arabic/Persian), theme, currency (Toman/Rial), digits, low-stock default, privacy PIN change (4 digits), privacy auto-lock time, app-open lock on/off (phone biometrics / screen lock, default on), printer pairing, invoice footer | More | — |
| S32 | PIN prompt [رمز الخصوصية] (dialog) | Enter the 4-digit PIN to turn privacy mode off or open a locked screen | Privacy toggle, S23, S24 | — |
| S33 | More [المزيد] | Menu to S17–S31 | Tab | — |

Total: 33 screens (including 3 sheets/dialogs: S09, S15, S32). The barcode scanner is a camera panel inside S08 and also opens from S03, S05 and S23; it is a component, not a screen.

## Navigation map

```mermaid
flowchart TD
  S01[S01 First-run setup] --> S02
  S01 -. restore from backup, then PIN + app lock .-> S02
  subgraph Tabs
    S02[S02 Home]
    S04[S04 Orders]
    S08[S08 Quick sale]
    S12[S12 Products]
    S33[S33 More]
  end
  S02 --> S05[S05 New order]
  S02 --> S08
  S02 --> S16[S16 Low stock]
  S02 --> S20[S20 Debts due]
  S02 --> S26[S26 Close the day]
  S02 --> S30[S30 Backup]
  S02 --> S32[S32 PIN prompt]
  S04 --> S05
  S04 --> S06[S06 Order detail]
  S05 --> S06
  S06 --> S07[S07 Invoice preview]
  S06 --> S09[S09 Record payment]
  S06 --> S10[S10 Installment plan]
  S06 --> S11[S11 Return / exchange]
  S08 --> S07
  S08 --> S09
  S12 --> S13[S13 Product detail]
  S13 --> S14[S14 Stock history]
  S13 --> S15[S15 Stock adjustment]
  S13 --> S28[S28 Labels]
  S16 --> S23
  S33 --> S17[S17 Categories]
  S33 --> S18[S18 Customers]
  S18 --> S19[S19 Customer detail]
  S19 --> S05
  S19 --> S09
  S20 --> S19
  S33 --> S20
  S33 --> S21[S21 Suppliers]
  S21 --> S22[S22 Supplier detail]
  S22 --> S24[S24 Purchase detail]
  S33 --> S23[S23 New purchase]
  S23 --> S28
  S33 --> S25[S25 Expenses]
  S33 --> S26
  S33 --> S27[S27 Reports]
  S33 --> S28
  S33 --> S29[S29 Import / Export]
  S33 --> S30
  S33 --> S31[S31 Settings]
  S03[S03 Search] -.-> S06
  S03 -.-> S13
  S03 -.-> S19
```

Search (S03) is in the header of every screen.

## Revision 2026-11-29
Aligned with the settled decisions in `PROJECT_STATE.md`: S01 (no backup password; auto-lock time and app-open lock added), S30 (file via share sheet, restore from a picked file, no cloud), S31 (auto-lock time, app-open lock, theme, backup card). No screens added or removed.

## Revision 2026-11-29 (changes #1, #2)
- S01: restore-from-backup secondary action on step 1 (FR-71); PIN 4 digits; reminder default monthly. Navigation map: restore path S01 → S02.
- S02: last backup shows kind; banner opens full/quick choice (FR-67).
- S30/S31: full and quick backup actions (FR-66, FR-70); last full backup date; restore accepts either kind; app-open lock wording (SEC-10); PIN 4 digits.
- S32: 4 digits. Still 33 screens; the restore preview inside S01 reuses the S30/S31 restore confirmation, it is not a new screen.
