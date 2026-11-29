# Lessons learned

Read before starting work. Each entry: what went wrong, why, the rule that prevents it. When a lesson applies to every project, move it into the relevant skill and note "→ moved to <skill>".

| Date | What happened | Cause | Rule now | Where enforced |
|---|---|---|---|---|
| 2026-11-29 | Android app shipped with no styles; build succeeded | `next.config.ts` overwritten, Tailwind Turbopack loader removed | Merge config, never overwrite; check built CSS | → `android-capacitor`, screenshot `styles-missing` check |
| 2026-11-29 | Header under the status bar on Android 15 | Edge-to-edge without safe-area padding | `pt-safe`/`pb-safe` with inset + spacing | → `android-capacitor` templates |
| 2026-11-29 | CI workflow invalid (`hashFiles` in job-level `if`) | Function not available at job level | Detect job with outputs | → `.github/workflows/ci.yml` |
