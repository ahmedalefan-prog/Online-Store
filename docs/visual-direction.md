# Visual direction: Online Store (Persian back office)

Status: final for the build. Direction D ("ویترین روشن", Cooin-style) plus glass on chrome only, exactly as approved at the design freeze and implemented in prototype v5.
Source of truth for values: `app/app/globals.css`. If this file and the CSS ever disagree, the CSS wins and this file is corrected in the same PR.
Options considered and rejected (A, B, C): `docs/visual-direction-options.md`. Section D there is the starting point; the deviations are listed in "Where the implementation differs from section D" below, and in every case the implementation wins.

## Who, where, how long
- Primary user: the shop owner, the only user, on his own Android phone, one-handed, between customers. Often in the shop under bright light; sometimes at night at home. Sessions are 5 to 60 seconds and very frequent: record an order, take a payment, check stock. A longer session is the daily close.
- A staff member may see the screen over his shoulder. Privacy mode hides purchase prices and profit (shown as "••••"). The design must stay complete and calm with those values hidden.
- Most frequent question: "How is today going, and what needs me now?" Home answers with one big figure (today's net sales) and the cards that need action (debts, low stock, new orders).
- Light, dark, or follow the phone (Settings; default follows the system). Both are first-class: every screen is captured in both.

## Character
| Word | What it means on screen |
|---|---|
| هوادار (airy) | Warm off-white page, one step lighter cards, 16 px page margins, 12 px gaps. Summaries get room: one big centred figure per summary block. |
| رنگ‌معنادار (colour with meaning) | Colour has a fixed job and appears only where the content needs it: orange = needs action, green = money in or paid, blue = orders and neutral information, red = critical only. Everything else is ink on off-white. |
| فشرده در فهرست‌ها (compact in lists) | Summaries are airy; every list is two-line rows inside one surface with hairline dividers, never one card per item, so 8 orders still fit on a screen. |

Not loud: the owner reported glare on the first, whiter version (v4 softening). The page is never pure white, large fills are desaturated, and the strong orange and green are used in small areas only (badges, 4 px strips).

## Typography
- Family: Vazirmatn only, bundled locally through `next/font` (the app is offline-first; no runtime Google Fonts request). Weights loaded: 400, 500, 600. Nothing else may be requested.
- Weights: 400 for body text; 600 for labels, row titles, amounts in lists, buttons, active tab; 500 only for big figures (class `fig`). No region mixes more than two weights.
- Why 500 and not a light weight for big figures: Vazirmatn's Persian zero "۰" is a small dot and thins out at light weights. Verified on the phone screenshots (Home, 44 px: "۵٬۸۵۰٬۰۰۰"): zeros stay readable at 500.
- Scale (5 sizes, nothing else exists in the theme): 12 / 14 / 16 / 24 / 44 px.

| Token | Size / line height | Use |
|---|---|---|
| `text-xs` | 12 / 1.5 | captions, metadata, tab labels, pills, units next to figures (units use 14) |
| `text-sm` | 14 / 1.65 | body text, row subtitles, list amounts, small buttons, section titles |
| `text-base` | 16 / 1.6 | screen titles in the header, inputs (16 stops browser zoom), primary buttons, sheet titles |
| `text-2xl` | 24 / 1.4 | secondary figures (order totals, card counts) |
| `text-hero` | 44 / 1.25 | the one headline figure per summary (Home sales, order remaining balance) |

- Figure rules: proportional figures, not tabular (`font-variant-numeric: normal`; tabular figures leave a gap around the small Persian zero and make "۱٬۴۰۰٬۰۰۰" read as separate numbers). Big figures use `fig` (500, letter-spacing -0.02em). The unit "تومان" sits beside the figure at 14/400 muted (`BigFigure`, `BigMoney`). Amounts in lists are 14/600 with the unit at the same size.
- Every number, amount, date, phone and ID is wrapped in `<bdi>` (phones and barcodes also `dir="ltr"`), so the bidi algorithm never reorders it. Use `Money`, `BigMoney`, `Num`, `Digits` from `ui.tsx`; never format inline.
- Digit systems (set by the UI language, overridable in Settings):
  - Persian UI: Persian digits ۰–۹ (`arabext`).
  - Arabic UI: Arabic-Indic digits ٠–٩ (`arab`).
  - Optional Latin digits 0–9 in Settings (state `rial-latin`).
  - Fixed regardless of setting: the PDF invoice and labels use Persian digits; Latin digits only under the barcode bars.
  - Thousands separator comes from `Intl` ("٬"); never type separators by hand. Negative amounts use the real minus sign U+2212 inside `<bdi dir="rtl">`.
- Separator between inline facts: a muted vertical bar `|` (`Sep`), never "·" (it reads as a Persian zero; this caused fix loop 1). Running text uses "،".
- Currency: Toman by default; Rial is a display setting (factor 10). Unit string always follows the figure.

## Colour
All tokens are CSS variables in `globals.css`; the Tailwind theme resets the default palette (`--color-*: initial`), so only these names exist. Never write a hex in a component; use the token. Roles with a "text" variant exist because the fill colour is too light for 4.5:1 text on the surface.

### Neutrals
| Token | Light | Dark | Role |
|---|---|---|---|
| `surface` | `#edece8` | `#0f0f0f` | page |
| `panel` | `#f8f7f4` | `#1a1a1c` | cards, inputs, segmented control |
| `ink` | `#1c1c1e` | `#f5f5f5` | text, primary button fill, active tab, selected state |
| `muted` | `#5e6064` | `#9ea1a5` | secondary text, captions, placeholder |
| `muted-strong` | `#43464a` | `#c3c5c8` | labels that sit on glass; neutral pill text |
| `line` | `#d6d5d0` | `#2b2b2e` | hairlines, input borders, switch-off track |
| `soft` | `#e4e3de` | `#242427` | hover, pressed, neutral fills, disabled button |
| `edge` | transparent | `#2b2b2e` | card outline: none in light (shadow instead), 1 px in dark |
| `accent` / `accent-ink` | `#1c1c1e` / `#f8f7f4` | `#f5f5f5` / `#0f0f0f` | primary button, active tab bar, selected chip, switch on (ink is the accent) |
| `accent-hover` / `accent-press` / `accent-soft` | `#34343a` / `#4a4a50` / `#e0dfda` | `#dcdcdf` / `#c4c4c8` / `#2e2e32` | button states, selected chip fill, row flash |
| `on-fill` | `#faf9f6` | `#0f0f0f` | icon on a solid colour badge (turns ink in dark) |

### Meaning colours
| Meaning | Where it is used | Light: disc / strip / text / soft | Dark: disc / text / soft |
|---|---|---|---|
| Orange: needs action | debts, unpaid, remaining balance, low stock, backup overdue | `#d4572b` / `#f08a63` / `#ad3e0e` / `#f8e4d9` | `#ff7141` / `#ff8a63` / orange at 14% |
| Green: money in, paid | 7-day sales line and area, "more than yesterday", paid progress, payment rows | `#14805c` / `#46bf9b` / `#08694b` / `#d9eee4`; chart line `#1c9672`, area green at 12% | `#21ce99` / `#3ddbaa` / green at 14%; chart line `#21ce99`, area at 16% |
| Blue: orders, neutral info | new-orders badge, links, ghost buttons, info pills | `#4560d4` / none / `#2c4fc9` / `#e0e5f6` | `#6f8cff` / `#8ca3ff` / blue at 16% |
| Red: critical only | overdue instalments, cancel order, void payment, validation errors | `#a82116` / none / same as fill / `#f6dfda` | `#ff6b5e` / same / red at 14% |
| Ink / grey | everything else | | |

- Blue never forms a strip. Red never forms a strip or a large fill.
- Legacy names `warn`, `warn-soft`, `ok`, `ok-soft` alias the orange and green text and soft tokens. New code uses the colour names (`orange-text`, `green-text`), not the aliases.
- Status is never colour alone: every pill and notice has an icon and a word (`Tag`, `Notice`).
- Dark mode: no shadows, 1 px borders instead; icons on solid fills turn ink; soft fills are the colour at 12 to 16% alpha.

### Measured contrast (WCAG 2.x relative luminance, computed by hand in this pass from the hex values; the three values marked * are the implementer's own measurements from the CSS comments)
| Pair | Light | Dark |
|---|---|---|
| `ink` on page | 14.4:1* | 17.7:1 |
| `ink` on card | 15.8:1 | 15.9:1 |
| `muted` on page / on card | 5.3:1* / 5.9:1* | 7.4:1 / 6.7:1 |
| `muted-strong` on glass | about 8:1* | about 10:1 |
| `orange-text` on page / card / `orange-soft` | 5.1:1* / 5.6:1 / 4.9:1 | 8.3:1 / 7.5:1 / above 6.5:1 |
| `green-text` on page / card / `green-soft` | 5.7:1 / 6.3:1 / 5.5:1 | 10.9:1 / 9.9:1 |
| `blue-text` on page / card / `blue-soft` | 5.8:1 / 6.4:1 / 5.4:1 | 8.1:1 / 7.3:1 |
| `danger` on page / card / `danger-soft` | 6.1:1 / 6.8:1 / 5.7:1 | 6.9:1 / 6.2:1 |
| `on-fill` icon on orange / green / blue disc (needs 3:1) | 3.9:1 / 4.7:1 / 5.2:1 | 7.1:1 on orange |
| chart line on card (needs 3:1) | 3.5:1 | above 9:1 |
| `muted` on `soft` (disabled button) | 4.9:1 | not measured |
| `muted` over light glass, worst case (glass over the green strip) | about 5.0:1 | |

Anything not listed (for example dark `on-fill` on green and blue) was not measured here. The `ui-reviewer` checks the rest from the screenshots.

## Glass (owner's request; overrides the ui-quality "glassmorphism" ban for this project)
Where, and only here: sticky header (`TabHeader`, `DetailHeader`, `WorkHeader`, `ListHeader`), tab bar, the "ایجاد" create button, sheets and dialogs, sticky action bars (`Screen` `bar` prop), the demo banner.
Never on content: any card, row, chart or figure that carries a number stays solid (`card` utility). Glass is never nested inside glass, never used for a toast (toast is solid ink).

| | Light | Dark |
|---|---|---|
| `glass` (bars, button) | `rgb(248 247 244 / 0.72)`, 1 px border `rgb(255 255 255 / 0.4)`, edge `0 0 0 0.5px rgb(40 34 20 / 0.12)` | `rgb(28 28 30 / 0.6)`, border `rgb(255 255 255 / 0.08)`, edge `0 0 0 0.5px rgb(0 0 0 / 0.5)` |
| `glass-strong` (sheets, dialogs) | `rgb(248 247 244 / 0.9)` | `rgb(28 28 30 / 0.84)` |
| Backdrop | `blur(20px) saturate(180%)` for both | |
| Scrim behind a sheet | `rgb(0 0 0 / 0.38)` | `rgb(0 0 0 / 0.6)` |
| Solid fallback | `#f8f7f4` | `#1c1c1e` |

- Sheets are denser than bars because they hold forms and muted text sits on a dimmed page. Skill guidance is about 0.86; the implementation uses 0.9 in light and 0.84 in dark. Keep these.
- Fallback: `@supports not (backdrop-filter / -webkit-backdrop-filter)` swaps to the solid colour, so an old Android WebView still gets readable chrome.
- Glass needs something to blur: bars are `fixed` or `sticky` and content scrolls under them. A glass element on a flat page looks like a plain tint; that is acceptable.
- Text on glass uses `ink` or `muted-strong`, not `muted` on small sizes, because the background under it changes as content scrolls.
- Performance: at most one full-width glass bar at the top, one at the bottom, and one sheet at a time, plus the create button. Do not add more blurred layers; mid-range Android drops frames.
- Safe areas: header and banner respect `--inset-top`; tab bar and action bars respect `--inset-bottom` (Capacitor injects `--safe-area-inset-*`, browsers use `env()`).

## Cards and strips
- Card (`card`): `panel` fill, radius 10, light shadow `0 1px 2px rgb(60 50 30 / 0.06), 0 2px 12px rgb(60 50 30 / 0.07)`; dark: no shadow, 1 px `edge` border.
- Strip (`StripCard`, `InfoCard` `strip` prop): a 4 px bar on the top edge, only when the content needs action (orange) or is money in (green). Neutral cards (details, items, summary, history, recent orders, new-orders count) have no strip. If many cards are orange at the same time, drop the strips first and keep the words (ISA-101 colour fatigue).
- Strip colours are separate tokens (`orange-strip`, `green-strip`), softer than the badge colours. They are decorative; meaning is always carried by words and an icon as well.
- Badge (`Badge`): 36 px round disc, solid meaning colour, icon in `on-fill`. Neutral variant uses `line` and `muted-strong`.
- Cards sit directly on the page, never inside another card. A titled card puts its title inside (`InfoCard`): 600 weight, optional meta at the other end in 12 px muted.
- Big centred figure (`BigFigure`): 12 px muted caption above, 44 px `fig` number, unit beside it. This block is centred; body text never is (the only centred text is figures, empty states and the toast).

## List pattern (all list screens, set in v5)
1. Header: title; optional labelled "add" button (small, pill, icon + words); search icon; filter button; privacy eye. With an add button the filter collapses to an icon so the row fits at 360 px.
2. Search is collapsed. The search icon swaps the title row for a search field (pill, 44 px, clear button, back button closes it and clears the text).
3. Filters: one "فیلتر" button opens one bottom sheet with every filter group as chips. Choices apply live; the footer shows "نمایش N نتیجه" and "پاک کردن". An active-filter count sits on the button. While filters are active, one summary row (`ActiveFilters`) shows them under the header; no chip bars on the page.
4. One segmented control at most, directly under the header, for the main subdivision (Orders: باز / تحویل‌شده / لغوشده, each with a count). A delivered-but-unpaid order appears in both باز and تحویل‌شده (owner accepted).
5. Rows: two lines inside one surface, hairline dividers, grouped by date heading when time matters. Line 1: name (600) at the start, amount at the end. Line 2: facts separated by `|` (order number, channel, item count, age), and a pill only when something is outstanding ("پرداخت‌نشده", "مانده ۲٬۶۰۰٬۰۰۰"). A fully settled row shows no pill.
6. Rows are at least 48 px (`Row` min-h 48; list rows are about 64 to 70 px in the screenshots).
7. States for every list: loading (say what is loading), empty (`Empty`: icon, one sentence, the action that fixes it), no results (with "clear filters"), error (message and retry).

## Controls and states
| Control | Look | States implemented |
|---|---|---|
| Primary button | pill (radius 55), `accent` fill, 600, min 44 px (large 50 px) | default, hover, pressed, focus-visible, disabled (`soft` fill, `muted` text, reason shown nearby), loading (spinner, `aria-busy`) |
| Secondary | 1.5 px `ink` outline, transparent | same set; disabled turns border to `line` |
| Ghost | `blue-text` text, no border | hover and pressed `blue-soft` |
| Danger | 1.5 px `danger` outline, `danger` text; always opens a confirmation sheet | same set |
| Icon button | 44 px round, ink icon, always has `aria-label` | hover, pressed, `aria-pressed` for toggles (privacy eye) |
| Chip | pill, 44 px, 1 px `line`; selected: `ink` border, `accent-soft` fill, 600, check icon | default, selected, pressed |
| Segmented | pill container, active segment is an `ink` pill with `accent-ink` text; check icon only in the non-compact form | default, active |
| Tag (pill) | 12 px 600, soft fill + text variant + icon | neutral, ok, warn, danger, info |
| Input | 44 px, radius 10 (forms) or pill (search only), `panel` fill, 1 px `line` | empty, filled, focus (3 px ink outline), invalid (2 px `danger` border, icon + message under field), disabled (`surface` fill) |
| Switch | 48 × 28, track `accent` when on (check in the thumb) or `line` when off | on, off, disabled |
| Stepper | pill group, 44 px plus and minus | disabled at min and max, `aria-live` value |
| Notice | radius 10, 1 px border, icon + 14 px 600 text; info uses `line`/`panel`, warn uses orange, danger uses red | `role="status"` for info, `role="alert"` for warn and danger |
| Toast | solid `ink` pill-rectangle, `accent-ink` text, icon; above the create button | success, warn |

- Focus: `:focus-visible { outline: 3px solid ink; outline-offset: 2px }`, everywhere.
- Touch targets: at least 44 × 44 px with at least 8 px between neighbours. Buttons name the action and the object ("ثبت پرداخت ۴۰۰٬۰۰۰ تومان", "تحویل سفارش ۱۰۴۸"); generic "تأیید" or "ارسال" are not allowed.
- Dangerous actions (cancel order, void payment, deliver, close the day, restore backup) open a sheet that names the object and the effect; the danger action is the start-side button, the safe one is the full-width neighbour. Wording and the acknowledged state are in `docs/ux.md`.
- Sheets (`Sheet`): bottom-aligned, `glass-strong`, top radius 20 (`radius-sheet`), 40 × 4 grab bar, title row with a close button, max height 88 dvh, internal scroll, footer separated by a hairline and padded by the safe area; closes with the scrim, the close button, or Escape; focus moves into the dialog on open.

## Icons
- One hand-drawn stroke set on a 24 px grid (`Icon.tsx`), single weight, `currentColor`. No emoji, no second icon family. Sizes: 24 for the tab bar, 20 inside buttons and rows, 16 to 18 inside pills and notices, 12 inside the switch thumb.
- Mirroring in RTL: only directional icons mirror (`back`, `chevron`, `undo`). Everything else is drawn identically in both directions, including `arrowUp`, `arrowDown`, check, plus, clock/calendar, search, share, sliders, and `refresh`.
- Icons never stand alone for an action unless they are a universally understood header icon (search, privacy eye, close, back) and carry an `aria-label`. Every other action has words. The create button is an icon plus the word "ایجاد".
- Tab bar: five tabs (خانه، سفارش‌ها، فروش سریع، محصولات، بیشتر), icon over a 12 px label, the active tab has a 3 px ink bar on top, `ink` 600 versus `muted-strong` 400.

## Motion
- Principle: motion only confirms or explains; nothing decorative, nothing that moves content while the owner is about to tap it.
- Colour and background transitions on controls: Tailwind default (150 ms).
- Create button reveal on Home: opacity 200 ms.
- Wrong PIN: `shake`, ±8 px, 0.3 s, twice. Saved or changed row: `flash-line`, 0.8 s ease-out from `accent-soft` to `panel`. Spinner: `animate-spin`, only inside a loading button or beside a named loading label.
- Reduced motion: `prefers-reduced-motion: reduce` turns off `shake` and `flash-line`. Spinners and opacity fades are exempt because they carry state; keep them short.
- Sheets and route changes have no animation in v5. If added in the build: at most 200 ms, transform and opacity only, and disabled under reduced motion.
- No parallax, no count-up on figures, no skeleton shimmer longer than the load itself.

## Charts
- One chart in the app today: the 7- and 30-day sales area (`SalesChart`), reused by reports. Rules for any new chart:
  - Time runs left to right, oldest on the left, newest on the right, in the RTL UI too (numbers and time axes are not mirrored; see the arabic-rtl-ui skill). Axis labels are three at most (first, middle, last).
  - Line: 2.5 px, green (money in), `green-line` token. Area under it: flat tint (`green-area`, 12% light and 16% dark), never a gradient (banned).
  - A dashed average line in `muted` at 55% opacity, so the value is shown in context (ISA-101: trend beside the value). Today's point is a ring (`panel` fill, 2.5 px green stroke).
  - A day without data (shop closed) breaks the line; nothing is drawn across the gap. A single isolated day is a dot.
  - Every chart has a text equivalent right beside it: the delta against yesterday in words ("۱٬۲۵۰٬۰۰۰ تومان بیشتر از دیروز") with an arrow icon, and `role="img"` with an `aria-label`.
  - Colour in charts follows the meaning table: green for money in, orange for something that needs action, never blue for a series unless it is orders.
  - Privacy mode: charts of sales are not sensitive; any chart of profit or cost is hidden entirely, not blurred.

## Spacing, radii, shadows
- Spacing unit 4 px (Tailwind scale). Page margin 16 px (`px-4`), gap between cards 12 px, section padding 12 px vertical, rows min 48 px, header 56 px (`h-14`), tab bar 64 px plus safe area, content width capped at `max-w-lg` (512 px), centred on larger screens.
- Radii: 6 / 8 / 10 for small elements, inputs and cards (`radius-xl` = 10), sheet top 20, controls and badges pill (`radius-full` = 55 px, which is a pill for every control height used; do not use it for tall elements).
- Shadows: `shadow-card` on cards in light only; `shadow-float` (`0 4px 14px rgb(40 34 20 / 0.2)`) on the toast; the create button adds a soft drop shadow. Dark mode: none at all.
- Above the fold on 390 × 844 (Home): demo banner (prototype only), header, caption and the 44 px sales figure with profit line, range tabs (امروز | ۷ روز | ۳۰ روز), the 7-day chart card, then the debts card; the low-stock and new-orders cards start at the fold, and the tab bar is always visible.

## Signature element
The strip card with the big figure. A centred 44 px sales figure with range tabs and a 7-day area chart (green line, flat tint, dashed average, ringed point for today, delta against yesterday), followed by orange-strip cards for what needs action. On an order, the remaining balance is the big figure with a paid-progress bar. It answers "how is today going" and "what needs me" in one look, and it is the one place the app is allowed to be generous with space.

## References
| Reference | What we take from it |
|---|---|
| "Cooin" wallet UI kit (the owner's choice) | Big centred light figure with a small caption, airy cards with a thin coloured top strip, round badges, pill buttons, soft area chart |
| ISA-101 high-performance HMI | Quiet normal state; colour with a job and never alone; value in context (average line, delta); trend beside the number |
| Translucent system chrome on Android and iOS | Blur only on bars, sheets and floating controls so content passes underneath; solid fallback |

## Where the implementation differs from section D (the implementation wins; all approved with prototype v3 to v5)
| Item | Section D | Implemented | Why |
|---|---|---|---|
| Page and card | `#F4F4F5` / `#FFFFFF` | `#edece8` / `#f8f7f4` | v4: owner reported glare; warm off-white, never pure white |
| Ink | `#0F0F0F` | `#1c1c1e` | softer; contrast still 14.4:1 |
| Muted, line | `#65686C`, `#E4E5E8` | `#5e6064`, `#d6d5d0` | page got darker, so muted darkened to keep contrast; line must show on the new page |
| Orange solid / text | `#E5501A` / `#B8420F` | `#d4572b` / `#ad3e0e` | calmer discs; text darkened to 5.1:1 on the page |
| Orange strip | `#FF7141` | `#f08a63` | desaturated large fill |
| Green solid / text / line / strip | `#0B8A62` / `#0B7D5A` / `#12A87A` / `#21CE99` | `#14805c` / `#08694b` / `#1c9672` / `#46bf9b` | same reasoning; text 5.7:1 on the page |
| Blue solid / text | `#3B5FE8` / `#2F54D6` | `#4560d4` / `#2c4fc9` | softer disc; text 5.8:1 on the page |
| Critical red | `#B42318` | `#a82116` | slightly deeper for the darker page |
| Figures | tabular | proportional | tabular figures gap out the small Persian zero |
| Glass | none ("no glass") | on chrome only | owner's request after D was chosen (PROJECT_STATE decision) |
| Card shadow | `0 2px 14px rgba(15,15,15,.08)` | two-layer warm shadow (see above) | warm neutral shadow suits the new page |
| Dark mode | tokens listed in D | same hex values for surfaces, text, orange, green, blue, red; added glass and scrim tokens | matches |
| Typography weights | 400 / 500 / 600 | 400 / 500 / 600 | matches; 500 limited to figures |

## Not this
- Not a SaaS dashboard: no sidebar, no KPI-tile grid with identical cards, no chart on every screen, no hero section, no marketing copy, no pricing anywhere.
- Not colourful: no brand colour on chrome, no coloured strip on a routine card, no green "success" fill for a normal state, no more than one strip colour on a card, no red for anything that is not critical.
- Not heavy glass: no glass cards, no blur on content, no coloured blur blobs, no gradients, glow or neon, no frosted layer over another frosted layer.
- Not a toy: no emoji icons, no mixed icon sets, no illustrations in empty states (an icon disc and one sentence).
- Not a spreadsheet: no card per list item, no dense tables of tiny text; when a table is needed (reports, close the day) use rows with a label at the start and a figure at the end, no horizontal scroll.
- No light font weights for figures, no tabular figures, no "·" separator, no centred body text, no more than five font sizes, no more than two weights in one region.
- No icon-only actions except the four header icons (search, privacy, close, back), no generic button text, no status by colour alone, no spinner without a label naming what is loading, no blank screen on error.
- No lorem ipsum or round fake numbers in screenshots; use the realistic fixtures.

## How to add a new screen (developer checklist)
1. Pick the shell: `Screen` with `TabHeader` (top-level tab), `DetailHeader` (detail, back button), `ListHeader` (a list, see the list pattern), or `WorkHeader` (a full-screen task with a close button). Pass `tab`, `fab` and `bar` as needed; do not build your own header or bottom bar.
2. Build from `ui.tsx` and the shared components only: `Panel`/`InfoCard`/`StripCard`, `Divided` + `Row`, `KV`, `Tag`, `Badge`, `Button`, `Chip`, `Segmented`, `Notice`, `Empty`, `Field`/`TextField`/`NumberField`, `Sheet`. If a piece is missing, add it to `ui.tsx` and the gallery first.
3. Put the single most important figure first (`BigFigure`/`BigMoney` for summaries, a 24 px figure in a card for secondary ones). One primary button per screen; the rest are secondary or ghost.
4. Colour by meaning only (table above). Use token class names (`text-orange-text`, `bg-green-soft`), never hex and never a Tailwind default colour (they do not exist in the theme). Strips only on cards that need action or show money in.
5. Every value goes through `Money`, `Num`, `Digits`, `fmt.*`; wrap in `<bdi>`; use `Sep` between inline facts; check both languages (`?lang=ar`) and the three digit systems.
6. Use logical properties only (`ps-`, `pe-`, `ms-`, `me-`, `start-`, `end-`, `text-start`); no `left`, `right`, `ml`, `mr`. Mirror only `back`, `chevron`, `undo`.
7. Sensitive values (cost, profit, supplier prices) use `sensitive` so privacy mode shows "••••"; check the privacy-on screenshot.
8. Weights: only `font-normal`, `font-semibold`, and `fig`. Sizes: only `text-xs/sm/base/2xl/hero`.
9. Add the states: loading, empty, error, offline-irrelevant (data is on the phone), no results, validation errors with icon + message under the field, disabled with a reason, and the privacy-on and privacy-off variants if money is shown.
10. Add every state to `docs/ui-routes.json` (light and dark), run the screenshot script, and look at the images: glance test (3 seconds), text not clipped, nothing under the tab bar or the create button, 44 px targets, contrast of any new colour pair measured and added to the table above.

Known pitfalls to check in review: classes `font-bold` and `font-medium` do not exist in this theme (see the report that accompanied this file), so a heading that must be bold has to use `font-semibold`; and the sticky header and create button sit over content, so give the last element enough bottom padding (`Screen` does this when `tab`, `fab` and `bar` are set correctly).
