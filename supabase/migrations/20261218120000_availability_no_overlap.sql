-- ============================================================================
-- Weekly hours: enforce "no overlap" with an exclusion constraint.
--
-- The trigger from 20261217120000 only sees committed rows, so two simultaneous
-- saves (e.g. two devices) could both pass its check. The constraint is enforced
-- atomically by Postgres. Ranges are half-open, so slots may still touch.
--
-- If this fails with "could not create exclusion constraint", overlapping slots
-- already exist: remove them, then run it again. Nothing is deleted here.
-- ============================================================================

-- Lets the GiST index compare consultant_id and weekday with "=".
create extension if not exists btree_gist with schema extensions;

begin;

alter table public.consultant_weekly_hours
  drop constraint if exists consultant_weekly_hours_no_overlap;
alter table public.consultant_weekly_hours
  add constraint consultant_weekly_hours_no_overlap
  exclude using gist (
    consultant_id with =,
    weekday with =,
    int4range(start_minute, end_minute) with &&
  );

drop trigger if exists dc_weekly_hours_no_overlap on public.consultant_weekly_hours;
drop function if exists public.dc_weekly_hours_no_overlap();

commit;
