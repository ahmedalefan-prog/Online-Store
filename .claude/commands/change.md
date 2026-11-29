---
description: Request a change after the design freeze — impact analysis and approval before any code changes
argument-hint: <the change you want>
---

Change request from the user:
$ARGUMENTS

1. **Read** `PROJECT_STATE.md` (decisions, protected contracts, design freeze) and `docs/lessons.md`.
2. **Impact analysis — no code changes yet.** Reply in Arabic, one phone screen:
   - What exactly will change (screens, flows, data, device behaviour).
   - What it touches: list files/areas and whether any **protected contract** or **settled decision** is affected.
   - Size: small (one area, < 1 hour) / medium (several areas) / large (contracts or architecture).
   - Risks and what must be re-tested.
   - Options if there is a cheaper way to get most of the value.
   Then ask for approval and stop.
3. **After approval:**
   - Update the documents first (`docs/product-brief.md`, `docs/sitemap.md`, `docs/user-flows.md`, `docs/requirements.md`, and an ADR if a contract or decision changes).
   - UI changes: update the prototype screens and show screenshots before wiring real data, when the change is medium or large.
   - Implement through the owning agents, in its own branch and PR — one change per PR. Change only what the analysis listed; anything else discovered goes into "Open questions".
   - Add or update tests for the changed requirement; full suite and CI green; reviewers as in Phase 6 of `CLAUDE.md` for medium/large changes.
4. **Record** the change in `PROJECT_STATE.md` (decision row if it settles something, and the change log row).
5. **Report** in Arabic: what changed, PR link, preview/APK link, what to check.
