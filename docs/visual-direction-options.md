# Visual direction options: Online Store (Persian back office)

Status: proposals for the owner to compare on his phone. Nothing here is approved. After he picks one, the chosen direction is rewritten into `docs/visual-direction.md` from the `ui-quality` template.

Mocks (390 px, static HTML, same content in all three: Home S02 and Order #1047 S06, partially paid):

| Direction | Home | Order #1047 |
|---|---|---|
| A  ویترین | `reports/visual-options/a-home.html` | `reports/visual-options/a-order.html` |
| B  دفتر کل | `reports/visual-options/b-home.html` | `reports/visual-options/b-order.html` |
| C  میز کار | `reports/visual-options/c-home.html` | `reports/visual-options/c-order.html` |

## What stays the same in all three

- User and environment: one owner (man), Android phone, used all day, often in the shop under bright light, sometimes at night. Sessions are short and frequent: "how is today going, what needs me now".
- Persian digits (۰–۹), Toman written as "۵٬۸۵۰٬۰۰۰ تومان", Solar Hijri dates, `dir="rtl"`, logical properties only.
- ISA-101 applied to a business app: the normal screen is calm. Amber means "needs action" (unpaid, overdue, low stock). Red means destructive or late (cancel order, void payment, overdue instalments). Neither is used for brand or decoration. No green "success" fills; a delivered or paid order is shown with a check icon and muted text.
- Status is never colour alone: every chip has an icon and a word.
- Separator between inline facts is a muted vertical bar "|", never "·" (it reads as a Persian zero). Plain text uses "،".
- Buttons name the action and the object ("تحویل سفارش ۱۰۴۷"). Touch targets are at least 44 px.
- Home keeps the content order of `screens.md` S02 (sales and profit, attention items, quick actions, last orders, backup line). The "+" shortcut is drawn as a labelled "ایجاد" button in all three because an icon-only floating action is a banned pattern.
- Dark mode: each direction defines an inverted token set (listed below) for night use; mocks show light only.
- Banned patterns (ui-quality section 3): none used. No gradients, glow, glass, emoji icons, nested cards, centred body text, more than 2 weights per region, more than 5 sizes.

## Font note

Vazirmatn is the safest Persian family on Google Fonts: full Persian digit set, tabular-looking figures, weights 100–900, active maintenance. A and B use it. A pairs it with Noto Naskh Arabic (headings and the headline figure only) for a printed, editorial feel. C uses Noto Sans Arabic because its heavier weights stay legible in strong light and its letterforms are wider, which suits a compact screen; both Noto families include the Persian digit block (U+06F0–06F9). All fonts are on Google Fonts. Because the app is offline-first (data on the phone), the production build must bundle the chosen fonts locally; the Google Fonts link in the mocks is for preview only.

---

## A. ویترین (الواجهة، vitrine / shop window): warm boutique editorial

**Character**

| Word | What it means on screen |
|---|---|
| گرم (warm) | Paper-ivory background, brown-black text instead of pure black, one deep bordeaux accent. Reads like the shop's own stationery. |
| آراسته (curated) | Sections separated by hairlines, not boxes. Few containers; one object (the tag) gets a shape. A Naskh display face for titles and the headline figure. |
| آرام (airy) | 20 px page margins, rows 60 px tall, about 5 content blocks above the fold. |

**Typography**
- Vazirmatn 400 / 600 for UI; Noto Naskh Arabic 700 for screen titles and the one headline figure.
- Scale (5): 12 / 14 / 16 / 22 (titles, counts) / 34 (headline figure). Money in lists is 16/600 with "تومان" at 12/400 muted.

**Colour tokens**

| Role | Hex |
|---|---|
| background | `#FAF5EE` |
| surface (tab bar, sticky bar) | `#FFFCF8` |
| text | `#2A1F1D` |
| muted | `#7B6A62` |
| line | `#E6DACD` |
| accent (primary button, active tab, links) | `#7B2D43` |
| tag (kraft paper tone, tag object only) | `#EFE2D2` |
| warning text / tint | `#8F4D00` / `#F6E6CC` |
| critical | `#B3261E` |
| success | none (check icon, muted) |
| dark mode | bg `#1E1715`, surface `#2A201D`, text `#F3E9E0`, muted `#B5A398`, line `#3D302B`, accent `#D98BA0` |

**Radius, shadow, density**
- Radius 10 on buttons, pill chips, circles for icon buttons. Shadow: none, except one soft shadow under the "ایجاد" button.
- Hairline rows instead of cards. Spacing unit 4; section gap 24.
- Density: low-medium.

**Signature element: the price tag (برچسب آویز).** The headline figure sits on a kraft-paper hang tag with bevelled corners, a punched hole and a dashed stitch line. On Home it carries today's sales (profit beside it, "••••" in privacy mode). On the order it carries the remaining balance, with total and paid on the stitched side. It is the app's only shaped object, and it echoes the 40×30 mm labels the owner prints, so it has a reason to exist.

**Why it fits this owner:** the shop is a women's boutique and the owner will show invoices and the screen to staff and customers; the app looks like part of the shop. The tag makes the one number he checks first the first thing his eye finds.

**Trade-off:** lowest contrast and lowest density of the three (muted text is 4.8:1 on ivory, fine but not strong in direct sun). Longer lists need more scrolling. The Naskh face adds a second font to ship. Least "accounting-like", so tables (reports, close the day) need extra care.

---

## B. دفتر کل (دفتر الأستاذ، general ledger): calm, professional

**Character**

| Word | What it means on screen |
|---|---|
| دقیق (precise) | Tabular figures, amounts right-aligned in columns, 1 px rules, double rule under totals as in a printed ledger. |
| آرام (calm) | Cool near-white `#F4F5F7`, ink text, no tinted chips; status is text plus a small icon. Colour only for amber and red items. |
| قابل‌اعتماد (trustworthy) | Square-ish 6 px corners, full-width sheets instead of floating cards, dotted leader lines between label and amount, as in a handwritten account book. |

**Typography**
- Vazirmatn 400 / 600 only.
- Scale (5): 12 / 14 / 16 / 20 / 28. Headline figure 28/600 with a double underline; ledger amounts 14/600.
- `font-variant-numeric: tabular-nums` everywhere money appears.

**Colour tokens**

| Role | Hex |
|---|---|
| background | `#F4F5F7` |
| surface | `#FFFFFF` |
| text | `#1B2430` |
| muted | `#5B6675` |
| line | `#D5DAE1` |
| rule (totals, table header) | `#1B2430` |
| accent (primary button, active tab, links) | `#1E3A5F` |
| warning text / tint | `#8A5300` / `#FFF3DC` |
| critical | `#B42318` |
| success | none |
| dark mode | bg `#0F141B`, surface `#171E28`, text `#E8ECF1`, muted `#9AA6B5`, line `#2A3442`, rule `#E8ECF1`, accent `#8FB4E8` |

**Radius, shadow, density**
- Radius 6 on buttons only; sheets are square, full width, with 1 px top and bottom borders. No shadows at all.
- Spacing unit 4; row height 44–60.
- Density: medium. Home fits the statement, the follow-up table and the first order rows above the fold.

**Signature element: the ledger line.** Label … dotted leader … amount, and the double rule under a result. Home reads as "صورت‌حساب امروز" (today's statement); the order reads as an account: total, paid, then the remaining balance under a rule with a double underline. The attention list on Home is a small table (item, count, amount). It fits the data the owner actually handles: debts, instalments, cash counts, close the day.

**Why it fits this owner:** the product is a back office for money: debts, instalments, partial payments, expected cash. A ledger layout makes those numbers line up and be checked at a glance, and it stays quiet, so amber items stand out without any extra effort. It matches how Iranian shop owners already think about "دفتر".

**Trade-off:** the plainest and least "boutique" of the three; it can look like a spreadsheet. The mock relies on tables, so very long product names need a two-line rule. Less obvious touch hierarchy than C: the primary button is clear, but nothing on screen is big except the sales figure.

---

## C. میز کار (مكتب العمل، work desk): high-contrast, compact, operator

**Character**

| Word | What it means on screen |
|---|---|
| پرکنتراست (high contrast) | Pure white and near-black `#0B0B0B`, text contrast above 15:1, nothing lighter than `#4A4A4A`. Built for sunlight in the shop. |
| فشرده (compact) | 56–60 px rows, 12 px metadata, more orders per screen; the headline block and the action strip use the top 40% of the screen. |
| عملیاتی (action-first) | A black headline block, then a three-cell action strip with counts, then buttons. Rows that need action carry a 6 px amber edge bar. |

**Typography**
- Noto Sans Arabic 500 / 800 (Vazirmatn as fallback).
- Scale (5): 12 / 14 / 16 / 20 / 36. Headline figure 36/800 white on black; amounts in rows 16/800.

**Colour tokens**

| Role | Hex |
|---|---|
| background | `#FFFFFF` |
| ink / primary (headline block, primary button, active tab) | `#0B0B0B` |
| surface (section headers) | `#F2F2F2` |
| text | `#0B0B0B` |
| muted | `#4A4A4A` |
| line | `#CFCFCF` |
| accent | none; ink is the accent |
| warning bar / tint / text | `#F2A100` / `#FFE2A8` / `#6B3A00` |
| critical | `#C41E1E` |
| success | none |
| dark mode | bg `#000000`, text `#F5F5F5`, muted `#BDBDBD`, line `#3A3A3A`, headline block `#1C1C1C` with white border, warning unchanged |

**Radius, shadow, density**
- Radius 4. No shadows. Borders 1.5–2 px in ink for buttons and tags, so edges survive glare.
- Spacing unit 4; row height 56–60. Density: high.

**Signature element: the action strip.** Under the black headline block sits one strip split into three cells: new orders, debts due or overdue (with amount and "۲ معوق"), low stock. It is the Home attention list compressed into a single glance, and amber fills only the cells that are abnormal. In lists, a 6 px start-edge bar repeats the same code row by row (amber = unpaid, grey = done), so the owner can scan 8 orders without reading.

**Why it fits this owner:** he is in the shop under bright light, one-handed, between customers. This is the only direction that is still readable with the screen at half brightness in daylight, and the one that shows the most per screen.

**Trade-off:** the heaviest and most "tool-like"; the black block is loud next to women's fashion, and amber cells plus edge bars can feel busy on a day with many alerts (it risks the "colour everywhere" problem ISA-101 warns about). Tight rows raise the mis-tap risk on a small phone.

---

## Comparison

| | A ویترین | B دفتر کل | C میز کار |
|---|---|---|---|
| Mood | boutique, warm | accounting, calm | tool, loud |
| Readability in bright light | fair | good | best |
| Density above the fold | low | medium | high |
| Fits tables (reports, close the day, instalments) | needs work | native | good |
| Distinct identity | high | medium | high |
| Extra font to ship | yes (Naskh) | no | yes (Noto Sans Arabic) |

## Recommendation

**B (دفتر کل)**, with two borrowings:
1. From C: keep text and amounts at ink contrast (`#1B2430` on white, already above 14:1) and keep the 2 px outline on the primary action for sunlight.
2. From A: use the price-tag shape only for the 40×30 label preview in S28, where it is literal, not decorative.

Reason: most of the screens in this product are lists, amounts and balances (orders, instalments, payments, expenses, close the day with cash count). B makes those numbers line up and stay quiet, so the only colour on screen is the debt or stock that needs him, which is the ISA-101 idea applied to this business. A is the best-looking but loses readability in the shop and stretches long lists; C is the most readable but is loud and risks colour fatigue once many alerts are on.

## Open points to confirm with the owner

- Which of the three feels like "his shop", knowing that B is the plainest.
- Whether he wants a dark mode for night use (tokens above are ready) or follow the phone setting.
- Mocks show the "ایجاد" button as a labelled shortcut instead of an icon-only "+", per the no-unlabelled-actions rule; this changes the prototype's floating action.
- These mocks use fixtures from `screens.md`. Two small additions are derived from fixtures 4.6, not invented: "۲ قسط معوق" (two of the three instalments are overdue) and the order #1047 payment date ۱۴۰۵/۰۹/۰۸ (today).
