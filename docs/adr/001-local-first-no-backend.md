# ADR-001 — Local-first on the phone, no backend

Status: Proposed (Phase 3 gate) · Date: 2026-11-29 · Deviates from the default stack in `CLAUDE.md`

## Context
The default stack is Supabase (Postgres + RLS + Realtime), MQTT/HTTPS device↔cloud, Vercel deploys. In discovery round 6 and the concept review the owner settled:
- Data lives **on the phone only**; the app must work fully offline.
- Single owner, one Android phone, used inside Iran (VPN usually on) and abroad.
- Backup = a file the owner shares anywhere through the share sheet; no cloud service integration; backups not encrypted.
- No accounts, no roles, no logins.

Iran-specific facts behind this: US cloud services can be unreliable or blocked from Iran, and Telegram is filtered (`PROJECT_STATE.md`, risks). The device-project defaults (MCU, firmware, OTA, Wokwi, `docs/protocol.md`) have nothing to act on.

## Options considered
| Option | For | Against |
|---|---|---|
| A. Supabase as the main DB (default) | Template default, multi-device later, Realtime | Needs network for every action (fails NFR-03); reachability from Iran uncertain; accounts and RLS for a single user add moving parts; owner rejected it |
| B. Local DB + sync to a server | Offline plus multi-device | Sync conflict handling, a server to run and pay for, still a reachability problem; no requirement needs a second device |
| **C. Local DB only, backup file through the share sheet** | Works offline and abroad identically; no server, no secrets, no hosting; matches the owner's decision | Phone loss loses data since the last backup; no multi-device; no remote diagnostics |

## Decision
**C.** The Android app is the whole system. No Supabase, no Edge Functions, no MQTT, no Vercel production deploy. Vercel stays only for **PR previews** of the web build (fixtures in memory), which the owner uses to look at screens.

Consequences for template rules:
- `supabase/` is not created. `docs/protocol.md` and `docs/schemas/` (protected contracts) do not exist; the protected contract becomes the **DB schema migrations** (`app/lib/db/migrations/`, append-only) and the **backup format** (ADR-004).
- The `android-capacitor` skill rule "All server logic goes to Supabase" does not apply; all logic runs in the WebView (skill gap, see reply).
- Remote logs are replaced by a local `app_log` table (SEC-07 forbids sending data).

## Consequences
- + No network dependency, no running cost, no secrets except the APK signing key.
- + Simpler threat model: data stays in app-private storage.
- − Backups depend on the owner (banner when overdue, ADR-004).
- − A second device or staff app later is a new project (sync layer + ADR).
- − Debugging needs the owner to share a backup (which contains `app_log`).
