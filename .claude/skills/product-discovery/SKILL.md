---
name: product-discovery
description: Discovery before building — structured interview rounds with the user, product brief, sitemap and user flows, an Arabic "project concept" document, and a clickable prototype the user reviews on the phone before any real build. Ends with a design freeze. Use at the start of every project and whenever the user proposes a large new feature.
---

# Product discovery

Most expensive rework is not a bug: it is the right code for the wrong product. Discovery prevents it by agreeing on the product **in words, then in pictures, then in clicks** before architecture or production code exist.

Nothing in Phases 3+ starts until the user approves the concept and the prototype (design freeze).

## Step 1 — Interview in rounds (requirements-analyst, via the orchestrator)

- Rounds of **3–5 questions**, each with a **proposed default** and short options, so the user can answer from a phone with "موافق" or a letter. Ask in Arabic.
- One theme per round, in this order (skip what the request already answers):
  1. **Problem and goal** — why it exists, what success looks like in numbers.
  2. **Users and roles** — who uses it, where, on which device, what each role may see and do.
  3. **Scope** — must have now / later / never. Push hard on "never": it is the cheapest decision.
  4. **Screens and journeys** — the main journeys step by step ("the owner opens the app in the morning and…").
  5. **Data** — what is stored, how things relate, what must be searchable, kept how long, exported/printed.
  6. **Constraints** — offline use, number of users/devices/items, languages, printing, payments, integrations, budget for hardware.
  7. **Electronics only:** what is measured or controlled, where the device lives, power, connectivity on site, what must happen on failure.
- After each round, restate what was understood in 3–5 lines and ask for corrections before the next round.
- Questions bank: `references/questions.md`. Use it to avoid forgetting topics, not as a script.
- Stop when every theme has an answer or an accepted default. Typical: 3–6 rounds.

## Step 2 — Product documents (requirements-analyst)

From `templates/`:
- `docs/product-brief.md` — goal, users/roles, scope (Now / Later / Never), success measures, assumptions, open decisions.
- `docs/sitemap.md` — every screen, its purpose, who sees it; Mermaid navigation map.
- `docs/user-flows.md` — main journeys as numbered steps + Mermaid flowcharts, including error and offline paths.
- `docs/data-model.md` — entities, key fields, relations (Mermaid `erDiagram`), retention.
- `docs/requirements.md` — measurable FR/NFR derived from the above (as before).

## Step 3 — Clickable prototype (ux-designer defines, frontend-developer builds)

The prototype is built **inside `app/`** as real Next.js routes with fixture data, so approved screens become the real app's skeleton instead of throwaway work.
- Every screen in `docs/sitemap.md` exists and is reachable; every main journey in `docs/user-flows.md` can be clicked end to end.
- Data from `app/lib/fixtures/` — realistic Arabic names, prices, readings; enough rows to feel real (e.g. 40 products, 3 devices with live-moving readings driven by a timer).
- Forms validate and "save" to memory only; nothing talks to a backend yet.
- A thin fixed banner on every page: "نموذج تجريبي — البيانات وهمية".
- Neutral styling (system font, greys, one accent) — layout, content and flow are being judged, not colours. Visual direction comes after the freeze.
- Electronics: simulate the device in the browser (readings drift, an alarm triggers after 30 s, the device goes offline on a button) so the user sees how the system behaves, not just static numbers.

Then the ui-reviewer captures screenshots of every screen (`reports/screenshots/index.md`).

## Step 4 — Project concept for the user (orchestrator)

Write `docs/concept.md` from `templates/concept.md`, **in Arabic**, readable on a phone in under 5 minutes:
1. The project in one paragraph.
2. **How it works — a day in the life:** a short story per role walking through the real journeys, with screenshots inline.
3. Screen map (Mermaid) and the screen gallery.
4. What is in the first version / later / not at all.
5. Electronics: device block diagram and the device lifecycle (install → provision → normal → alarm → offline → update).
6. Decisions taken on defaults that the user should double-check.
7. Risks and open questions.
8. What happens next and the next approval point.

Deliver: open a PR titled `Concept: <project>` containing the docs, prototype and screenshots. Send the user:
- link to `docs/concept.md` on GitHub (renders Mermaid and images on a phone),
- the Vercel preview link of the PR to click through the prototype (if the repo is not yet connected to Vercel, ask the user to connect it once; meanwhile the screenshots carry the review),
- 3–5 specific questions where feedback is most valuable.

## Step 5 — Iterate, then freeze

- Collect feedback as a numbered list; apply all items in one revision; resend. Usually 1–3 revisions.
- When the user approves: record **"Design freeze: <date>"** in `PROJECT_STATE.md` with the approved PR link. Merge the PR.
- After the freeze, any change to scope, screens or flows goes through `/change`, which shows impact and cost before doing anything.
