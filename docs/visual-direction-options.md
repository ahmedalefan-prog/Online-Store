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

---

## D. ویترین روشن (سبک کوین): airy cards, big light numbers, meaningful colour

Added after the owner uploaded a UI kit ("Cooin", a wallet app) as his preferred look. Mocks (390 px): `reports/visual-options/d-home.html`, `reports/visual-options/d-order.html`. Append `?theme=dark` to either URL to see the dark tokens.

**Character**

| Word | What it means on screen |
|---|---|
| هوادار (airy) | Light grey page `#F4F4F5`, white surfaces, 16 px margins, 12 px gaps, one big centred figure at the top of Home and of the order. |
| درشت (big figures) | Headline 44 px in Vazirmatn 500, small muted caption above it, unit "تومان" small beside it. |
| رنگ‌معنادار (colour with meaning) | A 4 px strip on the top edge of a card, only on cards whose content needs action (orange) or is money in (green). |

**Typography**
- Vazirmatn 400 / 500 / 600. 500 is used only for big figures, 600 for labels and amounts in lists, 400 for the rest; no region mixes more than two weights.
- Scale (5): 12 / 14 / 16 / 24 / 44. Tabular figures.
- Font decision: the kit's Helvetica-style light numerals have no Persian equivalent, and Vazirmatn's Persian zero "۰" is a small dot, which gets thin at weight 300 and can be mistaken for a separator or a speck in bright light. So the headline is 500, not 300; the "light" feel comes from size, space and ink colour, not from a thin weight. I could not render the page in this environment: check the zeros in "۵٬۸۵۰٬۰۰۰" at 44 px on the phone. If they still look weak, switch the headline to Noto Sans Arabic 500 (its Persian digits have a larger zero; already used in C).

**Colour tokens (light)**

| Role | Hex |
|---|---|
| page / surface | `#F4F4F5` / `#FFFFFF` |
| text / muted / line | `#0F0F0F` / `#65686C` / `#E4E5E8` |
| primary button, active tab | ink `#0F0F0F`, white label, pill radius 55 |
| orange: strip / solid with white icon / text | `#FF7141` (kit) / `#E5501A` / `#B8420F` (5.5:1 on white) |
| green: strip / solid / text / chart line | `#21CE99` (kit) / `#0B8A62` / `#0B7D5A` / `#12A87A` |
| blue: solid / text (links) | `#3B5FE8` / `#2F54D6` |
| critical (red) | `#B42318` |
| dark mode | page `#0F0F0F`, surface `#1A1A1C`, text `#F5F5F5`, muted `#9EA1A5`, line `#2B2B2E`, orange `#FF7141` text `#FF8A63`, green `#21CE99` text `#3DDBAA`, blue `#6F8CFF` text `#8CA3FF`, critical `#FF6B5E`, button `#F5F5F5` with ink label; icons on solid fills turn ink; no shadows, 1 px borders instead |

**Colour meaning (the kit uses colour per card at random; here each colour has a job)**

| Colour | Meaning | Where |
|---|---|---|
| Orange | needs action: debts, unpaid, low stock, remaining balance | Debts card and low-stock card strip, "پرداخت‌نشده" text, order remaining-balance card |
| Green | money in | 7-day sales line, "بیشتر از دیروز" delta, paid portion bar, payments card |
| Blue | orders and neutral information | links, new-orders badge, "همه سفارش‌ها"; never a strip |
| Red | critical only | overdue instalments, cancel order, void payment |
| Ink / grey | everything else | buttons, tabs, routine cards |

Status is still never colour alone: every state keeps an icon and a word.

**Radius, shadow, density**
- Cards radius 10, buttons and badges radius 55 (pill). Soft shadow `0 2px 14px rgba(15,15,15,.08)` on cards only; none in dark mode.
- Spacing unit 4. Density: low on summary blocks, medium in lists (rows about 64 px).

**Signature element: the strip card with the big figure.** On Home, a centred 44 px sales figure, range tabs ("امروز | ۷ روز | ۳۰ روز") and a card with a 7-day area chart (green line, flat tint, dashed average line, today's point ringed, delta versus yesterday). On the order, the remaining balance as a big figure with a paid-progress bar. The chart serves the ISA-101 "trend beside the value" rule; the fixture values are plausible, not from `screens.md`: ۳٬۲۴۰٬۰۰۰ / ۴٬۱۱۰٬۰۰۰ / ۲٬۸۳۰٬۰۰۰ / ۶٬۳۸۰٬۰۰۰ / ۵٬۲۴۰٬۰۰۰ / ۴٬۶۰۰٬۰۰۰ / ۵٬۸۵۰٬۰۰۰ for ۲ to ۸ آذر. Chart time runs left to right, oldest left, as in the RTL skill.

**Adaptations for a list-heavy app** (rules from the owner and orchestrator)
1. Big airy cards and the big headline number appear only for summaries: Home sales, Home attention cards, order totals. Every list (recent orders, items, payments, and all later lists) is compact rows inside one white surface with hairline dividers, never one card per item; same fonts and colours.
2. Big numbers use Vazirmatn 500, not 300, so Persian zeros stay readable in bright shop light.
3. The coloured top strip appears only where it carries meaning: orange = needs action or debt, green = paid or money in. Neutral cards (details, items, summary, history, recent orders, new-orders count) have no strip.

**What we took from the kit and what we changed**

| Took | Changed |
|---|---|
| Big centred figure with a small grey caption | Persian digits and Toman; weight 500 instead of a light Latin face; caption has no caps |
| White cards, radius 10, soft shadow, 4 px top strip | Strip only when meaningful; no strip on routine cards |
| Accent colours orange, green, blue | Given fixed meanings; text uses darker variants for 4.5:1 contrast; critical red kept separate |
| Soft area chart and range tabs | Flat tint instead of the kit's fade (a gradient is banned by `ui-quality`); average line and a today marker added; tabs are 44 px targets with an ink underline |
| Round badges, pill buttons (radius 55) | Badges carry an icon and sit beside a word; primary button is ink, not an accent colour |
| Generous whitespace | Lists stay compact so 8 orders still fit per screen |
| Dark screen | Dark tokens above; mock switches with `?theme=dark` |
| Not taken | Burger menu, dropdown arrow on the balance, brand names, icons and artwork; bottom navigation stays a labelled tab bar with the "ایجاد" pill |

**Why it fits this owner:** it is the look he chose, and it suits a boutique better than a ledger or a tool. The big sales number and the trend answer "how is today going" in one look; the orange cards answer "what needs me".

**Trade-offs:** the most colour of the four, so it is the one most at risk of ISA-101 colour fatigue; the three rules above and the 4 px strip limit it, and if many cards are orange at once the strips should drop first, keeping the words. Lower contrast than B or C (muted text 5.5:1 on white, 4.5:1 on the page grey), weaker in direct sun; shadows and area tint barely show in glare, which is why meaning never depends on them. Needs one font weight more than B (500).

**Compared with B (earlier recommendation):** D is friendlier and shows the trend; B is stronger for tables (instalments, reports, close the day) and for glare. A workable merge: D for Home, order totals and summaries; B's ledger rows with tabular alignment for reports and closing the day, inside the same tokens.
