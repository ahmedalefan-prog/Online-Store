---
name: ui-quality
description: Visual quality standard for device dashboards and control apps — per-project visual direction, ISA-101 high-performance HMI principles, banned generic patterns, complete button/control states, a state gallery route, automated phone screenshots and the visual review checklist. Use for any UI design, UI build, or UI review.
---

# UI quality

Generic interfaces happen when nobody decides how a product should look and nobody looks at the result. This skill fixes both: a written **visual direction** before code, and **real screenshots reviewed** before release.

## 1. Visual direction (ux-designer, before any UI code)

Write `docs/visual-direction.md` from `templates/visual-direction.md`. It must answer, for *this* product:
- **Who looks at it, where, how long:** farmer in sunlight glancing for 3 s; technician in a control room for hours; owner checking at night.
- **Character in three concrete words** with what each means visually (e.g. "calm" = neutral greys, colour only on alarms; "dense" = 6+ readings above the fold; "rugged" = large targets, high contrast for sunlight).
- **Typography:** one Arabic family + weights, the numeric style (tabular, size of the primary reading), scale (max 5 sizes).
- **Colour:** neutral base + status colours reserved for states (see ISA-101 below) + at most one brand accent used sparingly.
- **Density and layout:** grid, spacing unit, what is above the fold on a 390 × 844 phone.
- **Signature element:** one deliberate, product-specific detail (e.g. a reading tile designed like a panel meter, a site-map layout of sensors, a timeline of pump cycles). Not decoration — it must help the task.
- **References:** 2–3 real products or industrial panels whose *specific* qualities are borrowed, and what is taken from each.

🛑 The orchestrator shows the user this direction (plus one rendered key screen from the gallery when available) and waits for approval before the full UI build.

## 2. ISA-101 high-performance HMI principles (default for all device apps)

From the ISA-101 standard for process control displays:
- **Normal is quiet.** Neutral grey/off-white surfaces, dark text. A healthy system shows almost no colour.
- **Colour means abnormal.** Amber = warning, red = critical/alarm, used for nothing else (not for brand, not for decoration, not for "on"). A running pump is shown by text/shape, not by green.
- **Show values in context.** Every key reading has its normal range or threshold visible (range bar, target line), so the operator sees "how far from trouble", not just a number.
- **Trends over snapshots.** A sparkline or short trend beside important values.
- **Redundant coding.** State is shown by colour **and** icon/shape/text — never colour alone (sunlight, colour blindness).
- **Hierarchy by level:** overview (all sites) → area (one site) → unit (one device) → detail/diagnostics.

## 3. Banned patterns (the code reviewer and ui-reviewer treat these as MAJOR)

- Component-library defaults shipped unchanged (default shadcn/MUI look, default Tailwind blue as the only colour).
- Decorative gradients, glassmorphism, glow, neon, background blobs, purple-to-blue anything. (The owner may override this per project — record it as a decision. Glass then goes on chrome only: headers, tab bars, sheets, sticky action bars; cards that carry numbers stay solid; sheets need a stronger opacity (~0.86) to keep muted text ≥ 4.5:1; always add an `@supports not (backdrop-filter)` solid fallback.)
- Emoji used as icons. Mixed icon sets. Icons without labels for actions.
- Every element in an identical rounded card with the same shadow; cards inside cards.
- Huge hero headings or marketing sections inside an operational app; pricing anywhere.
- Centered body text; more than 2 font weights per screen region; more than 5 font sizes per app.
- Generic button text: "إرسال"، "موافق"، "نعم"، "اضغط هنا". Buttons name the action and object: "إيقاف المضخة ٢".
- Status shown only by colour.
- Spinners for > 1 s without saying what is loading; blank screens on error.
- Lorem ipsum, placeholder names, fake round numbers in screenshots — use realistic fixture data.

## 4. Controls must have every state

| Control | Required states |
|---|---|
| Button | default, hover (desktop), pressed, focus-visible, disabled (with reason nearby), loading (label stays, width fixed), success, failure |
| Physical-output toggle (pump, relay) | off, on, **pending** (command sent, not acknowledged), failed (with retry), disabled-offline |
| Input | empty, filled, focus, invalid (message under field), disabled |
| Reading tile | live, stale, offline, sensor fault, out of range (warning/critical), no data yet |

Destructive or physical actions: confirmation that names the device and the action; primary action on the start side; minimum 44 × 44 px target; 8 px minimum gap between adjacent targets.

## 5. State gallery (frontend-developer)

Build `app/app/(dev)/gallery/page.tsx` (route `/gallery`) that renders every key component in **every state from section 4** with fixture data, grouped and labelled, plus each main screen in its main states via `?state=` (e.g. `/devices/demo?state=offline`). Exclude it from production with an env check (`notFound()` unless `NEXT_PUBLIC_ENABLE_GALLERY === "1"`; set it in Preview/CI only).

This makes every state reviewable without real devices.

## 6. Screenshots and automated checks

```
cd app && npm run build && NEXT_PUBLIC_ENABLE_GALLERY=1 npm run start &   # or a Vercel preview URL
node ../.claude/skills/ui-quality/scripts/screenshots.mjs \
  --base http://localhost:3000 --config ../docs/ui-routes.json --out ../reports/screenshots
```
`docs/ui-routes.json` (copy `templates/ui-routes.json`) lists pages and themes. The script captures a 390 × 844 phone at 2× (plus any extra viewports listed), Arabic locale, Baghdad time zone, after fonts load, and runs automated checks:
- `<html dir="rtl">` present
- no horizontal overflow
- interactive targets smaller than 44 × 44 px
- images without `alt`, icon buttons without accessible name
- console errors
- styles actually loaded (fewer than 100 CSS rules = unstyled build)

Options: `--query "lock=off"` appends parameters to every path (gates such as an app-open lock); `--viewport-only` captures the visible screen — use it whenever fixed bars, sheets or glass surfaces are being judged, because full-page shots draw fixed bars mid-page. Pages capture only the first viewport unless they set `"allViewports": true`. Set `"colorSchemes": ["light", "dark"]` when the app supports dark mode. Add `playwright` to `app/` devDependencies and run the script from `app/` so the module resolves.

It writes PNGs, `checks.json`, and `reports/screenshots/index.md` (images embedded, viewable on GitHub from a phone). Exit code 1 if any check fails.

Requires `playwright` in `app/` devDependencies and a browser: `npx playwright install --with-deps chromium`.

## 7. Visual review checklist (ui-reviewer)

Open each screenshot and judge, writing one line per item:
1. **Glance test:** in 3 s, can you tell whether everything is normal? Is the most important reading the most prominent thing?
2. **Hierarchy:** one clear primary action per screen; secondary actions visibly secondary.
3. **Alignment and rhythm:** consistent spacing unit; edges line up; no orphaned elements.
4. **Typography:** sizes from the scale only; numbers tabular and aligned; Arabic text not clipped (check descenders and diacritics), no Latin fallback font in Arabic text.
5. **Colour discipline:** colour appears only for abnormal states and the single accent; normal screen is calm.
6. **RTL:** reading order right-to-left; directional icons mirrored; readings/IDs not reordered.
7. **States:** every state from section 4 present and distinguishable without colour.
8. **Copy:** native Arabic, specific verbs, no generic phrasing, units shown.
9. **Signature element** from the visual direction is present and serves the task.
10. **Banned patterns:** none present.

Verdict: `APPROVED` or `CHANGES REQUIRED` with numbered findings (screenshot file, what is wrong, concrete fix, severity BLOCKER/MAJOR/MINOR).
