---
name: arabic-rtl-ui
description: Arabic and Persian right-to-left UI rules for Next.js + Tailwind apps (device dashboards and business apps) — layout direction, digits (Latin / Arabic-Indic / Persian), calendars (Gregorian / Solar Hijri), money (Toman/Rial/IQD), time zones, number/unit/date formatting, bidi isolation of readings, icon mirroring, device freshness states, chart conventions and Arabic copy. Use for any screen, component or UX spec in app/ or docs/ux.md.
---

# Arabic / Persian RTL UI

## Setup (once per app)

- Root layout: `<html lang="ar" dir="rtl">`.
- Font via `next/font/google`: `IBM_Plex_Sans_Arabic` (UI) — weights 400/500/700, `display: "swap"`. Tabular figures for live numbers: `font-variant-numeric: tabular-nums` (Tailwind `tabular-nums`) so values do not jump.
- Copy `templates/lib/format.ts` and `templates/lib/freshness.ts` into `app/lib/`, and `templates/components/ReadingValue.tsx`, `templates/components/DeviceStatusBadge.tsx` into `app/components/`.

## Layout direction

- Use logical utilities only: `ms-* me-* ps-* pe-* start-* end-* text-start text-end border-s border-e rounded-s rounded-e`. Never `ml/mr/pl/pr/left/right/text-left/text-right` — a reviewer treats these as a bug.
- Flex and grid follow `dir` automatically; do not reverse them manually.
- Mirror directional icons (back/forward arrows, chevrons, "next", progress direction) with `rtl:-scale-x-100`. **Do not mirror**: clocks, refresh, play/pause, checkmarks, signal/battery, logos, charts.

## Numbers, units, dates

- **One locale config for the whole app:** `APP_LOCALE` in `format.ts` sets UI language (`ar`/`fa`), digits (`latn` 0-9, `arab` ٠-٩, `arabext` Persian ۰-۹), calendar (`gregory`, `persian` = Solar Hijri, `islamic-umalqura`), time zone, and money unit. Set it per project from the product brief (it ships with Iraq defaults); if the user can switch language, store the choice and pass the config to the helpers.
- Defaults by audience: device dashboards → `latn` for sensor readings; Persian business apps → `arabext` + `persian` calendar + `Asia/Tehran`; Arabic business apps → `arab` or `latn` as the brief says.
- **Never use the middle dot "·" as a separator** next to Persian or Arabic-Indic digits: it is the same shape as the zero (۰ / ٠), so "۴ · سفارش" reads as "۴۰ سفارش". Use a muted vertical bar element in UI and the Arabic comma "،" in plain text. (Found by the orchestrator in the online-store prototype; no automated check caught it.)
- Never mix digit systems on one screen. **Exception:** the human-readable line under a barcode stays Latin (scanners and suppliers expect it).
- **Money:** `formatMoney(amount)` with amounts stored as integers in the base unit (e.g. whole Toman); a display-only factor converts to Rial (×10). Never store floats for money.
- **User input:** run `toLatinDigits()` on every numeric field before parsing — users type Persian, Arabic-Indic or Latin digits, often with separators.
- **Business day:** use `startOfLocalDay()` with the shop's time zone for "today" totals and closing the day, not the phone's current zone (the owner may be travelling).
- **Always isolate a reading** with `<ReadingValue>` (renders `<bdi dir="ltr">`). Without isolation, `25.4 °C` or `-3.2 kW` reorders inside Arabic text and becomes wrong: the minus sign jumps.
- Same for IDs, MAC/IP addresses, serial numbers, firmware versions, phone numbers: wrap in `<bdi dir="ltr">`.
- Units: SI symbols in Latin (`°C`, `%RH`, `V`, `A`, `kWh`, `dBm`) — they are universal on datasheets and meters. Unit names in prose may be Arabic.
- Dates/times: `formatDate` / `formatDateTime` (calendar and time zone from `APP_LOCALE`; Solar Hijri renders as "۸ آذر ۱۴۰۵"). Relative times ("قبل ٥ دقائق") via `formatRelative`.

## Device freshness — every device view must show it (device projects only)

`freshness.ts` → `deviceFreshness(lastSeen, expectedIntervalMs, now)`:
| State | Rule | Display |
|---|---|---|
| `live` | age ≤ 1.5 × interval | normal values |
| `stale` | ≤ 3 × interval | values greyed + "آخر تحديث قبل …" |
| `offline` | > 3 × interval | "الجهاز غير متصل منذ …", controls disabled |
| `unknown` | never seen | "لم يتصل الجهاز بعد" |

A value must never look live when it is not. Controls for physical outputs show the **acknowledged** device state, with a pending indicator until the device confirms.

## Charts

- Keep the time axis left → right (oldest left). Do not mirror charts; this matches every engineering tool the user will compare against.
- Place the y-axis on the right side (start side) for RTL reading, with the unit in the axis title.
- Gaps: insert `null` points where the device was offline so lines do not bridge missing data (Recharts: `connectNulls={false}`).
- Thresholds drawn as horizontal reference lines in the warning/critical colour, labelled with the value.

## Status colours (Tailwind tokens; define once in `tailwind.config`)

Follow ISA-101 (see `ui-quality`): normal is neutral. `warning` amber-500 · `critical` red-600 · `offline` slate-400. Healthy/connected uses neutral text with at most a small green dot; never green fills, green buttons or green cards for "normal". Colour is never the only signal: add an icon or text.

## Arabic copy

- Write natively; short verbs for buttons: "تشغيل"، "إيقاف"، "حفظ"، "إعادة المحاولة".
- Alerts state what happened, where, and what to do: "الحرارة في المخزن ٣ وصلت 34°C — افحص التبريد". No exclamation marks, no generic phrasing.
- Error messages say what the user can do next, not internal codes (log the code separately).
- Confirmations for physical actions name the device and the action: "إيقاف المضخة ١؟".

## Accessibility and phone use

Tap targets ≥ 44 px, contrast ≥ 4.5:1, `aria-live="polite"` on live readings (throttled), labels on every icon button. Test at 390 × 844 first.

## Review checklist

- [ ] No physical-direction utilities (`ml-`, `pr-`, `left-`, `text-right`…)
- [ ] Every number/ID wrapped in `ReadingValue` or `<bdi dir="ltr">`
- [ ] One digit system across the app
- [ ] Freshness state shown on every device view
- [ ] Chart gaps for offline periods
- [ ] Directional icons mirrored, non-directional icons not
