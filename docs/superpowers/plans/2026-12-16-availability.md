# Specialist Availability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Working Availability tab for specialists (modes, location, weekly hours, time off) plus availability shown to clinics.

**Architecture:** Two new Postgres tables with own-row RLS; clinics read via a security-definer RPC. `@dc/shared` gets typed data functions and pure helpers; the mobile tab follows the Stitch "Manage Availability" screen.

**Tech Stack:** Supabase (Postgres, RLS, RPC), `@dc/shared` (TS + Jest), Expo Router / NativeWind / RNTL.

**Spec:** `docs/superpowers/specs/2026-12-16-availability-design.md`

## Global Constraints
- Gate before every commit: `bunx turbo run typecheck lint test --filter=mobile --filter=@dc/shared --filter=admin` (from repo root).
- Weekday 0–6 with Sun=0; minutes from local midnight; ranges ≥ 30 min, 30-min steps; picker 6 AM–10 PM.
- Every new table: explicit `grant ... to authenticated`.
- Never run prettier; await every `fireEvent`; never commit `.agents/`, `.claude/skills/`, `skills-lock.json`, `deno.lock`, `apps/mobile/google-services.json`.
- Commit per task; push once at the end.

## Review Focus
- Overlapping ranges on the same weekday (incl. edit of an existing row against itself) → rejected with a readable message, own row ignored on edit. Test in Task 2 (`findOverlap`) and trigger in Task 1.
- Adding the same day off twice → no error (idempotent). Task 2 test.
- Specialist unticks the last consultation mode → blocked with "Keep at least one mode". Task 3 test.
- A preferred time ending exactly at a range end (e.g. 8:00 PM for 5–8 PM) → counts as outside (a consultation can't start at closing). Task 2 test.
- Specialist with no hours set → clinic sees no Availability section and no hint. Task 2 test (`availabilityHint` returns null).

---

### Task 1: Migration

**Files:** Create `supabase/migrations/20261217120000_availability.sql`

- [ ] Tables `consultant_weekly_hours(id uuid pk default gen_random_uuid(), consultant_id uuid not null references profiles(id) on delete cascade, weekday smallint check 0..6, start_minute smallint, end_minute smallint, created_at)`, check `start_minute >= 0 and end_minute <= 1440 and end_minute - start_minute >= 30`; index on consultant_id. `consultant_time_off(consultant_id, off_date date, pk(consultant_id, off_date))`.
- [ ] Trigger `dc_weekly_hours_no_overlap` (before insert/update): raise `'This time overlaps another slot on the same day'` errcode 23P01 when another row (id <> new.id) for same consultant+weekday has `start < new.end and new.start < end`.
- [ ] RLS: select/insert/update/delete where `consultant_id = auth.uid()` and caller's profile role = 'consultant'. Grants select/insert/update/delete to authenticated.
- [ ] RPC `get_consultant_availability(p_consultant_id uuid) returns jsonb` security definer, stable: `{hours:[{weekday,start_minute,end_minute}], time_off:[date…≥ current_date]}` only when target profile is a verified consultant and `auth.uid()` not null; else `{hours:[],time_off:[]}`. Revoke from public/anon, grant execute to authenticated.
- [ ] Sanity-check SQL in PGlite if available; commit.

### Task 2: Shared data + helpers

**Files:** Create `packages/shared/src/data/availability.ts`, `packages/shared/src/data/__tests__/availability.test.ts`; modify `types/database.ts`, `index.ts`.

**Produces:**
- Types `WeeklyHoursRow {id; consultant_id; weekday; start_minute; end_minute; created_at}`, `TimeOffRow {consultant_id; off_date}`, `ConsultantAvailability {hours: Pick<WeeklyHoursRow,'weekday'|'start_minute'|'end_minute'>[]; time_off: string[]}`; tables + RPC registered in `Database`.
- `getMyAvailability(client): Promise<{hours: WeeklyHoursRow[]; timeOff: string[]}>` (time off ≥ today, sorted)
- `addWeeklyHours(client, weekdays: number[], start: number, end: number): Promise<void>` (one insert, many rows)
- `updateWeeklyHours(client, id, {weekday,start,end}): Promise<void>`; `deleteWeeklyHours(client, id)`
- `addTimeOff(client, date: string /*YYYY-MM-DD*/)` (23505 ignored); `removeTimeOff(client, date)`
- `getConsultantAvailability(client, consultantId): Promise<ConsultantAvailability>`
- Pure: `formatMinutes(m): string` ("5:00 PM", 0→"12:00 AM", 1440→"12:00 AM"); `formatRange(s,e)` ("5:00 PM – 8:00 PM"); `WEEKDAY_SHORT` (['Sun',…]); `sortHours(rows)`; `findOverlap(rows, {weekday,start,end}, ignoreId?)`; `groupHoursForDisplay(hours): {days: string; range: string}[]` (same range joined "Mon, Wed", ordered Mon→Sun); `toDateKey(d: Date): string` (local YYYY-MM-DD); `availabilityHint(av, at: Date): 'away' | 'outside' | null` (null when no hours AND no time off; 'away' if date in time_off; 'outside' if hours exist and none contains `at` with `start <= minute < end`).

- [ ] Tests: formatMinutes(0,720,1020,1050); groupHoursForDisplay merges Mon+Wed 17:00–20:00; findOverlap true for 18:00–21:00 vs 17:00–20:00, false when ignoreId matches, false for 20:00–21:00 (touching); availabilityHint null with empty av, 'away' on a time-off date, 'outside' at 20:00 for 17–20, null at 17:00; addTimeOff swallows 23505; addWeeklyHours inserts one row per weekday; getConsultantAvailability calls rpc with `p_consultant_id`.
- [ ] Implement; run `bunx turbo run test --filter=@dc/shared`; commit.

### Task 3: Specialist Availability tab

**Files:** Modify `apps/mobile/src/app/(consultant)/consultant-availability.tsx`; create `apps/mobile/src/components/availability/{index.ts,hours-sheet.tsx,day-off-sheet.tsx}`; test `apps/mobile/src/components/availability/__tests__/hours-sheet.test.tsx`.

- [ ] Screen (Stitch layout, ContextualHeader-less tab with AppHeader like other tabs): Consultation Modes card (two checkbox rows; toggle saves via `updateMyConsultantProfile({consultation_modes})`, blocked with toast "Keep at least one mode" if it would empty); Service Location chip `"<city> (Within N km)"` → `router.push('/consultant-profile/locations')`, refetch on focus; Weekly Hours cards (`WEEKDAY_SHORT · formatRange`, edit → HoursSheet prefilled, delete → ConfirmSheet tone danger); "Add Time Slot" Button; Time Off chips (`"Wed 24 Dec"`, × removes) + "Add day off".
- [ ] `HoursSheet({visible, initial?: {id, weekday, start, end}, existing: WeeklyHoursRow[], onClose, onSave(weekdays:number[], start, end): Promise<void>})`: day chips (multi on add, single on edit), start/end chip rows 6 AM–10 PM in 30-min steps; inline error "End must be after start" or overlap message (via `findOverlap`) before calling onSave.
- [ ] `DayOffSheet({visible, taken: string[], onClose, onPick(date: string)})`: next 60 days as chips, taken ones disabled.
- [ ] Test: HoursSheet shows "End must be after start" for 8 PM→5 PM and doesn't call onSave; shows overlap message for Mon 6–9 PM vs existing Mon 5–8 PM; calls onSave([1,3], 1020, 1200) for Mon+Wed 5–8 PM.
- [ ] Gate; commit.

### Task 4: Clinic side

**Files:** Modify `apps/mobile/src/app/(clinic)/clinic-search/[id].tsx`, `apps/mobile/src/app/(clinic)/clinic-requests/new.tsx`; create `apps/mobile/src/components/availability/availability-section.tsx`.

- [ ] Public profile: load `getConsultantAvailability`; render "Availability" card with `groupHoursForDisplay` rows and "Away: 24 Dec, 25 Dec" (max 5 dates); nothing when both empty.
- [ ] Request form (direct only): below DateTimeField, when `availabilityHint(av, preferredAt)` is 'outside' → warning text "Outside Dr X's usual hours — they may propose another time."; 'away' → "Dr X is away that day." Never blocks submit.
- [ ] Gate; commit; push.
