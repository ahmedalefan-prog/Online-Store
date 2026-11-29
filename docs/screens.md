# Screen specs — Online Store (prototype stage)

Source: `sitemap.md` (S01–S33), `user-flows.md` (F1–F9), `data-model.md`, `requirements.md`.
Stage: **Phase 2 prototype.** Layout, content order, actions and flow are being judged. Styling is neutral (system font, greys, one accent). No visual direction yet.
Revision 1. Update after each round of user feedback; keep a change list at the bottom.

---

## 0. Prototype-wide rules

| Topic | Rule |
|---|---|
| Reference size | 390 × 844. Must also hold at 360 × 640 and 412 × 915 (NFR-14). One-hand use: primary actions in the lower half. |
| Direction and language | `<html dir="rtl">` always. Default UI language Persian (`fa`); switch to Arabic (`ar`) in S31 applies at once, and `?lang=fa\|ar` forces it for screenshots. Every string lives in one i18n file with both languages. |
| Digits | `fa` = Persian digits ۰–۹, `ar` = Arabic-Indic ٠–٩, setting "Latin" = 0–9. Barcodes, phone numbers and order numbers sit in an isolated LTR run (`<bdi dir="ltr">`) so they never reorder. Barcode text under a label is always Latin. |
| Money | Whole Toman, thousands separator, unit label "تومان" (`ar`: "تومان" too). Rial option multiplies by 10 everywhere. Never show decimals. |
| Dates | Solar Hijri only, format `۱۴۰۵/۰۹/۰۸`, weekday name when it helps ("یکشنبه ۸ آذر"). Prototype clock is **frozen at 1405/09/08, Sunday, 14:30 (Tehran)** so fixtures stay coherent. |
| Demo banner | Thin fixed strip on every page: "نموذج تجريبي — البيانات وهمية" (fa: "نسخه آزمایشی — داده‌ها نمونه است"). Tapping it opens a small panel: reset data, language, privacy on/off without PIN, sample PIN `1234`. |
| Data | `app/lib/fixtures/`. Forms validate and save to an in-memory store; reload resets. Derived totals (stock, balances, payment status) are computed from the store, except the Home and Close-the-day headline numbers, which are fixed constants in section 4 so the two screens always agree. |
| Privacy | Privacy is **on at load**. Hidden values are **not rendered** (SEC-03): show "••••", and the real number must not be in the DOM. `?privacy=off` starts unlocked. Header eye icon toggles (off needs PIN, on is one tap). |
| `?state=` | Each P1 screen lists the states it must be able to show through `?state=<name>`. Unknown values fall back to the normal state. |
| Offline | The app is local and makes no network requests (NFR-03, NFR-18). No "loading" states are needed. Backup builds a file and hands it to the share sheet; it does not need the network either. Every screen still gets an *empty* and *error* state where the spec says so. |
| Header (all tab screens) | Start side: screen title. End side: search icon (opens S03), privacy eye. Detail screens: back arrow (mirrors in RTL) at the start side instead of the title block. |
| Confirmations | Any action that changes money or stock and cannot be undone names the object and the action in the button ("ثبت تحویل سفارش ۱۰۴۸"), never "تایید". |
| Sheets | S09 and S32 are bottom sheets over the current screen, opened through `?sheet=payment` / `?sheet=pin` and by buttons. |

### Priority legend
- **P1**: clickable with real behaviour on fixtures. 18 screens + 2 sheets.
- **P2**: one shared placeholder page (title, purpose in one sentence, bullet list of its content from the sitemap, note "صفحه نمونه، در مرحله بعد ساخته می‌شود"). Reachable from every place the sitemap says it is reached from. 13 screens.

### Screen index

| ID | Screen | Pri | Route | Reached from |
|---|---|---|---|---|
| S01 | First-run setup | **P1** (promoted in v5) | `/setup` | First launch; More footer link "نمایش راه‌اندازی اولیه" |
| S02 | Home | **P1** | `/` | Tab |
| S03 | Search | P2 | `/search` | Header search icon |
| S04 | Orders | **P1** | `/orders` | Tab, Home |
| S05 | New / edit order | **P1** | `/orders/new`, `/orders/1048/edit` | Orders, Home, Customer, "+" |
| S06 | Order detail | **P1** | `/orders/[number]` | Orders, Customer, Search |
| S07 | Invoice preview | **P1** | `/orders/[number]/invoice` | Order detail, Quick sale |
| S08 | Quick sale | **P1** | `/quick-sale` | Tab, Home, "+" |
| S09 | Record payment (sheet) | **P1** | `?sheet=payment` | Order detail, Customer, Debts |
| S10 | Installment plan | **P1** | `/orders/[number]/installments` | Order detail |
| S11 | Return / exchange | **P1** | `/orders/[number]/return` | Order detail |
| S12 | Products (includes the low-stock view S16) | **P1** | `/products`, `/products?filter=low` | Tab, Home |
| S13 | Product detail / variants | **P1** | `/products/[id]` | Products, Search |
| S14 | Stock history | P2 | `/products/[id]/history` | Product detail |
| S15 | Stock adjustment (sheet) | P2 | `?sheet=adjust` | Product detail |
| S16 | Low stock | merged into S12 | `/products?filter=low` | Home, Products filter |
| S17 | Categories and size systems | P2 | `/categories` | More |
| S18 | Customers | P2 | `/customers` | More, Home |
| S19 | Customer detail | **P1** | `/customers/[id]` | Customers, Order, Debts, Search |
| S20 | Debts due | **P1** | `/debts` | Home, More |
| S21 | Suppliers | P2 | `/suppliers` | More |
| S22 | Supplier detail | P2 | `/suppliers/[id]` | Suppliers |
| S23 | New purchase (receive goods) | **P1** | `/purchases/new` | More, Low stock, Suppliers |
| S24 | Purchase detail | P2 | `/purchases/[id]` | Supplier detail |
| S25 | Expenses | **P1** | `/expenses` | More, Close the day |
| S26 | Close the day | **P1** | `/close-day` | Home, More |
| S27 | Reports | P2 | `/reports` | More |
| S28 | Label printing | **P1** | `/labels` | Product, Purchase, More |
| S29 | Import / Export | P2 | `/import-export` | More |
| S30 | Backup and restore | P2 (summary card is P1 inside S31) | `/backup` | More, Home banner |
| S31 | Settings | **P1** | `/settings` | More |
| S32 | PIN prompt (sheet) | **P1** | `?sheet=pin` | Privacy toggle, S23 |
| S33 | More | **P1** | `/more` | Tab |

P1 screens (Rev 1): S02, S04, S05, S06, S07, S08, S10, S11, S12, S13, S19, S20, S23, S25, S26, S28, S31, S33 (18) + sheets S09, S32. S01 was promoted to P1 later (spec below, matches prototype v5).
P2 screens (Rev 1): S03, S14, S15, S17, S18, S21, S22, S24, S27, S29, S30 and S16 (a filter of S12 in the prototype).

---

## 1. Global navigation

**Bottom tab bar, 5 tabs, with a floating "+" button.**

| Position (start → end in RTL) | Tab | Why it is a tab |
|---|---|---|
| 1 | خانه / الرئيسية — Home | Daily start point; today's numbers, what needs attention |
| 2 | سفارش‌ها / الطلبات — Orders | WhatsApp/Telegram orders are the main workload; list is opened many times a day |
| 3 (centre, visually larger) | فروش سریع / بيع سريع — Quick sale | Shop-floor task with a 15 s target (NFR-02); must be one tap from anywhere |
| 4 | محصولات / المنتجات — Products | Stock lookup while talking to a customer |
| 5 | بیشتر / المزيد — More | Everything else (customers, debts, purchases, expenses, close day, settings) |

**"+" button**: a circular floating action at the end-bottom corner, above the tab bar, on Home, Orders, Products and Customers lists only. It opens a small sheet of creation actions: سفارش جدید (S05), فروش سریع (S08), دریافت کالا (S23, PIN if privacy on), ثبت هزینه (S25 with the add form open), محصول جدید (S13 in create mode). It is a shortcut to *create*, not navigation, so it is not a sixth tab.

Justification:
- The sitemap fixes five tabs and puts Quick sale among them. Orders and Quick sale are the two actions repeated all day, so they get tabs; creating anything else is rarer and sits behind "+".
- Recording a customer's debt payment or adding an expense happens a few times a day: reachable from Home cards and More, no tab needed.
- Keeping five tabs avoids hiding anything behind a hamburger. More is a plain list, grouped (see S33).
- Tab bar hidden on S05, S08, S23, S28 (full-screen working screens with their own bottom action bar) to give the cart and the save button room.

---

## 2. Shared components (prototype-level)

| Component | Behaviour |
|---|---|
| Money value | Number + "تومان". When it is a cost/profit value and privacy is on: "••••" with the same width, not rendered. |
| Status chip | Text + icon, never colour alone. Order: جدید / تحویل‌شده / لغو‌شده. Payment: پرداخت‌نشده / بخشی پرداخت / پرداخت‌شده. |
| Variant picker | Sheet inside S05/S08/S11/S23: pick product → grid of size (rows) × colour (columns), each cell shows available quantity; cells at 0 are marked but selectable (oversell path). |
| Customer picker | Sheet with search box (name or phone, digits normalised), recent customers, "مشتری جدید" row (name + phone). Existing phone → inline "این شماره قبلاً ثبت شده: <name>. استفاده شود؟" |
| Scanner panel (mock) | Dark panel with frame and hint "بارکد را داخل کادر بگیرید". Under it, a row **"شبیه‌سازی اسکن"** with 4–5 fixture barcodes as chips (tap = scan). Torch and "جستجوی دستی" buttons. States: ready, permission denied, barcode not found. |
| Empty state | One line saying what is missing + one button naming the action. |
| Toast | Bottom, 3 s, says what happened and offers "بازگردانی" where undo is allowed (it never is for money; then no undo). |
| Placeholder page (P2) | See priority legend. |

