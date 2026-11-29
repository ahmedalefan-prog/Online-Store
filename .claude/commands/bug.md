---
description: Report a bug — reproduce it with a failing test first, then fix the smallest thing, then prove nothing else broke
argument-hint: <what happened, what you expected, where; attach a screenshot if possible>
---

Bug report from the user:
$ARGUMENTS

Follow this order exactly. Do not skip to fixing.

1. **Read** `PROJECT_STATE.md` and `docs/lessons.md`. Check the change and bug log: has this, or something like it, happened before?
2. **Restate** the bug in Arabic in 2–3 lines (what happens, what should happen, where). If anything essential is missing (which screen/device, steps), ask one short question and stop.
3. **Locate** the cause by reading code, logs (`device_logs`, Vercel/Supabase logs) and recent changes (`git log -p` on the related files). Write the root cause in one sentence. If two causes are plausible, say so and test both.
4. **Reproduce** with an automated test that fails now (unit, simulation scenario, RLS test, Playwright, or screenshot check — whichever layer the bug lives in). If it truly cannot be automated (hardware-only), write the manual reproduction steps in the test report instead and say so.
5. **Fix** the smallest thing that removes the root cause, through the agent that owns that area. No refactors, no unrelated improvements, no renames. Protected contracts (`PROJECT_STATE.md`) may not change in a bug fix: if the fix needs it, stop and ask the user.
6. **Verify:** the new test passes, the full test suite passes, CI is green. UI bugs: re-capture the affected screens and look at them.
7. **Record:** one row in the change and bug log of `PROJECT_STATE.md` (with fix rounds count). If the cause could happen again in other projects, add a row to `docs/lessons.md` and fix the relevant skill.
8. **Report** in Arabic: cause in one line, what changed, how it was proven, PR link, and what the user should check (on the device/phone if relevant).
