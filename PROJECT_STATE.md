# Project state

> The orchestrator reads this file first in every session and updates it before ending every session.
> It is the project's memory: decisions recorded here are not reopened without the user.

## Project
**Online Store** (`ahmedalefan-prog/online-store`). Idea as given by the user: an online store. No further details yet — everything else comes from discovery. Not an electronics project so far (firmware/hardware phases skipped unless discovery says otherwise).

## Current phase
Phase 1 — Discovery, round 1 (problem, goal and store type).

## Approvals
| Gate | Date | Link |
|---|---|---|
| Concept & prototype (design freeze) | | |
| Architecture & parts | | |
| Visual direction | | |
| Release | | |

## Decisions (settled — do not reopen without the user)
| Date | Decision | Why | Ref |
|---|---|---|---|

## Protected contracts
Changing these needs an ADR and the user's approval, never as part of a bug fix:
- `docs/protocol.md` + `docs/schemas/` (device ↔ cloud messages)
- `supabase/migrations/` already applied (schema: add new migrations, never edit old ones)
- `hardware/pinout.md` after parts are ordered
- Screens and flows after the design freeze

## In progress
-

## Open questions / waiting on the user
-

## Change and bug log
| # | Date | Type | Summary | PR | Fix rounds |
|---|---|---|---|---|---|

## Last session
<date> — <what was done, what is next>
