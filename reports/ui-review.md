# UI review: Online Store, wired build (Phase 6)

**Verdict: CHANGES REQUIRED**

- Screenshots: [reports/screenshots/index.md](screenshots/index.md). There are 618 route captures (390 × 844 for every route, plus 360 × 640 and 412 × 915 where `allViewports` is set, all in light and dark, `--viewport-only`). The reviewer also made 69 captures of its own in `reports/screenshots/review/`.
- Build: `npm run build` in `app/` passed, and `out/` was served statically (python http.server on port 4310). The script ran from a copy in `/tmp/pw`, where Playwright resolves. Exit code 0.
- Automated checks: 0 issues in 618 captures. RTL is set, nothing overflows horizontally, every tap target is at least 44 px, every element has a name, the console has no errors and the styles loaded.
- DOM probe (Home, Orders, Order 1042, Close day): only Vazirmatn is used. No "·" separator anywhere. Thousands separator is "٬" (U+066C). There are 0 Latin digits in the page text. Weights 400, 500 and 600 all render, so the bug #3 fix works. Five font sizes (12/14/16/24/44). `backdrop-filter` is used only on the demo banner, the header, the tab bar, the "ایجاد" button and the sticky action bars, so glass stays on chrome.
- Counts: **BLOCKER 0, MAJOR 7, MINOR 18.**

## Method notes
- Duplicate check: phone/light PNGs were compared by MD5 against the default screen of the same route. **About 110 of the 237 route entries render exactly the same pixels as the default screen.** Their `?state=` value is ignored by the wired app (see U-01).
- `?db=empty` sends every route to Setup. To see real empty states, the reviewer completed Setup on an empty database and then moved between screens only through in-app links (a full reload re-seeds the database). Results: `review/empty-*`.
- Safe area: Capacitor's injection was simulated with `--safe-area-inset-top: 36px`, `--safe-area-inset-bottom: 28px` and `data-native="1"`. Results: `review/inset-*`.
- Loading and error: `sql-wasm.wasm` was delayed 4 s, then blocked. Results: `review/loading-*` and `review/dberror-*`.

## Findings

### MAJOR