---

## 3. Screen specs

Format per screen: Purpose · Entry · Content (priority order) · Primary action · Secondary actions · States · Fixtures · Notes.
Persian is the default text. Arabic equivalents go in the i18n file.

### S01 First-run setup — P1 — `/setup`

- **Purpose:** get a fresh install ready in under 2 minutes (FR-61).
- **Entry:** first launch; More footer link "نمایش راه‌اندازی اولیه". Full-screen, no tab bar, step counter "مرحلهٔ n از ۵" with a progress strip.
- **Steps:**
  1. **مشخصات فروشگاه**: logo (optional, printed on the invoice), shop name (required), phone (LTR), address. Below the form, a secondary (outlined) action **بازیابی از نسخهٔ پشتیبان** with the line "اگر از قبل فایل پشتیبان دارید (گوشی جدید یا نصب دوباره)" (change #2, FR-71).
  2. **زبان و واحد پول**: فارسی | العربية (note "فاکتور همیشه فارسی چاپ می‌شود"); تومان | ریال with a sample amount.
  3. **رمز حریم خصوصی**: new **4-digit** PIN + repeat (must match; exactly 4 dots, SEC-01); one line saying a forgotten PIN is reset with the phone's lock; **قفل خودکار حریم خصوصی** chips ۱ · ۵ (default) · ۱۵ · ۳۰ · ۶۰ دقیقه · «فقط هنگام راه‌اندازی دوباره»; hint that any minute value can be typed later in S31.
  4. **قفل و پشتیبان‌گیری**: switch «قفل هنگام باز کردن برنامه» (default on; "با اثر انگشت یا قفل صفحهٔ گوشی. هر اثر انگشتی که روی این گوشی ثبت شده باشد برنامه را باز می‌کند."); **یادآوری پشتیبان‌گیری** chips هفتگی · ماهانه (**default ماهانه**), with the line "پشتیبان یک فایل است که خودتان با واتساپ، تلگرام یا هر برنامهٔ دیگر می‌فرستید. فایل رمزگذاری نشده است. فقط یادآوری می‌کنیم، اجباری نیست." **No backup password.**
  5. **آماده‌اید**: summary of every choice (PIN shown as ••••) and a note that everything can be changed in Settings and products can be imported from Excel (S29).
- **Restore path (from step 1, F8 "Restore at first run"):**
  - R1 phone file picker (mock sheet listing two files: `store-backup-2026-11-24.zip` full, and a quick one; the quick file name is set by the architect in ADR-004, the prototype uses `store-backup-data-2026-11-28.zip`).
  - R2 **preview**: "نسخهٔ پشتیبان ۱۴۰۵/۰۹/۰۳ · کامل" (or "· سریع، بدون عکس"); counts: محصول ۴۰ · سفارش ۲۵ · مشتری ۴۸۰; for a quick backup the line "عکس‌ها در این فایل نیستند؛ بعداً می‌توانید عکس اضافه کنید"; buttons **بازیابی این نسخه** and «انصراف» (back to step 1).
  - R3 progress "در حال بازیابی…" with the size, no cancel once started.
  - Then only the steps still needed, counter "مرحلهٔ n از ۲": **رمز حریم خصوصی** (step 3 content; auto-lock chips preselected from the file) → **قفل برنامه** (only the app-open lock switch, default on; the reminder interval comes from the file and is shown as a read-only line "یادآوری: ماهانه، از نسخهٔ پشتیبان"). Last button **ورود به برنامه** → Home with the toast "اطلاعات بازیابی شد".
  - Shop profile, language and currency are taken from the file and not asked.
- **Primary action:** «بعدی» per step; last step **ورود به برنامه** → Home with a success toast. «قبلی» from step 2 (in the restore path, «قبلی» never returns to the preview: data is already restored).
- **States:** `?step=1..5`, `filled` (fixture values), `pin-mismatch` (step 3: "دو رمز یکسان نیستند", next disabled), `pin-short` (fewer than 4 digits: next disabled, "رمز باید ۴ رقم باشد"), step 1 with empty name (next disabled, reason "برای ادامه نام فروشگاه را وارد کنید"; the restore action stays enabled), `restore-picker`, `restore-preview` (full), `restore-preview-quick`, `restore-invalid` ("این فایل نسخهٔ پشتیبان این برنامه نیست" / "فایل آسیب دیده است" / "ابتدا برنامه را به‌روز کنید"; back to step 1), `restore-running`, `restore-pin` (`?step=restore-pin`: PIN step after restore, also the resume state after a kill, E8), `restore-lock` (app-lock step after restore).
- **Notes:** restore inside S01 was added by `/change` #2 (2026-11-29). The S31 «بازیابی از فایل» path stays for a phone in use. Home stays unreachable until the PIN is set (FR-71).

### S02 Home — P1 — `/`

- **Purpose:** in 5 seconds: how the day is going, and what needs doing now.
- **Entry:** tab 1; app start.
- **Content, in order:**
  1. Backup banner (only when overdue; a reminder, never blocking): "آخرین پشتیبان‌گیری ۱۰ روز پیش بود" + button "پشتیبان‌گیری" → small sheet with the two S31 actions: **پشتیبان کامل (داده + عکس)** with its size and **پشتیبان سریع (فقط داده، حدود ۱۰ مگابایت)**; each builds the file and opens the share sheet (FR-67).
  2. **Today's sales** (net, large) and **gross profit** beside it (profit shows "••••" in privacy). Subline: "۳ فروش امروز · ۴ سفارش ثبت‌شده" and today's Solar date.
  3. Attention cards, each one tappable, with a count: سفارش‌های جدید (3) → S04 filtered "جدید"; بدهی‌های امروز و معوق (۳ قسط · ۱٬۴۰۰٬۰۰۰ تومان) → S20; کمبود موجودی (۷ مورد) → S12 low filter.
  4. Quick actions row: **سفارش جدید**, **فروش سریع** (two large buttons).
  5. Last orders (3 rows: number, customer, total, status chips) with "همه سفارش‌ها".
  6. Footer line: "آخرین پشتیبان‌گیری: ۱۴۰۵/۰۹/۰۳ · کامل" (or "· سریع").
  7. Link "بستن حساب امروز" → S26 (also shows if yesterday is not closed: "حساب دیروز بسته نشده").
- **Primary action:** سفارش جدید (S05). (Quick sale is a tab.)
- **Secondary:** privacy eye, search, each attention card, close the day.
- **States:** `normal` (default). `privacy` is default (profit hidden); `?privacy=off` shows profit. `backup-overdue` (banner on, last backup 1405/08/28, fixture interval weekly), `backup-choice` (banner sheet open with full/quick). `empty` (fresh install: zeros, cards hidden, one line "هنوز فروشی ثبت نشده" + buttons "افزودن محصول" and "ثبت اولین سفارش"). `day-closed` (card replaced by "حساب امروز بسته شد، ساعت ۲۱:۴۰").
- **Fixtures:** section 4.1 constants.
- **Notes:** no chart in the prototype. Attention cards disappear when their count is zero.

### S04 Orders — P1 — `/orders`

- **Purpose:** see what needs action (unpaid or not yet delivered) and find any order.
- **Entry:** tab 2; Home card; customer detail.
- **Header:** title, search icon, "فیلتر" button (icon + label, count badge), privacy eye. See "List pattern" below.
- **Content:** one segmented control with counts: **باز** (default: not delivered, or money still owed; cancelled excluded) · **تحویل‌شده** · **لغوشده**. Rows grouped by Solar date under small muted day headers (no card chrome). Floating "+" → S05.
- **Row (2 lines):** line 1 customer name (walk-in quick sales: "فروش حضوری") + total at the end; line 2 muted: `#۱۰۵۲ | تلگرام | ۱ کالا`, plus an age hint ("۲ روز") for open orders older than 1 day, and at the end ONE pill only when something is outstanding: "پرداخت‌نشده" (orange), "۶۰۰٬۰۰۰ مانده" for partial (orange), "منتظر تحویل" (blue, paid but not delivered). Complete orders carry no pill.
- **Filter sheet groups:** وضعیت تحویل (جدید · تحویل‌شده), وضعیت پرداخت (پرداخت‌نشده · بخشی · پرداخت‌شده), منبع (واتساپ · تلگرام · حضوری · اینستاگرام), تاریخ (امروز · ۷ روز اخیر · این ماه).
- **Primary action:** سفارش جدید. **Secondary:** tap row → S06.
- **States:** `normal` (باز tab), `?tab=delivered`, `?tab=cancelled`, `?search=open` (field replaces the title; `&find=` pre-fills), `?sheet=filter` (sheet open), `?pay=unpaid&source=whatsapp` (filters active: summary row + badge), `?status=new` (Home card: delivery filter "جدید"), `empty` ("هنوز سفارشی ثبت نشده" + "ثبت اولین سفارش"), `no-results` ("سفارشی با این فیلتر پیدا نشد" + "پاک کردن فیلترها"). Privacy: no change.
- **Fixtures:** section 4.5.

#### List pattern (Orders, Products, Customers, Suppliers, Expenses, Debts, Categories)

- **No permanent search field, no chip strip.** The header search icon swaps the title row for an inline search field (autofocus, ✕ clears the text, the back arrow closes it and clears the query). Global search (`/search`) is reached from Home and More, not from list headers.
- **One "فیلتر" button** in the header opens a bottom sheet with all filters grouped (choices apply live; footer: "پاک کردن" + "نمایش n نتیجه"). It shows a count badge when filters are active. With an add button next to it, the filter shows as an icon only (aria-label keeps the full name) so the header fits at 360 px.
- **Active filters** appear as ONE summary row under the header ("۲ فیلتر فعال: پرداخت‌نشده، واتساپ" + "پاک کردن"). Nothing is shown when no filter is active.
- **At most one segmented control** per list for the primary split (Orders: باز / تحویل‌شده / لغوشده; Expenses: امروز / این ماه).
- **Header add button** stays labelled but short ("+ جدید"; aria-label has the full name, e.g. "مشتری جدید").
- Per screen: Products (search; filter: وضعیت موجودی کمبود/بایگانی‌شده, دسته), Customers (search; filter: دارای بدهی, معوق), Suppliers and Categories (search only), Expenses (search; filter: دسته, روش پرداخت), Debts (search; filter: سررسید امروز, معوق, ۷ روز آینده).
- Components: `app/components/ListBar.tsx` (`ListHeader`, `FilterSheet`, `ActiveFilters`).

### S05 New / edit order — P1 — `/orders/new`, `/orders/1048/edit`

- **Purpose:** record a WhatsApp/Telegram order in under 60 s (F1, NFR-01). Full-screen, no tab bar.
- **Entry:** Orders, Home, Customer detail (customer pre-filled), "+" sheet.
- **Content, in order:**
  1. Header: "سفارش جدید" + close (draft is kept) .
  2. **Customer** row: empty = "انتخاب مشتری" (opens picker); filled = name, phone, balance owed if any (e.g. "بدهی فعلی: ۱٬۲۰۰٬۰۰۰ تومان").
  3. **Items**: "افزودن کالا" (search or scan icon, opens variant picker). Each line: photo thumb, name, size · colour, quantity stepper, unit price, line total, "تخفیف" link (amount or %), remove. Line warning if available < qty: "فقط ۱ عدد موجود است" with a "ادامه با موجودی منفی" toggle (E1).
  4. **Source** chips: واتساپ (default) · تلگرام · اینستاگرام · حضوری · دیگر.
  5. **Delivery fee** (number), **invoice discount** (amount or %), **notes**.
  6. **Summary**: items subtotal, line discounts, invoice discount, delivery fee, **total**. In privacy mode no cost or margin lines; with privacy off a "سود این سفارش" line appears under the summary.
  7. Sticky bottom bar: total + button **ثبت سفارش و رزرو موجودی**.
- **Primary action:** ثبت سفارش و رزرو موجودی → saves as new/unpaid, shows success sheet "سفارش ۱۰۵۳ ثبت شد، موجودی رزرو شد" with buttons **ثبت پرداخت** (S09), **ارسال فاکتور** (S07), **بازگشت به سفارش‌ها**.
- **Secondary:** save draft by leaving; scan icon opens scanner panel; "ویرایش" mode (for `new` orders) changes the button to "ذخیره تغییرات" and adds "لغو سفارش" (confirmation sheet; if payments exist: choose "بازپرداخت" or "اعتبار مشتری", E5).
- **States:** `empty` (no customer, no lines; save disabled with reason line "یک کالا اضافه کنید"), `draft` (`?state=draft`: banner "پیش‌نویس ناتمام دارید: ۲ کالا" with "ادامه" / "شروع تازه"), `oversell` (line 1 shows the warning), `duplicate-phone` (new customer with 09121234567 → existing customer offered), `error` (save with no customer: "مشتری را انتخاب کنید"), `privacy` (default, margin hidden), `privacy-off`.
- **Fixtures:** customers (4.3), products (4.2) with مانتو کتان یقه‌دار مشکی L available 1 for the oversell state.
- **Notes:** order number assigned on save (next = ۱۰۵۳).

### S06 Order detail — P1 — `/orders/[number]`

- **Purpose:** the one place to see and act on an order or quick sale.
- **Entry:** Orders list, Customer detail, Search, S05 success sheet, S08 success.
- **Content, in order:**
  1. Title "سفارش ۱۰۴۲" + two chips: status, payment. Customer (tappable → S19), source, Solar date.
  2. **Money box**: total · paid · **remaining** (large when > 0). Installment line if a plan exists: "۳ قسط · قسط بعدی ۱۴۰۵/۰۹/۰۸ · ۴۰۰٬۰۰۰ تومان".
  3. **Lines**: thumb, name, size · colour, qty × price, discount, line total. Returned quantities noted ("۱ مرجوع شد"). Cost and margin per line only when privacy is off.
  4. **Payments**: rows with date, method, amount, reference; voided ones struck through with reason.
  5. Totals breakdown (subtotal, discounts, delivery fee, total). With privacy off: "بهای تمام‌شده" and "سود ناخالص".
  6. Notes, timeline (ثبت، تحویل).
  7. Action bar (changes by state, see below).
- **Primary action by state:**
  - `new`: **تحویل سفارش** (confirmation sheet: "تحویل سفارش ۱۰۴۸؟ ۲ کالا از موجودی کسر می‌شود و فروش امروز ثبت می‌شود"; success: chip changes, toast).
  - `delivered` with remaining > 0: **ثبت پرداخت** (S09).
  - `delivered` and paid: **ارسال فاکتور** (S07).
- **Secondary:** ثبت پرداخت, ارسال فاکتور, ایجاد خطة اقساط (when remaining > 0, S10), ویرایش (new only), لغو سفارش (new only), مرجوعی / تعویض (delivered only, S11), "ارسال یادآوری واتساپ" (when remaining > 0).
- **States:** `new-unpaid` (#1048), `new-partial` (#1047), `delivered-partial-with-plan` (#1042, default), `delivered-paid` (#1049), `quick-sale` (#1050, no customer, no delivery action), `cancelled` (#1040, read-only, reason shown), `returned` (`?state=returned`, #1044 with a return line), `not-found` ("این سفارش پیدا نشد" + "بازگشت به سفارش‌ها"). Privacy default hides cost/profit lines (they are absent, not masked rows).
- **Fixtures:** section 4.5.

### S07 Invoice preview — P1 — `/orders/[number]/invoice`

- **Purpose:** show the A5 Persian invoice and hand it to the share sheet.
- **Entry:** S06, S05 success sheet, S08 success.
- **Content:** page preview, centred on a grey backdrop, scrollable: logo, shop name, phone, address; "فاکتور شماره ۱۰۴۲" and Solar date; customer; table (کالا، سایز، رنگ، تعداد، قیمت واحد، تخفیف، مبلغ); invoice discount, delivery fee, total, paid, remaining; installment table if any; footer text. Persian digits always, even when the UI is Arabic. No cost, no profit (also when privacy is off).
- **Primary action:** **ارسال فاکتور** → mock share sheet listing واتساپ, تلگرام, «ذخیره در فایل», «کپی»; choosing one shows toast "فاکتور برای واتساپ آماده شد" (nothing is sent by the app; the toast says so).
- **Secondary:** ذخیره PDF.
- **States:** `normal`; `share-cancelled` (sheet closed, nothing changes, toast absent); `no-installments`; `long` (20 lines, two pages with page indicator).
- **Fixtures:** shop profile (4.1).

### S08 Quick sale — P1 — `/quick-sale`

- **Purpose:** sell in the shop in under 15 s (NFR-02, F2). Full-screen, no tab bar, close button at the start side.
- **Entry:** tab 3, Home button, "+" sheet.
- **Content, in order:**
  1. **Scanner panel** (top, about 35% of height) with torch, manual search, and the "شبیه‌سازی اسکن" chips.
  2. **Cart**: line per variant: name, size · colour, quantity stepper, price, line total; repeat scan = quantity +1 (line flashes). Swipe or "×" removes. "تخفیف" per line.
  3. Empty cart hint: "با اسکن بارکد برچسب، کالا اضافه می‌شود".
  4. **Totals**: subtotal, discount (amount or %), **total** (large).
  5. **Payment**: method chips نقد · کارت · انتقال; amount field per method pre-filled with the total; "+ تقسیم پرداخت" adds a second method row; remaining shown ("باقی‌مانده: ۰"). If remaining > 0, a customer row appears and becomes required ("برای فروش نسیه، مشتری را انتخاب کنید").
  6. Sticky bar: total + **ثبت فروش**.
- **Primary action:** ثبت فروش. Success sheet: "فروش ۱۰۵۳ ثبت شد" with **فاکتور** (S07), **فروش جدید**, **جزئیات** (S06).
- **Secondary:** manual search (opens variant picker), customer, discount, split payment.
- **States:** `ready` (default, empty cart), `with-items` (`?state=cart`: 2 lines), `permission-denied` (panel replaced by explanation "برای اسکن، دسترسی دوربین لازم است" + buttons "اجازه دوربین" and "جستجوی دستی"; scanning chips hidden), `not-found` (`?state=not-found` or scanning `2000000099999`: sheet "بارکد ۲۰۰۰۰۰۰۰۹۹۹۹۹ پیدا نشد" with **جستجو با نام** and **ساخت محصول با این بارکد**, the latter opens S13 create mode with barcode filled), `credit-blocked` (paid less than total, no customer: save disabled, reason shown under button), `oversell` (stock warning on a line).
- **Fixtures:** scan chips (4.2): `2000000010017` مانتو کتان مشکی S, `2000000010024` مانتو کتان مشکی M, `2000000030052` شلوار جین ۴۰, `2000000070011` شال ابریشمی گل‌دار قرمز, `2000000099999` unknown.
- **Notes:** the camera is never really opened in the prototype; say so in the panel ("دوربین در نسخه آزمایشی شبیه‌سازی شده").

### S09 Record payment — P1 sheet — `?sheet=payment`

- **Purpose:** record a payment against an order or an installment; void a wrong one.
- **Entry:** S06, S19, S20, S08 (split payment is inline there instead).
- **Content:** title "ثبت پرداخت برای سفارش ۱۰۴۲"; remaining balance line; **amount** field (pre-filled with installment amount when opened from S20/installment; digits of any kind accepted); method chips نقد · کارت · انتقال; reference field (shown for انتقال: "کد پیگیری یا ۴ رقم آخر کارت"); date (default today, Solar picker, can be changed); note.
- **Primary action:** **ثبت پرداخت ۴۰۰٬۰۰۰ تومان** (label updates with the amount).
- **Secondary:** "بستن". In the payments list of S06 each row has "ابطال" → small sheet with required reason and button "ابطال پرداخت ۱۰ آذر".
- **States:** `normal`, `invalid-amount` (amount > remaining: "مبلغ از باقی‌مانده بیشتر است (۱٬۲۰۰٬۰۰۰ تومان)", button disabled), `empty-amount` (disabled with reason), `installment-allocation` (after save a line "به قسط ۱ اختصاص یافت · قسط ۲ نیز ۱۰۰٬۰۰۰ تومان پرداخت شد" when the amount spills), `void` (reason required), `success` (sheet becomes "پرداخت ثبت شد · باقی‌مانده ۸۰۰٬۰۰۰ تومان").
- **Fixtures:** order #1042 and installments (4.5).

### S10 Installment plan — P1 — `/orders/[number]/installments`

- **Purpose:** split the remaining balance into installments (F5 setup).
- **Entry:** S06 "ایجاد خطة اقساط". Full-screen with back arrow.
- **Content:** remaining balance (large); number of installments stepper (1–24, default 3); first due date (default +30 days, Solar picker); interval chips ماهانه · ۱۵ روزه; generated list of rows (number, due date, amount, editable); live check "مجموع اقساط = باقی‌مانده" or "۵۰٬۰۰۰ تومان اختلاف دارد".
- **Primary action:** **ثبت ۳ قسط برای سفارش ۱۰۴۲**.
- **States:** `default` (3 × 400,000 for 1,200,000), `sum-mismatch` (save disabled, difference shown), `existing-plan` (read-only list with paid marks, button "تغییر خطة اقساط" disabled with reason "قسط پرداخت‌شده دارد"), `no-balance` ("این سفارش باقی‌مانده ندارد").
- **Fixtures:** order #1043 (delivered, remaining 1,200,000, no plan yet) as the default entry; #1042 for the existing-plan state.

### S11 Return / exchange — P1 — `/orders/[number]/return`

- **Purpose:** return or exchange delivered lines (F4). Full-screen.
- **Entry:** S06 (delivered orders only).
- **Content, in order:** segmented control **مرجوعی | تعویض**; lines list with "قابل برگشت: n" and a stepper; per selected line a "برگشت به موجودی" switch (off = «معیوب/خراب»); refund amount per line (price after the line's share of discounts); for return: refund method chips نقد · کارت · انتقال · «اعتبار مشتری»; for exchange: "افزودن کالای جایگزین" (variant picker) and the difference box ("باید پرداخت شود ۱۵۰٬۰۰۰ تومان" / "باید بازپرداخت شود …"); reason field (optional); sticky summary.
- **Primary action:** **ثبت مرجوعی ۴۵۰٬۰۰۰ تومان** / **ثبت تعویض و دریافت ۱۵۰٬۰۰۰ تومان** (label follows mode). Confirmation names order and amount.
- **States:** `return` (default), `exchange` (`?mode=exchange`), `qty-exceeded` (blocked: "حداکثر ۱ عدد قابل برگشت است"), `not-delivered` (order #1048: "سفارش هنوز تحویل نشده؛ برای تغییر آن از ویرایش یا لغو استفاده کنید"), `cash-warning` (refund larger than expected drawer cash: warning only).
- **Fixtures:** order #1046 (روسری ×2, 10% invoice discount; returning 1 refunds 405,000). `returned` and `not-delivered` states use #1044 and #1048.

### S12 Products (and the low-stock view S16) — P1 — `/products`, `/products?filter=low`

- **Purpose:** find a product and its stock; see what is running out.
- **Entry:** tab 4, Home low-stock card, search results.
- **Content:** search box; chips دسته (all categories), «کمبود موجودی (۷)», «بایگانی‌شده»; list rows: main photo, name, category, price, **total stock** with "n عدد" and a low-stock marker (icon + text "کم" when any variant is low); with privacy off a second value line "میانگین بها" appears. "+" → S13 create mode.
- **Low-stock view** (`filter=low`): the list becomes variant rows: product name, size · colour, available / threshold, and the button **افزودن به خرید** per row (and a header button "افزودن همه به خرید") → S23 with those variants as lines (PIN first if privacy is on). This replaces S16 in the prototype; flagged in section 6.
- **Primary action:** tap row → S13. **Secondary:** filters, "+" create product, low view → add to purchase.
- **States:** `normal` (40 products), `empty` (no products: "هنوز محصولی ندارید" + buttons "افزودن محصول" and "وارد کردن از اکسل" (→ S29 P2)), `no-results`, `low` (7 variants), `low-empty` ("همه کالاها موجودی کافی دارند"), `archived`.
- **Fixtures:** 4.2.

### S13 Product detail / variants — P1 — `/products/[id]`, `/products/new`

- **Purpose:** see and edit one product with its size × colour grid (FR-02, FR-03).
- **Entry:** S12, search, S08 not-found ("ساخت محصول با این بارکد" opens create mode).
- **Content, in order:**
  1. Photo strip (main + per colour; swipe) with "افزودن عکس".
  2. Name, category (with its size system), **sale price**; with privacy off: average cost and margin.
  3. **Variant grid**: rows = sizes of the category's system in order, columns = colours. Each cell: on-hand (main number), reserved (small), low marker. Tapping a cell opens a variant sheet: barcode (Latin digits, LTR), price override, threshold, on-hand, reserved, available, button **ثبت شمارش موجودی** (opens S15 placeholder) and link «تاریخچه حرکت» (S14 placeholder). Header action "افزودن رنگ / سایز".
  4. Settings: default low-stock threshold, notes.
  5. Links: «چاپ برچسب» (S28 with this product), «تاریخچه موجودی» (S14).
  6. Archive button (secondary, bottom): "بایگانی محصول" with confirmation that nothing is deleted.
- **Primary action:** **ذخیره محصول** (sticky) in edit/create; in view state the bar shows **چاپ برچسب**.
- **Secondary:** adjust stock, add variants, archive.
- **States:** `view` (default, editable inline), `create` (`/products/new`: empty form, category chosen first so sizes appear; grid generation "ساخت ۱۲ تنوع" from selected sizes × typed colours), `dup-barcode` ("این بارکد برای «شلوار جین مام‌استایل · ۴۰ آبی روشن» ثبت شده است"), `low-stock` (some cells flagged), `archived` (read-only banner + "بازگردانی"), `privacy` default (cost and margin not present), `privacy-off`, `invalid` (price empty: message under the field).
- **Fixtures:** `p-001` مانتو کتان یقه‌دار (4 sizes × 3 colours, full matrix in 4.2); `p-003` شلوار جین (sizes 36–46 even values) to show the number system.

### S19 Customer detail — P1 — `/customers/[id]`

- **Purpose:** the customer's debt, installments and history in one place (F5 reminder).
- **Entry:** S18 (P2), order detail, Debts, Search.
- **Content, in order:**
  1. Name, phone (LTR run, tap-to-call icon), city.
  2. **Balance box**: "بدهی: ۱٬۲۰۰٬۰۰۰ تومان" (large) and "اعتبار: ۰". If no debt: "بدهی ندارد".
  3. **Installments** list: number, due date, amount, paid, state chip (سررسید امروز · معوق ۱۴ روز · آینده · پرداخت‌شده). Each overdue/due row: buttons **ثبت پرداخت** and **یادآوری واتساپ**.
  4. Orders list (number, date, total, chips).
  5. Payments list (date, method, amount).
  6. Address and notes.
- **Primary action:** **ثبت پرداخت** (S09 pre-filled with the oldest unpaid installment). **Secondary:** سفارش جدید (S05, customer pre-filled), یادآوری واتساپ, ویرایش مشتری.
- **WhatsApp reminder (mock):** sheet with the prepared Persian text for review: "سلام مریم جان، قسط ۱ سفارش ۱۰۴۲ به مبلغ ۴۰۰٬۰۰۰ تومان در تاریخ ۱۴۰۵/۰۹/۰۸ سررسید می‌شود. بوتیک یاس" and button **باز کردن واتساپ**; then toast "پیام آماده شد؛ ارسال با خود شماست" and a "یادآوری آماده شد ۱۴۰۵/۰۹/۰۸" line is added to the customer.
- **States:** `debtor` (مریم حسینی, default), `overdue` (زهرا کریمی), `no-debt` (سارا احمدی after payment), `no-phone` (پریسا قاسمی: reminder button disabled with "ابتدا شماره تلفن را اضافه کنید"), `no-whatsapp` (`?state=no-whatsapp`: text copied, share sheet, toast), `empty` (new customer with no orders: "هنوز سفارشی ندارد" + "سفارش جدید").
- **Fixtures:** 4.3, 4.5, 4.6.

### S20 Debts due — P1 — `/debts`

- **Purpose:** collect today's and overdue installments quickly (F5).
- **Entry:** Home card, More.
- **Content:** summary strip (count and total of due + overdue); three groups with headers: **سررسید امروز**, **معوق**, **۷ روز آینده**; each row: customer name, order number, installment n of N, due date, amount, "معوق ۱۴ روز" chip for overdue; row buttons **ثبت پرداخت** (S09, pre-filled) and **یادآوری واتساپ** (the reminder sheet from S19). Tap name → S19.
- **Primary action:** ثبت پرداخت (per row). **Secondary:** reminder, open customer.
- **States:** `normal` (fixtures: 1 today, 2 overdue, 1 next 7 days), `empty` ("امروز قسط سررسیدی ندارید"), `no-phone` row (reminder disabled with hint), `after-payment` (row moves out with toast).
- **Fixtures:** 4.6.

### S23 New purchase (receive goods) — P1 — `/purchases/new`

- **Purpose:** raise stock and set cost when goods arrive (F3). Locked while privacy is on. Full-screen.
- **Entry:** More, "+" sheet, S12 low view, S22 (P2).
- **Content, in order:**
  1. **Lock state first** (privacy on): the PIN sheet S32 opens over a dim screen "برای ثبت خرید، رمز حریم خصوصی لازم است". Cancel returns to the previous screen.
  2. Supplier row (picker with "تأمین‌کننده جدید").
  3. **Lines**: "افزودن کالا" (scan or variant picker, or "کالای جدید" inline: name, category, size, colour, price); each line: name, size · colour, quantity stepper, **unit cost** field, line total, current average cost small ("میانگین فعلی ۱٬۶۵۰٬۰۰۰ → جدید ۱٬۷۱۰٬۰۰۰" updates live).
  4. Extra costs (amount, note) with note "بین ردیف‌ها به نسبت مبلغ تقسیم می‌شود".
  5. Payment method chips نقد · کارت · انتقال (paid at receipt).
  6. Summary: lines total, extra, **total**. Warning chip on any line with cost above sale price.
  7. Sticky bar **ثبت خرید و افزایش موجودی**.
- **Primary action:** ثبت خرید و افزایش موجودی → success sheet "خرید ثبت شد؛ موجودی ۲۰ عدد بالا رفت" with **چاپ برچسب ۲۰ عدد** (S28 with the received quantities) and **پایان**.
- **Secondary:** remove line, add extra cost.
- **States:** `locked` (default, privacy on), `unlocked` (`?privacy=off`), `empty-lines` (save disabled: "یک کالا اضافه کنید"), `cost-missing` (E1: "بهای واحد را وارد کنید", save blocked), `cost-above-price` (warning, save allowed), `from-low-stock` (`?from=low`: 7 lines pre-filled quantity 5, cost empty).
- **Fixtures:** supplier `پوشاک آراز` 09123456780 (4.4), lines for مانتو کتان مشکی M, L (qty 10 each, cost 1,710,000).

### S25 Expenses — P1 — `/expenses`

- **Purpose:** record costs and see today's and the month's.
- **Entry:** More, "+" sheet, S26.
- **Content:** period header with total ("آذر ۱۴۰۵: ۱۲٬۸۵۰٬۰۰۰ تومان") and chips (امروز · این ماه); category totals row (اجاره، حمل‌ونقل، حقوق، قبوض، سایر); list grouped by date: category icon + name, note, method, amount; voided rows struck through. Floating "افزودن هزینه" opens the add sheet: amount, category chips, method, date (default today), note.
- **Primary action:** **ثبت هزینه** (in sheet, label includes amount: "ثبت هزینه ۳۵۰٬۰۰۰ تومان").
- **Secondary:** void ("ابطال با ذکر دلیل"), edit categories (links to P2 text).
- **States:** `normal`, `empty` ("هنوز هزینه‌ای ثبت نشده" + "افزودن هزینه"), `add-open` (`?sheet=add`), `invalid` (amount empty or 0), `closed-day-note` (today closed: info line "ثبت جدید به فردا اضافه می‌شود"). Not hidden in privacy mode (A15).
- **Fixtures:** 4.7.

### S26 Close the day — P1 — `/close-day`

- **Purpose:** produce the day's report and reconcile cash in under 2 minutes (F6).
- **Entry:** Home, More. Full-screen with back arrow.
- **Content, in order:**
  1. Date header "حساب ۱۴۰۵/۰۹/۰۸ (یکشنبه)" and, if yesterday is open, a notice "حساب دیروز بسته نشده · بستن دیروز" (can be skipped).
  2. **Sales**: gross sales, discounts, returns, **net sales**, delivery fees.
  3. **Payments received by method**: نقد, کارت, انتقال; refunds by method.
  4. **Expenses** by category with total.
  5. **Profit**: gross profit, net profit (both "••••" in privacy).
  6. **Cash**: opening cash, expected cash (with a "چطور محاسبه شد؟" expander: opening + cash in − cash refunds − cash expenses − cash to suppliers), **counted cash** input, difference (live, with sign and word "کسری" / "اضافی" / "مطابق"), note (required if difference ≠ 0), **cash taken out** input, next opening cash line.
  7. Information: "۳ سفارش جدید هنوز تحویل نشده (بسته شدن حساب را مانع نمی‌شود)".
  8. Sticky **بستن حساب ۱۴۰۵/۰۹/۰۸**.
  9. Link "حساب‌های بسته‌شده قبلی" (list of 5 past closes, read-only rows).
- **Primary action:** بستن حساب ۱۴۰۵/۰۹/۰۸ → confirmation sheet naming the date and the difference; success view "حساب بسته شد" with **اشتراک‌گذاری PDF** and **خروجی اکسل** (mock toasts).
- **States:** `open` (default), `difference-no-note` (button disabled with reason "برای اختلاف، توضیح بنویسید"), `matched` (difference 0), `closed` (`?state=closed`: values frozen, banner "این حساب ساعت ۲۱:۴۰ بسته شد"), `previous-open`, `privacy` (profit rows show "••••"; they are not in the DOM), `privacy-off`. Totals in this screen otherwise stay visible (A15).
- **Fixtures:** 4.8.

### S28 Label printing — P1 — `/labels`

- **Purpose:** preview and print 40 × 30 mm labels (F7). Full-screen.
- **Entry:** S13, S23 success sheet, More.
- **Content, in order:**
  1. Source line ("از خرید ۲۰ عدد مانتو کتان" or "انتخاب دستی").
  2. **Label preview** (physical 4:3 ratio, to scale): shop name, product name, "سایز M · مشکی", **price in Persian digits with unit**, barcode image, Latin digits under it (LTR).
  3. Variant list with a copies stepper each (default = received quantity, or 1); "افزودن کالا".
  4. Printer status row: "چاپگر: Xprinter XP-365B · متصل" (fixture name) / "متصل نیست".
  5. Sticky **چاپ ۲۰ برچسب**; secondary **ساخت PDF برچسب‌ها**.
  6. Progress view after printing starts: "چاپ شد ۴ از ۲۰" with bar and cancel.
- **Primary action:** چاپ n برچسب.
- **States:** `ready` (default), `no-printer` ("چاپگری جفت نشده است" + button "جفت‌کردن چاپگر" → S31 printer row; print disabled), `printing` (progress at 4/20), `unreachable` (`?state=unreachable`, stops at #4: "چاپگر در دسترس نیست — آن را روشن کنید و تا ۵ متر نزدیک بیاورید" + **ادامه از برچسب ۵**), `paper-out`, `done` ("۲۰ برچسب چاپ شد"), `pdf` (PDF sheet preview), `empty` (no variants chosen: print disabled with reason). Labels show only sale price; privacy has no effect.
- **Fixtures:** printer name and barcodes from 4.2.

### S31 Settings — P1 — `/settings`

- **Purpose:** shop profile, language, currency, privacy, printer, and the backup summary.
- **Entry:** More.
- **Content, in order (grouped list):**
  1. **Backup card** (the S30 summary): overdue notice when due (reminder only); "آخرین پشتیبان‌گیری: ۱۴۰۵/۰۹/۰۳ · کامل"; when the latest is quick, a second line "آخرین پشتیبان کامل: ۱۴۰۵/۰۸/۲۰" (or "هنوز پشتیبان کامل نگرفته‌اید"); after a share, the file name (LTR) and "فرستاده‌شده به <app>"; **یادآوری پشتیبان‌گیری** chips هفتگی · ماهانه (default ماهانه). Two actions, same visual weight order: **پشتیبان کامل و ارسال** (subline "داده‌ها و عکس‌ها · حدود ۴۱۰ مگابایت") as the primary button, and **پشتیبان سریع و ارسال** (subline "فقط داده‌ها، بدون عکس · حدود ۱۰ مگابایت") as the secondary button (change #1, FR-70). Sizes are estimates from the current data. Both build an unencrypted file, then open the phone's share sheet (واتساپ، تلگرام، گوگل درایو، ایمیل، ذخیره در فایل‌های گوشی…). Help line "…با منوی اشتراک‌گذاری گوشی… می‌فرستید. فایل رمزگذاری نشده است. هیچ‌کدام اجباری نیست." Then the text button **بازیابی از فایل** (phone file picker → preview with date, kind and counts → confirmation "اطلاعات فعلی برنامه با اطلاعات این فایل جایگزین می‌شود. این کار برگشت ندارد." → «جایگزینی و بازیابی»; for a quick file the preview adds "عکس‌ها در این فایل نیستند؛ عکس‌های فعلی گوشی حفظ می‌شوند", FR-72). No password anywhere, no cloud service.
  2. **Language**: فارسی | العربية (switches the whole UI at once, preview of a sample line).
  3. **Theme**: مطابق گوشی | روشن | تاریک (added in v5).
  4. **Currency**: تومان | ریال (preview "۲۵۰٬۰۰۰ تومان" ↔ "۲٬۵۰۰٬۰۰۰ ریال").
  5. **Digits**: محلی (Persian/Arabic) | لاتین.
  6. **Privacy**: change PIN (opens S32 flow, needs current PIN; new PIN exactly 4 digits); **قفل خودکار حریم خصوصی** chips ۱ · ۵ · ۱۵ · ۳۰ · ۶۰ دقیقه · «فقط هنگام راه‌اندازی دوباره», plus a «دقیقهٔ دلخواه» field (1–1,440, error outside the range) and a line explaining the current choice (FR-63); switch **قفل هنگام باز کردن برنامه** (default on; "با اثر انگشت یا قفل صفحهٔ گوشی", SEC-10) with the note line under it "هر اثر انگشتی که روی این گوشی ثبت شده باشد برنامه را باز می‌کند."
  7. **Printer**: paired printer row with "جفت‌کردن چاپگر" (mock list of 2 devices).
  8. **Shop profile**: name, phone, address, invoice footer, «ذخیرهٔ مشخصات فروشگاه».
  9. Low-stock default (2).
- **Primary action:** each control saves immediately with a toast. The backup button is the one prominent button.
- **States:** `normal`, `backup-running` (pressed button shows "در حال ساخت فایل (۱۸۰ مگابایت)…" with fixed width; the other backup button is disabled), `backup-quick-running` ("در حال ساخت فایل سریع (۹ مگابایت)…"), `backup-share` (share sheet open with the file name and size), `backup-ok` (file name + "فرستاده‌شده به واتساپ", last line "· کامل"), `backup-quick-ok` (last line "· سریع" + the "آخرین پشتیبان کامل" line), `backup-cancelled` (share sheet closed: "فایل ارسال نشد؛ پشتیبان‌گیری ثبت نشد"), `backup-failed` (`?state=backup-failed`: "ساخت فایل پشتیبان انجام نشد: فضای خالی گوشی کافی نیست" + hint "پشتیبان سریع جای کمتری لازم دارد"), `backup-overdue`, `restore-picker` (file picker sheet open), `restore-preview` / `restore-preview-quick` (date, kind, counts; quick adds the photos line), `auto-lock-invalid` (custom minutes empty or out of range), `pin-change` (needs current PIN, then new PIN twice), `language-ar` (whole page flips to Arabic). Privacy: PIN change is allowed only after PIN entry.
- **Fixtures:** shop profile and printer (4.1).

### S32 PIN prompt — P1 sheet — `?sheet=pin`

- **Purpose:** turn privacy off, or open a locked screen (F9).
- **Entry:** header eye (when privacy on), S23, S24, S31 PIN change.
- **Content:** title "رمز حریم خصوصی را وارد کنید"; line saying why ("برای دیدن بهای تمام‌شده و سود"); exactly 4 dots (SEC-01); numeric pad (digits follow the digit setting, input accepts all three); "رمز را فراموش کرده‌اید؟" link → phone screen-lock check, then a new PIN (SEC-04, settled 2026-11-29).
- **Primary action:** **نمایش اطلاعات مالی** (when opened from the eye) / **باز کردن خرید** (from S23): label names what opens. The PIN is always 4 digits, so the sheet submits automatically at the 4th digit (the app too, not only the prototype).
- **States:** `entry`, `wrong` (dots shake and text "رمز اشتباه است · ۴ تلاش باقی مانده"), `locked-out` (`?state=locked`: "۳۰ ثانیه صبر کنید" with countdown, pad disabled), `success` (sheet closes, header eye changes to the "visible" icon, toast "حریم خصوصی خاموش شد، با یک ضربه دوباره روشن می‌شود").
- **Fixtures:** PIN `1234`.

### S33 More — P1 — `/more`

- **Purpose:** reach everything that is not a tab.
- **Entry:** tab 5.
- **Content, grouped list (icon + label + small value):**
  - **فروش و مشتری**: مشتریان (۴۸۰, S18), بدهی‌های سررسید (۳ قسط, S20)
  - **موجودی**: دسته‌ها و سایزها (S17), کمبود موجودی (۷, S12 low), دریافت کالا / خرید (S23, lock icon when privacy on), تأمین‌کنندگان (S21), چاپ برچسب (S28)
  - **حساب**: هزینه‌ها (S25), بستن حساب امروز (S26), گزارش‌ها (S27)
  - **داده**: ورود / خروج اکسل (S29), پشتیبان‌گیری (S30)
  - **تنظیمات** (S31)
  - Footer: "نمایش راه‌اندازی اولیه" (S01 placeholder), app version.
- **Primary action:** none; it is a menu. Rows carrying a count show it at the end side.
- **States:** `normal`, `privacy` (purchase row shows a lock icon; reports row shows "بخشی پنهان" hint), `backup-overdue` (backup row shows a warning icon + "۱۰ روز پیش").

---

## 4. Fixture data

All text Persian, numbers stored as integers (Toman). Digits are rendered per the digit setting. Prices are plausible 2026 Iranian retail prices; they are fixtures, not market claims.

### 4.1 Shop, constants, today

- Shop: **بوتیک یاس**, phone 021-88001234, address "تهران، خیابان ولیعصر، نرسیده به میدان ونک، پلاک ۱۲۸", footer "کالای فروخته‌شده تا ۷ روز با فاکتور قابل تعویض است." Printer: Xprinter XP-365B (fixture name only).
- Today: 1405/09/08, 14:30. Backup reminder in the fixtures set to **weekly** (the shipped default is monthly, FR-65; weekly is used so the overdue state is reachable with these dates); last backup 1405/09/03, kind full (variant `backup-overdue`: 1405/08/28; variant `backup-quick-ok`: last quick 1405/09/08, last full 1405/08/20). Estimated sizes: full 410 MB, quick 9 MB. PIN 1234. Opening cash 1,000,000.
- **Home constants:** net sales today **5,850,000**; gross profit today **2,700,000**; sales count 3; orders registered today 4; new orders waiting **3** (#1047, #1048, #1052); low stock **7**; due today + overdue **3 installments, 1,400,000**; next-7-days 1 installment 350,000.

### 4.2 Products (40 in total: the 14 below plus 26 generated variations of the same shape across the same 7 categories)

Categories and size systems: مانتو (حروفی S–XL), شلوار (عددی ۳۶–۴۶), بلوز (حروفی), لباس مجلسی (حروفی), کفش (عددی ۳۶–۴۱ used subset), شال و روسری (فری‌سایز), کیف و اکسسوری (فری‌سایز).

| ID | Name | Category | Price | Avg cost | Sizes | Colours |
|---|---|---|---|---|---|---|
| p-001 | مانتو کتان یقه‌دار | مانتو | 2,850,000 | 1,650,000 | S M L XL | مشکی، کرمی، سرمه‌ای |
| p-002 | مانتو لینن جلوباز | مانتو | 3,200,000 | 1,900,000 | S M L XL | زیتونی، بژ |
| p-003 | شلوار جین مام‌استایل | شلوار | 2,100,000 | 1,200,000 | ۳۶ ۳۸ ۴۰ ۴۲ ۴۴ ۴۶ | آبی روشن، مشکی |
| p-004 | شلوار پارچه‌ای راسته | شلوار | 1,750,000 | 980,000 | ۳۶ ۳۸ ۴۰ ۴۲ ۴۴ | مشکی، طوسی |
| p-005 | بلوز حریر آستین‌بلند | بلوز | 1,350,000 | 720,000 | S M L XL | سفید، شیری، سبز نعنایی |
| p-006 | پیراهن مجلسی ساتن | لباس مجلسی | 4,900,000 | 2,800,000 | S M L | زمردی، مشکی |
| p-007 | شال ابریشمی گل‌دار | شال و روسری | 800,000 | 430,000 | فری‌سایز | قرمز، آبی، سبز |
| p-008 | روسری نخی ساده | شال و روسری | 450,000 | 230,000 | فری‌سایز | مشکی، سرمه‌ای، خاکستری، کرمی |
| p-009 | کیف دوشی چرم مصنوعی | کیف و اکسسوری | 1,950,000 | 1,050,000 | فری‌سایز | مشکی، قهوه‌ای |
| p-010 | کفش کتانی سفید | کفش | 3,400,000 | 2,000,000 | ۳۶ ۳۷ ۳۸ ۳۹ ۴۰ ۴۱ | سفید |
| p-011 | صندل پاشنه‌دار | کفش | 2,750,000 | 1,500,000 | ۳۶ ۳۷ ۳۸ ۳۹ ۴۰ | مشکی، نقره‌ای |
| p-012 | گردنبند آبکاری طلا | کیف و اکسسوری | 390,000 | 160,000 | فری‌سایز | طلایی |
| p-013 | ست شال و دستکش زمستانی | کیف و اکسسوری | 620,000 | 330,000 | فری‌سایز | طوسی، آجری |
| p-014 | کاپشن کوتاه پفی | مانتو | 5,200,000 | 3,100,000 | S M L XL | شیری، مشکی |

Matrix for p-001 مشکی (on-hand / reserved): S 3/0, M 5/1, L 3/2 (**available 1**, used for the oversell warning), XL 0/0 (empty). کرمی: S 2/0, M 4/0, L 2/0 (low, threshold 2), XL 1/0 (low). سرمه‌ای: S 1/0 (low), M 3/0, L 4/0, XL 2/0 (low). Total stock p-001 = 33.
Low-stock variants (7): p-001 مشکی L, p-001 کرمی L, p-001 کرمی XL, p-001 سرمه‌ای S, p-001 سرمه‌ای XL, p-007 قرمز, p-003 مشکی ۴۶.
Barcodes (13 digits, Latin): p-001 مشکی S `2000000010017`, M `2000000010024`, L `2000000010031`; p-003 آبی روشن ۴۰ `2000000030052`; p-007 قرمز `2000000070011`; unknown `2000000099999`.
Photos: placeholder tiles with the product initial and colour swatch (no real images).
Other 26 products: generated names such as «مانتو جین دکمه‌دار»، «شلوار کتان بگ»، «بلوز یقه‌ایل»، «روسری ساتن»، «کفش کالج»، with the same fields; prices between 390,000 and 5,200,000.

### 4.3 Customers (10 in the picker, 480 shown in the More count)

| ID | Name | Phone | City | Note |
|---|---|---|---|---|
| c-001 | مریم حسینی | 09121234567 | تهران | owes 1,200,000, installment due today |
| c-002 | زهرا کریمی | 09351112233 | کرج | overdue 500,000 (14 days) |
| c-003 | سارا احمدی | 09197654321 | تهران | pays in full; installment 350,000 due 1405/09/12 (next 7 days) |
| c-004 | نرگس رضایی | 09904567890 | اصفهان | no debt, 6 orders |
| c-005 | فاطمه موسوی | 09128889900 | قم | no debt |
| c-006 | الهام صادقی | 09361234500 | شیراز | overdue 500,000 (6 days) |
| c-007 | مهسا نوری | 09133344556 | اصفهان | no debt |
| c-008 | الناز جعفری | 09011223344 | تبریز | owes 1,500,000 on #1043, no installment plan yet (S10 default entry) |
| c-009 | پریسا قاسمی | (no phone) | تهران | for the no-phone state |
| c-010 | شیدا توکلی | 09124445566 | تهران | new customer, no orders (empty state) |

Duplicate-phone demo: typing 09121234567 offers مریم حسینی.

### 4.4 Suppliers

`پوشاک آراز` 09123456780 (مانتو و شلوار), `شال و روسری نگین` 09351239988, `کفش ملیکا` 09127778800 — all in the picker; S21/S22 are P2.

### 4.5 Orders (25 in the list; the ones the screens depend on)

| # | Date | Customer | Source | Status | Payment | Total | Paid | Notes |
|---|---|---|---|---|---|---|---|---|
| 1053 | (next number) | | | | | | | assigned on save |
| 1052 | 1405/09/08 | الهام صادقی | تلگرام | جدید | پرداخت‌نشده | 2,100,000 | 0 | شلوار جین ۴۰ آبی روشن |
| 1051 | 1405/09/08 | — | حضوری (فروش سریع) | تحویل‌شده | پرداخت‌شده | 1,260,000 | 1,260,000 (کارت) | today |
| 1050 | 1405/09/08 | — | حضوری (فروش سریع) | تحویل‌شده | پرداخت‌شده | 1,890,000 | 1,890,000 (نقد) | today |
| 1049 | 1405/09/08 | سارا احمدی | واتساپ | تحویل‌شده | پرداخت‌شده | 3,270,000 | 3,270,000 (انتقال، پیگیری ۵۲۱۴) | see lines below |
| 1048 | 1405/09/07 | مریم حسینی | واتساپ | جدید | پرداخت‌نشده | 4,350,000 | 0 | see lines below |
| 1047 | 1405/09/07 | نرگس رضایی | تلگرام | جدید | بخشی | 3,200,000 | 600,000 (نقد، امروز) | مانتو لینن جلوباز زیتونی M ×1 |
| 1046 | 1405/09/06 | مهسا نوری | حضوری | تحویل‌شده | پرداخت‌شده | 810,000 | 810,000 (نقد) | default order for S11 |
| 1044 | 1405/09/03 | فاطمه موسوی | واتساپ | تحویل‌شده | پرداخت‌شده | 2,550,000 | 2,550,000 (کارت) | شلوار جین ۴۰ آبی روشن 2,100,000 + روسری نخی کرمی 450,000; the روسری was returned today (state `returned`) |
| 1043 | 1405/09/02 | الناز جعفری | واتساپ | تحویل‌شده | بخشی | 2,500,000 | 1,000,000 (نقد) | صندل پاشنه‌دار نقره‌ای ۳۸ ×1 = 2,750,000, line discount 250,000; remaining 1,500,000; no plan yet (S10 default entry, 3 × 500,000) |
| 1042 | 1405/09/01 | مریم حسینی | واتساپ | تحویل‌شده | بخشی | 3,650,000 | 2,450,000 (نقد 1,000,000 + انتقال 1,450,000) | مانتو کتان یقه‌دار کرمی M 2,850,000 + شال ابریشمی آبی 800,000; remaining 1,200,000; plan 3 × 400,000 |
| 1040 | 1405/08/30 | — | اینستاگرام | لغو‌شده | — | 1,350,000 | 0 | بلوز حریر سفید M; reason "مشتری منصرف شد" |

Exact lines for the orders not fully described above (all sums checked):
- **#1048** (new, unpaid, total 4,350,000): مانتو کتان یقه‌دار مشکی L ×1 at 2,850,000 with line discount 650,000 (effective 2,200,000); شال ابریشمی گل‌دار قرمز ×1 = 800,000; بلوز حریر آستین‌بلند سفید M ×1 = 1,350,000; delivery fee 0. 2,200,000 + 800,000 + 1,350,000 = 4,350,000. The مشکی L variant has on-hand 3, reserved 2 (this order is part of the 2), available 1: the oversell warning appears when the owner raises its quantity to 2.
- **#1049** (delivered today, paid, total 3,270,000): شلوار جین مام‌استایل ۴۰ آبی روشن ×1 = 2,100,000; بلوز حریر آستین‌بلند شیری L ×1 = 1,350,000; invoice discount 300,000; delivery fee 120,000. 3,450,000 − 300,000 + 120,000 = 3,270,000.
- **#1050** (quick sale today, total 1,890,000): کیف دوشی چرم مصنوعی قهوه‌ای ×1 = 1,950,000, line discount 60,000.
- **#1051** (quick sale today, total 1,260,000): بلوز حریر آستین‌بلند سفید M ×1 = 1,350,000, line discount 90,000.
- **#1052** (new, unpaid, total 2,100,000): شلوار جین مام‌استایل ۴۰ آبی روشن ×1.
- **#1046** (delivered 1405/09/06, total 810,000): روسری نخی ساده مشکی ×1 + سرمه‌ای ×1 = 900,000, invoice discount 90,000 (10%). Returning one scarf in S11 refunds **405,000** (450,000 minus its 45,000 share of the discount); this is the FR-33 example.
- **#1044 return today**: the روسری (450,000, no discount) is returned for a cash refund of 450,000. This is the "Returns" and "Refunds: نقد" line in S26 (4.8). It is not in #1046.

Today's discounts: 300,000 (#1049) + 60,000 (#1050) + 90,000 (#1051) = 450,000. Today's delivery fees: 120,000 (#1049). Today's goods before discounts: 3,450,000 + 1,950,000 + 1,350,000 = 6,750,000.

Remaining 14 list rows (to make 25): older delivered and paid orders numbered 1026–1041 (except 1040), dated between 1405/08/12 and 1405/09/01, with varied customers and sources. Orders #1036, #1038 and #1039 belong to the installment table in 4.6. Developer note: if any fixture total does not sum, fix the fixture file, never the screen; the Home and Close-the-day headline constants in 4.1 and 4.8 stay as stated.

### 4.6 Installments

| Order | Customer | # | Due | Amount | Paid | State |
|---|---|---|---|---|---|---|
| 1042 | مریم حسینی | 1/3 | 1405/09/08 | 400,000 | 0 | due today |
| 1042 | مریم حسینی | 2/3 | 1405/10/08 | 400,000 | 0 | future |
| 1042 | مریم حسینی | 3/3 | 1405/11/08 | 400,000 | 0 | future |
| 1038 | زهرا کریمی | 2/4 | 1405/08/25 | 500,000 | 0 | overdue 14 days |
| 1036 | الهام صادقی | 1/2 | 1405/09/02 | 500,000 | 0 | overdue 6 days |
| 1039 | سارا احمدی | 3/3 | 1405/09/12 | 350,000 | 0 | next 7 days |

Home count "۳ قسط · ۱٬۴۰۰٬۰۰۰" = 400,000 + 500,000 + 500,000. Customer balances (sum of unpaid installments, or of the remaining order balance when there is no plan): مریم 1,200,000; زهرا 1,500,000 (installment 2/4 overdue 500,000 + installments 3 and 4 future); الهام 1,000,000 (1/2 overdue + 2/2 future 500,000); سارا 350,000; الناز 1,500,000 (#1043, no plan). Developer: compute balances from installments and orders, not from a separate field. Orders #1036, #1038, #1039 are part of the 14 older rows in 4.5 (delivered, partial).

### 4.7 Expenses (آذر ۱۴۰۵, total 12,850,000)

| Date | Category | Amount | Method | Note |
|---|---|---|---|---|
| 1405/09/08 | حمل‌ونقل | 350,000 | نقد | پیک ارسال سفارش‌ها |
| 1405/09/05 | قبوض | 1,200,000 | انتقال | برق و اینترنت مغازه |
| 1405/09/01 | اجاره | 8,000,000 | انتقال | اجاره آذر |
| 1405/09/01 | حقوق | 3,300,000 | نقد | حقوق فروشنده نیمه‌وقت |

Sum check: 350,000 + 1,200,000 + 8,000,000 + 3,300,000 = 12,850,000.
Categories: اجاره، حمل‌ونقل، حقوق، قبوض، سایر.

### 4.8 Close the day, 1405/09/08 (constants)

| Line | Value (Toman) |
|---|---|
| Gross sales (before discounts) | 6,750,000 |
| Discounts | −450,000 (net goods sold 6,300,000) |
| Returns | −450,000 |
| **Net sales** (after returns) | **5,850,000** |
| Delivery fees (separate) | 120,000 |
| Payments in: نقد | 2,490,000 |
| Payments in: کارت | 1,260,000 |
| Payments in: انتقال | 3,270,000 |
| Refunds: نقد | 450,000 |
| Expenses | 350,000 (حمل‌ونقل, cash) |
| Cost of goods (after return reversal) | 3,150,000 |
| **Gross profit** | **2,700,000** (= 5,850,000 − 3,150,000) |
| **Net profit** | **2,470,000** (= 2,700,000 + 120,000 − 350,000) |
| Opening cash | 1,000,000 |
| **Expected cash** | **2,690,000** (= 1,000,000 + 2,490,000 − 450,000 − 350,000) |
| Counted cash (default input) | empty; `matched` state fills 2,690,000; `difference-no-note` fills 2,640,000 (shortfall 50,000) |

Past closes list: 1405/09/07 expected 3,100,000 counted 3,100,000; 09/06 difference −20,000 with note «خرد»; 09/05, 09/04, 09/03 matched.

---

## 5. Flow walk-through (F1–F9 on P1 screens)

| Flow | Walkable | Path in the prototype |
|---|---|---|
| F1 WhatsApp order | **Full** | Home/Orders → S05 (customer picker, scan or search, oversell warning, discounts, delivery fee, source) → save → success sheet → S09 payment → S07 invoice + share sheet → S06 "تحویل سفارش" → chips update, Home numbers stay as constants. Cancel with payment (E5) in S05 edit. |
| F2 Quick sale | **Full** | Tab 3 → S08 scanner mock → cart → split payment → credit-blocked state → customer → save → S07/S06. Unknown barcode and permission denied states included. |
| F3 Receive purchase | **Full** | More or S12 low → S32 PIN → S23 → save → "چاپ برچسب" → S28 preview and print. Supplier is a picker (S21/S22 are placeholders). |
| F4 Return / exchange | **Full** | S06 (delivered) → S11 return and exchange → save → S06 shows returned chip. The reversal appears in S26 only as the fixed constants. |
| F5 Installment and reminder | **Full** | Home card → S20 → S09 pre-filled → balance updates; reminder sheet (mock WhatsApp); setup via S06 → S10. Customer list S18 is a placeholder, so the customer is reached from S20, S06 or the S12-like search stub only. |
| F6 Close the day | **Full** | Home or More → S26 → counted cash → difference note → confirm → closed state and share mock. |
| F7 Print labels | **Full** | S13 or S23 or More → S28 with all printer states mocked. Pairing opens S31 printer row (mock list). |
| F8 Backup and restore | **Full (mocked native parts)** | Home banner (full/quick sheet) or S31 (full or quick button) → build file → mock share sheet (shared / cancelled / not enough space) → last backup updated with kind; reminder interval chips (default monthly); S31 «بازیابی از فایل» → mock file picker → preview with kind → replace confirmation; S01 step 1 «بازیابی از نسخهٔ پشتیبان» → picker → preview → restore → PIN → app lock → Home. No password, no cloud. |
| F9 App lock and privacy mode | **Full** | App opens private; eye → S32 → wrong PIN, lockout, success → values appear (S02, S06, S13, S26, S12) → eye again turns it back on; S23 locked; "N minutes in background" (the configured auto-lock time) and "close and reopen the app" are simulated by buttons in the demo-banner panel. |

---

## 6. Conflicts and gaps found in the documents

1. **Tab bar vs "+" action.** The sitemap puts Quick sale in the tab bar; the brief for this stage asks for a "+" action too. Resolved as above (quick sale stays a tab; "+" is a creation shortcut sheet). Confirm with the user.
2. **S16 Low stock** is a separate sitemap screen but F-flows never need more than a filtered list. The prototype merges it into S12 (`filter=low`) to save a screen; the "add to purchase" action is kept. Counts: 33 sitemap screens, 32 distinct pages in the prototype.
3. **Language default.** The brief says Arabic/Persian, switchable, with the shop in Iran, but never says which is the default on first run. The prototype defaults to Persian. Ask the user.
4. **Sitemap labels are Arabic; the shop UI is Persian by default.** Persian labels in this document are new copy, not translations of the sitemap labels; both languages need review by the user before the freeze.
5. **A2 and the Home figure.** A WhatsApp order counts on delivery (A2), but Home shows "orders registered today 4" and "sales 3". Both numbers are shown with clear names ("ثبت‌شده" vs "فروش") so they cannot be confused; revisit if the user picks the other rule.
6. **Privacy scope.** A15 says expenses, sales totals and debts stay visible, but FR-64 also hides "stock value at cost". S27 Reports and S12 follow FR-64; no screen shows both. No contradiction, but the prototype must not render any value derived from cost (including margin %) while privacy is on.
7. **Close the day in privacy mode.** Expected cash and counted cash stay visible (they are not profit), so the bystander can see cash on hand. That follows A15 but may surprise the owner; listed for the freeze questions.
8. **F4-E2 vs S06 actions.** Return is shown only for delivered orders; an order marked delivered by mistake cannot be undone (A11). The prototype offers no "undo delivery". Worth a question.
9. **Installment payment to a quick sale on credit.** F2 allows credit with an optional plan (F5), but S10 is reached only from S06. A quick sale on credit therefore reaches S10 through its S06 page; the S08 success sheet adds "ایجاد خطة اقساط" when the sale has a remainder.
10. **Customer list (S18) is P2** but F5 starts from customers in some paths. Mitigated: S19 is reachable from S06, S20 and search results; S18 placeholder links to the same S19 fixtures.
11. **S26 and S11 fixtures differ on purpose.** The 450,000 refund in S26 is the روسری returned from #1044; the S11 default order is #1046 (refund 405,000). A completed return in the prototype updates S06 only; Home and S26 stay at their constants. State this to the user so the mismatch is not read as a bug.
12. ~~**S01 First-run setup** is P2, so the prototype never shows PIN and backup-password creation.~~ Resolved: S01 is P1 in v5 (spec above); the backup password was dropped by the owner (2026-11-29).

---

## 7. Revision log
- Rev 1 (2026-11-29): first version from sitemap, flows, data model, requirements.
- Revision 2026-11-29 (alignment with settled decisions and prototype v5; no new scope): section 0 offline rule (no network at all); S01 promoted to P1 with a spec matching v5 (no backup password, auto-lock chips, app-open lock switch, reminder interval); S02 banner button label; S31 backup card (one "build file and send" action, restore from file, unencrypted note, new states), theme row, privacy auto-lock 1–1,440 / "only on restart" replacing the fixed 5 min, app-open lock switch; S32 forgot-PIN settled; section 5 F8/F9 rows; section 6 item 12 resolved.
- Revision 2026-11-29 (changes #1, #2): S01 step 1 restore action and full restore path (R1–R3, then PIN and app-lock steps only), new states `pin-short`, `restore-*`; PIN exactly 4 digits (S01 step 3, S31, S32 auto-submit at 4); reminder default monthly (S01 step 4, S31); app-open lock note "any enrolled fingerprint opens the app" (S01, S31); S02 banner opens full/quick sheet, footer shows kind, `backup-choice` state; S31 backup card with full + quick actions, size estimates, last full backup line, quick states, restore preview with kind; fixtures 4.1 (weekly kept for fixtures only, kinds, sizes); section 5 F8 row.
