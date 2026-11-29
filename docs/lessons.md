# Lessons learned

Read before starting work. Each entry: what went wrong, why, the rule that prevents it. When a lesson applies to every project, move it into the relevant skill and note "→ moved to <skill>".

| Date | What happened | Cause | Rule now | Where enforced |
|---|---|---|---|---|
| 2026-11-29 | Android app shipped with no styles; build succeeded | `next.config.ts` overwritten, Tailwind Turbopack loader removed | Merge config, never overwrite; check built CSS | → `android-capacitor`, screenshot `styles-missing` check |
| 2026-11-29 | Header under the status bar on Android 15 | Edge-to-edge without safe-area padding | `pt-safe`/`pb-safe` with inset + spacing | → `android-capacitor` templates |
| 2026-11-29 | CI workflow invalid (`hashFiles` in job-level `if`) | Function not available at job level | Detect job with outputs | → `.github/workflows/ci.yml` |
| 2026-11-29 | RTL skill had no Persian digits, Solar Hijri calendar, money format; time zone hard-coded to Baghdad | Skill written for Iraqi device dashboards only | One `APP_LOCALE` config: lang, digits (3 systems), calendar, time zone, money; `toLatinDigits` for input | → `arabic-rtl-ui` (tested) |
| 2026-11-29 | Persian UI showed "۴ سفارش" as "۴۰ سفارش" | Middle-dot separator "·" looks like Persian/Arabic-Indic zero | No "·" next to Persian/Arabic digits; bar element or "،" | → `arabic-rtl-ui`; caught only by looking at screenshots |
| 2026-11-29 | Lint failed after `cap sync` | eslint scanned `android/.../assets/public` (built JS) | Ignore `android/**` in eslint config | → `android-capacitor` |
| 2026-11-29 | App-open lock forced `lock=off` into every screenshot route | Screenshot script has no per-run query parameter | Add a global query option to `screenshots.mjs` (to do) | `ui-quality` (open) |
| 2026-11-29 | Arabic switch left most screens Persian in the first prototype | i18n started key-based for a few screens only | Wrap every UI string from day one; `check:i18n` script reports missing/unwrapped strings | `arabic-rtl-ui` (to document) |
| 2026-11-29 | Section titles and badges rendered at normal weight; build and screenshots passed | Theme reset `--font-weight-*: initial` removed `font-bold`/`font-medium`, Tailwind silently emits nothing for unknown utilities | After resetting a theme namespace, scan code for utilities of that namespace that no longer exist (add a check script) | → `ui-quality` (to add), found by ux-designer reading code |