**U-01 — About 110 state routes render the default screen, so gate 7 cannot be checked** (owners: frontend-developer for the state hooks, ux-designer for `docs/ui-routes.json`)
- Screenshots: any pair from the table below. For example, `orders-empty--phone--light.png` is pixel-identical to `orders--phone--light.png`, and `pin-wrong--phone--light.png` is identical to `home--phone--light.png`.
- What is wrong: when the screens were wired to the repositories, the `?state=` hooks were dropped. Only Settings (restore-picker, pin-change, auto-lock-invalid, backup-failed, backup-cancelled, rial-latin), Setup (step, pin-mismatch, restore-picker), Customer (reminder, no-whatsapp) and Products (archived) still read `state`. Routes that now show the default screen:
  - home: backup-overdue, day-closed, empty.
  - `?sheet=pin` with every state: entry, wrong, locked, success, forgot, forgot-failed, forgot-new. The PIN sheet does not open from the URL at all.
  - lock-failed.
  - orders: empty, no-results.
  - order-new: draft, oversell, duplicate-phone, error, privacy-off.
  - order-deliver-confirm.
  - payment: invalid-amount, installment-allocation, void.
  - invoice: long, share-open.
  - installments: sum-mismatch.
  - return: qty-exceeded, cash-warning.
  - quick-sale: all 7 states (permission-denied, not-found, credit-blocked, oversell, split-payment, success, cart).
  - product-detail: variant-sheet, dup-barcode, invalid, archived, and `sheet=adjust`.
  - purchase: empty-lines, cost-missing, cost-above-price, success.
  - close-day: matched, closed, previous-open, difference-no-note.
  - labels: all 7 states.
  - settings: backup-running, backup-ok, backup-share, backup-overdue, and three auto-lock states.
  - import: preview, errors-only, done.
  - export-ready.
  - more: backup-overdue.
  - categories: three edit states, empty, invalid.
  - customers-empty, debts (empty, no-phone, payment-prefilled), expenses (empty, day-closed, invalid), suppliers-empty, supplier-no-purchases, reports-empty, stock-history-empty, setup-1-filled.

  Spec states that were never listed in `ui-routes.json`: S01 restore-preview, restore-preview-quick, restore-invalid, restore-running, restore-pin, restore-lock (change #2). S31 restore-preview, backup-quick-running, backup-quick-ok (change #1). S09 success and empty-amount. S02 backup-choice. S07 share-cancelled.
- Why it matters: the backup and restore flows (changes #1 and #2), the PIN states and the oversell, credit and printer error states cannot be checked from the phone. Those are the states where the owner loses money or data. The current index shows them as captured when they are not.
- Fix: put back a single `useDemoState()` hook, gated by `NEXT_PUBLIC_ENABLE_GALLERY === "1"` or the web preview, so preview builds can force each state over real data. Some states cannot come from the database: sheet open, a validation error, a backup phase, a printer result, the scanner result. Seed those from the URL in the same component state the real flow sets. Add `?db=empty&setup=done` so Home, Orders and the other lists show their real empty state, not Setup. Then add the missing restore and backup states to `ui-routes.json`.
- Tooling gap: the screenshot script cannot notice a state route that renders the default screen. See the skill notes at the end.

**U-02 — The Home header always says "بوتیک یاس", whatever the shop is called** (owner: frontend-developer)
- Screenshots: `review/empty-home--light.png` (after Setup with the name "بوتیک نمونه"), `review/setup-5-real--light.png` (the summary shows "بوتیک نمونه").
- What is wrong: `app/page.tsx` passes `t("home.title")` to `TabHeader`. That is a fixed i18n string, `"بوتیک یاس"`. It should use `settings.shopName`. `app/layout.tsx` and `app/manifest.ts` also hard-code "بوتیک یاس — نمونهٔ آزمایشی". On Android that name becomes the app title and the task-switcher label.
- Why it matters: the first screen of the real app shows a sample shop's name. An owner will read that as either a bug or someone else's data.
- Fix: `title={settings.shopName || tr("فروشگاه من")}`. Delete the `home.title` key. Use a neutral app name in the manifest and layout, such as "فروشگاه" / "مدیریت فروشگاه", or generate it from settings at build time.

**U-03 — PIN fields show the PIN in clear Latin digits** (owner: frontend-developer)
- Screenshots: `setup-3-pin-mismatch--phone--light.png`, `review/setup-3-pin-typed--light.png`.
- What is wrong: `NewPin.tsx` uses a plain `TextField` with `dir="ltr"`. The PIN shows as "1234" and "1243" in Latin digits on a screen whose other digits are Persian ("مرحلهٔ ۳ از ۵"). The same component is used for Settings PIN change and for setting a new PIN after "forgot PIN".
- Why it matters: the privacy PIN exists to stop staff who can see the screen (product brief, SEC-01). Here it is readable over the owner's shoulder while he types it. It also breaks the one-digit-system rule and the S01 spec ("exactly 4 dots").
- Fix: reuse the 4-dot indicator and number pad from `PinSheet` for "new" and "repeat", as two consecutive pads with the title "رمز جدید" then "تکرار رمز", and auto-advance on the 4th digit. Or use `type="password" inputMode="numeric" autoComplete="new-password"` with four 16 px dot indicators above it. Never echo the digits.

**U-04 — The invoice is unreadable in dark mode, and the shared PNG may be blank** (owner: frontend-developer)
- Screenshots: `invoice-share--phone--dark.png`, `invoice--phone--dark.png`, `invoice--large--dark.png`.
- What is wrong: the invoice page is `bg-white`, but its text uses `ink` and `muted`, which become light colours in dark mode. Shop name, items, totals and the installment table almost disappear, and only the muted lines stay visible. `shareInvoice` sends the same DOM to `elementsToPng` (html-to-image with a white background) when native PDF fails. `printHtml` copies every stylesheet, including the `@media (prefers-color-scheme: dark)` token block, onto an `<html>` with no `data-theme`.
- Why it matters: when the phone follows a dark system theme, the owner cannot check the invoice before sending it. On the PNG fallback path the customer receives a white image with almost no text. This needs a check on the device for the PDF path too.
- Fix: give `[data-invoice-page]` fixed light tokens: `color-scheme: light; --color-ink:#1c1c1e; --color-muted:#5e6064; --color-line:#d6d5d0; --color-soft:#e4e3de; --color-panel:#f8f7f4`, either through a utility `invoice-paper` or by reapplying the light token block on that selector. In `printHtml`, add `data-theme="light"` to `<html>`. Add a dark-scheme invoice capture to the routes file and look at it.

**U-05 — The Debts list breaks the approved list pattern** (owner: frontend-developer)
- Screenshots: `debts--phone--light.png`, `debts--phone--dark.png`, `debts-arabic--phone--light.png`.
- What is wrong:
  - Each installment sits in its own card, about 210 px tall, so only two debts fit on a 390 × 844 screen.
  - The pills wrap onto two lines ("سررسید / امروز", "معوق ۱۴ / روز").
  - The meta line wraps and leaves a "|" dangling at the line end.
  - Every row has a filled primary button, so there are 4 or more primaries on one screen.
  - The customer name is a blue underlined link, while every other list uses an ink 600 title.
- Why it matters: this is the collection screen the owner opens daily (F5). The direction's rule "compact in lists" (two-line rows in one surface, about 64 to 70 px each, one primary per screen) is not met. A wrapped pill also reads as two separate tags.
- Fix:
  - Put all rows in one `card` with `Divided` rows inside, under the group headings that already exist.
  - Line 1: name 14/600 ink and amount 14/600.
  - Line 2: "سفارش ۱۰۴۲ | قسط ۱ از ۳ | ۱۴۰۵/۰۹/۰۸", 12 px muted, `truncate`, plus one pill with `whitespace-nowrap`.
  - Tapping the row opens the payment sheet with the amount filled in.
  - Put one small secondary "ثبت پرداخت" (h-11, px-4) at the row end and move "یادآوری واتساپ" into the sheet. Or keep both as 44 px secondary buttons on one line with gap 8 px.
  - Target row height is 72 px or less.

**U-06 — The signature chart looks broken with real data** (owners: frontend-developer; ux-designer to confirm the rule)
- Screenshots: `home--phone--light.png`, `home--phone--dark.png`, `reports-month--phone--light.png`, `reports-week--phone--light.png`.
- What is wrong: on Home, the 7-day chart shows a flat filled block for 2 to 3 آذر, one isolated dot near 6 آذر, and today's ring floating at the top right with no line reaching it. The 30-day report is about ten disconnected strokes. Every day without sales is drawn as a gap, which the direction reserves for days the shop was closed.
- Why it matters: this is the signature element ("how is today going, in one look"). As drawn it reads as a rendering fault, and it does not show a trend.
- Fix: draw a gap only for days that have no business-day record (shop closed or no `day_close` row and no activity). Draw days that were open with no sales as 0. Always join today's point to the previous open day. If more than 30% of the range is gaps, switch to 7 or 30 bars (4 px radius, `green-line` fill, today outlined) so sparse data still reads. Seed the web preview with sales on at least 5 of the last 7 days.

**U-07 — The Return screen shows "بازپرداخت هر عدد ۰ تومان" for lines not selected** (owner: frontend-developer)
- Screenshot: `review/return-real--light.png` (order 1046, second scarf).
- What is wrong: `unitRefund(i)` reads the refund from the server preview. That preview only contains selected lines, so any line with quantity 0 shows 0 Toman per unit. The real value is 405,000.
- Why it matters: the owner reads that the item is refundable for nothing. That is a wrong money figure on a money screen.
- Fix: for lines with `qty[i] === 0`, use the unit price after the line's share of discounts. That is the existing non-preview branch, which should also include the invoice-discount share. Or ask the preview for every line at quantity 1. Also add `whitespace-nowrap` to `Money`; on this screen "۴۰۵,۰۰۰ / تومان" breaks across two lines.

### MINOR

| ID | Screenshot | What is wrong | Fix | Owner |
|---|---|---|---|---|
| U-08 | `order-detail-delivered-paid--phone--light.png`, `x-order-detail-installments--phone--light.png`, `order-detail-arabic--phone--light.png` | The known "مرجوعی / تعویض" label wraps at 390 px, and so do "ایجاد خطهٔ اقساط" and Arabic "مرتجع / استبدال". The pill grows to about 52 px with ragged two-line text. The grid also repeats the sticky bar's action ("ثبت پرداخت" and "ارسال فاکتور" appear twice). Judgement: a visible flaw on a P1 screen, but no wrong action is possible. | Add `whitespace-nowrap` to `Button`. Shorten the labels to "مرجوعی/تعویض" (no spaces) and "قسط‌بندی" ("خطهٔ" is Arabic usage). Drop from the grid whichever action is in the sticky bar. With 3 or fewer secondaries, use one row of icon+word buttons at 44 px. | frontend-developer |
| U-09 | `products-low-stock--phone--light.png`, `review/return-real--light.png` | Text breaks inside values: "موجود ۲ از حداقل / ۲" leaves an orphan "۲", and money breaks before "تومان". | Add `whitespace-nowrap` to `Money`, `Tag` and the stock line, and let the button column shrink (`min-w-0`) instead. | frontend-developer |
| U-10 | `orders--phone--light.png`, `expenses--phone--light.png`, `order-edit--phone--light.png`, `review/return-real--light.png` | Lists group rows differently. Orders and Expenses use one card per date, so most days are single-row cards that look like one card per item. Cart and edit lines are full cards. Return lines are bordered cards with no shadow (a fourth card style). Products, Customers, Suppliers and Categories use one surface. | One `card` per list, with date headings as 12 px muted rows inside it (`sticky top` optional), and hairline dividers. Cart lines become `Divided` rows. Return lines use the standard `card`. | frontend-developer |
| U-11 | `orders--phone--light.png` | The segmented control has no counts. The spec and the direction say باز / تحویل‌شده / لغوشده each carry a count. | `باز ۶` style: 12 px muted count after the label, ink on the active pill. | frontend-developer |
| U-12 | `order-detail-cancelled--phone--light.png` | A cancelled order shows a large red danger notice and a red tag. Red is reserved for critical states, and "Red never forms a large fill". | Use an info `Notice` (line/panel) with the x icon, and a neutral tag "لغوشده" with the x icon. | frontend-developer |
| U-13 | `customers--phone--light.png` | The "بدهکار" pill has no icon, while "معوق" does. Every pill needs icon plus word. | Add the `wallet` or `coins` icon at 16 px. | frontend-developer |
| U-14 | `review/dberror-home--light.png` | The database error state shows the raw exception in English ("both async and sync fetching of the wasm failed") in a Latin fallback font. The notice text is centred. | Keep the Persian sentence and the retry button. Move the technical message to `app_log`, or behind a "جزئیات فنی" disclosure in 12 px with `dir="ltr"`. Align the notice text to the start. | frontend-developer |
| U-15 | `review/empty-home--light.png`, `review/empty-products--light.png` | On empty Home the 44 px headline is "۰". The Persian zero at that size is a ring that reads as a bullet beside "سود ناخالص ••••". The primary action is "ثبت اولین سفارش", but an order needs products first. Button order is also reversed compared with Products-empty. | When the day total is 0 and there are no sales yet, show the figure at 24 px ("۰ تومان") or the line "امروز هنوز فروشی ثبت نشده" in place of the figure. Make "افزودن محصول" primary on the start side and "ثبت اولین سفارش" secondary. | frontend-developer |
| U-16 | `search-results-mixed--phone--light.png`, `review/settings-scroll-2--light.png` | Phone formats differ. Search shows E.164 "+۹۸۹۱۲…" and lists show "۰۹۱۲…". The Settings phone input shows Latin "021-88001234" among Persian digits. The address input clips "پلاک ۱۲۸" to "۲۸" at the end edge. | Use one `fmt.phone()` that gives the national format "۰۹۱۲ ۱۲۳ ۴۵۶۷" everywhere. Show stored inputs in the UI digit system (normalise back with `toLatinDigits` on save). Allow a 2-line `textarea` for the address. | frontend-developer |
| U-17 | `customer-debtor--phone--light.png` versus `supplier-detail--phone--light.png` | The customer's call action is an icon-only blue phone glyph floating mid-row. The supplier screen uses the word "تماس". Only the four header icons may be icon-only. | Use the supplier pattern: a "تماس" ghost link at the row end, 44 px target. | frontend-developer |
| U-18 | `supplier-detail-privacy-off--phone--light.png` | With privacy off, the purchase rows still carry "با رمز" lock pills next to visible amounts. | Show the pill only while privacy is on. | frontend-developer |
| U-19 | `home--phone--light.png`, `home-arabic--small--light.png` | At the first viewport the glass "ایجاد" button sits over the low-stock card title ("کمبود موجودی" is half covered). At 360 × 640 it covers the debts title. | Put the tappable card title on the start side, clear of the button (the button is at the end side), or reserve 72 px at the end of the attention cards row. Or show the create button on Home only after scrolling past the summary (`fabWatch` already exists). | frontend-developer |
| U-20 | `lock--phone--light.png`, `purchase-locked--phone--light.png` | The PIN pad's delete key uses the "×" glyph, the same one as the sheet's close button. | Use a backspace glyph (arrow tag shape) with `aria-label="پاک کردن رقم"`. Mirror it in RTL. | frontend-developer |
| U-21 | `expenses--phone--light.png` | "ابطال حمل‌ونقل" is a blue ghost link on every row. Void is destructive, and the direction says danger actions are red outline plus confirmation. The segmented control sits under the summary, not directly under the header. | Tapping a row opens an expense sheet with a red-outline "ابطال هزینه" button. Move "امروز / این ماه" directly under the header. | frontend-developer |
| U-22 | `reports-day-privacy-off--phone--light.png` | The "today" cumulative chart has no axis labels, and the first segment dips, which a cumulative total cannot do. | Check the series (refunds should be a separate line, not a negative step). Add the first, middle and last hour labels. | frontend-developer |
| U-23 | `order-detail-new-unpaid--phone--light.png` | The "جدید" delivery tag uses a pause-like "॥" icon. | Use the `clock` or `dot` icon. | frontend-developer |
| U-24 | `settings--phone--light.png` | The backup buttons have no size estimate. S31 asks for "حدود ۴۱۰ مگابایت" / "حدود ۱۰ مگابایت". This is a known data-layer gap. | Add size estimates from a repository aggregate. | backend-developer, then frontend-developer |
| U-25 | `search-results-mixed--phone--light.png` | The search clear button is a bold blue ×. Every other close or clear icon is an ink 20 px stroke. | Use `IconButton icon="x"` in ink. | frontend-developer |

## Checklist (ui-quality section 7) on the main screens
1. **Glance test:** passes on Home, order detail, Customers and Close day. One big figure answers the question, and orange cards mark what needs action. It fails on Debts (U-05) and on the Home chart (U-06).
2. **Hierarchy:** one primary per screen on most screens. Debts (several primaries) and the order-detail grid (duplicates of the sticky bar) break it.
3. **Alignment and rhythm:** the 16 px margin and 12 px gaps hold. Wrapped pill buttons break the rhythm (U-08, U-09).
4. **Typography:** five sizes, Vazirmatn only, 400/500/600 visible. Arabic text is not clipped; descenders on "ی" and "ج" are intact in every row checked. Text clipping exists only in the address input (U-16).
5. **Colour discipline:** calm, with colour used for meaning. The exceptions are a red large fill on a cancelled order (U-12) and blue void links (U-21).
6. **RTL:** the back arrow points right, chevrons point left, progress bars fill from the start side, the PIN pad stays 1-2-3 left to right, and the barcode stays Latin. Correct everywhere.
7. **States:** not reviewable for about half the routes (U-01). Loading is a labelled spinner ("در حال آماده‌سازی اطلاعات…"), which is acceptable. Error has a message and a retry (U-14 is polish). Real empty states (after setup) have icon, one sentence and an action, so they look intentional.
8. **Copy:** specific verbs ("ثبت تحویل سفارش ۱۰۴۸", "ثبت پرداخت ۴۰۰٬۰۰۰ تومان", "افزودن مانتو L به خرید"). "خطهٔ اقساط" is Arabic usage (U-08).
9. **Signature element:** present on Home, the order money box, Customers, Debts and Reports. The chart needs U-06.
10. **Banned patterns:** none found. There are no emoji, no gradients, one icon set, and glass is confined to chrome (verified in the DOM).

Safe area: with simulated insets, the banner and header sit below a 36 px status bar, the tab bar and sticky bars sit above a 28 px gesture bar, and nothing is hidden (`review/inset-*`, light and dark). Contrast: no pair seen in the screenshots falls visibly below the measured table. Muted text on the glass sheet (light 0.9, dark 0.84) stays readable over the scrim.

## What works (keep it)
- The big centred figure with a 4 px meaning strip. It is clear on Home, the order money box, Customers, Debts, Supplier and Purchase.
- Privacy masking is consistent: "••••" in the big figure, rows and Close day, and the values are absent from the DOM (per the probe).
- Payment sheet validation: red border, icon and message under the field, the disabled button says why ("مبلغ را کمتر کنید"), and the label carries the amount ("ثبت پرداخت ۵٬۰۰۰٬۰۰۰ تومان"). Typed Latin digits display as Persian.
- Confirmation sheets name the object and the effect: "تحویل سفارش ۱۰۴۸؟ ۳ کالا از موجودی کسر می‌شود… برگشت‌پذیر نیست", "بستن حساب ۱۴۰۵/۰۹/۰۸".
- Disabled primaries always carry a reason line under them (New order, Quick sale, Purchase, Labels, Setup).
- Orders rows follow the v5 pattern: two lines, "#۱۰۵۲ | تلگرام | ۱ کالا", age hint, one pill only when something is outstanding. Settled rows carry no pill.
- Persian digits, the "٬" separator and Solar dates are used throughout. Arabic UI switches to Arabic-Indic digits cleanly. Negative amounts use U+2212 inside an RTL `bdi`, as specified.
- Dark mode (except the invoice) holds contrast, replaces shadows with 1 px borders, and the glass bars stay legible.
- Glass stays on chrome only, with the `@supports` fallback in place.
- The low-stock view: each row names its action ("افزودن مانتو L به خرید") and states the stock as "موجود ۱ از حداقل ۲" with icon and orange text.

## Notes on the skills (for `docs/lessons.md`)
1. `ui-quality/scripts/screenshots.mjs` cannot tell that a `?state=` route rendered the default screen. About 110 dead state routes passed all automated checks. Proposal: hash each PNG, and fail with a `state-not-rendered` check when a page whose path carries `state=` or `sheet=` is byte-identical to the same path without those parameters.
2. The script has no way to simulate Android safe areas. Proposal: a `--insets top,bottom` option that sets `--safe-area-inset-*` and `data-native` in an init script.
3. Loading and database-error states can only be reached by intercepting the database asset. Proposal: document `page.route("**/sql-wasm.wasm", …)` with a delay and with abort as the standard way to capture them, or add `--slow-asset` and `--fail-asset` options.
4. `docs/lessons.md` still lists "Add a global query option to screenshots.mjs (to do)". The script already has `--query`, so that row is stale.
5. `arabic-rtl-ui` has no automated check for mixed digit systems. A probe that counts `[0-9]` in `document.body.innerText` for `lang=fa` and `lang=ar` routes (ignoring barcode, LTR and `input` nodes) would catch problems like U-03 and U-16.
6. The skill tells you to run the script "from `app/` with playwright in devDependencies". `app/package.json` has no `playwright`, so the reviewer copied the script next to an install in `/tmp`. Either add `playwright` to `app/` devDependencies or say in the skill that a copy is fine.
