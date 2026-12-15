-- ============================================================================
-- Specialist availability: weekly recurring hours + dated time off.
--
-- Times are wall-clock local time (minutes from midnight, weekday Sun=0); all
-- users are in India, so no time-zone conversion. Specialists edit their own
-- rows directly (RLS); clinics read through get_consultant_availability().
-- ============================================================================

create table if not exists public.consultant_weekly_hours (
  id            uuid primary key default gen_random_uuid(),
  consultant_id uuid not null references public.profiles (id) on delete cascade,
  weekday       smallint not null check (weekday between 0 and 6),
  start_minute  smallint not null,
  end_minute    smallint not null,
  created_at    timestamptz not null default now(),
  constraint consultant_weekly_hours_range_check
    check (start_minute >= 0 and end_minute <= 1440 and end_minute - start_minute >= 30)
);

create index if not exists consultant_weekly_hours_consultant_idx
  on public.consultant_weekly_hours (consultant_id, weekday);

create table if not exists public.consultant_time_off (
  consultant_id uuid not null references public.profiles (id) on delete cascade,
  off_date      date not null,
  primary key (consultant_id, off_date)
);

-- Ranges on the same weekday may touch but not overlap.
create or replace function public.dc_weekly_hours_no_overlap()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from public.consultant_weekly_hours h
    where h.consultant_id = new.consultant_id
      and h.weekday = new.weekday
      and h.id <> new.id
      and h.start_minute < new.end_minute
      and new.start_minute < h.end_minute
  ) then
    raise exception 'This time overlaps another slot on the same day' using errcode = '23P01';
  end if;
  return new;
end;
$$;

drop trigger if exists dc_weekly_hours_no_overlap on public.consultant_weekly_hours;
create trigger dc_weekly_hours_no_overlap
  before insert or update on public.consultant_weekly_hours
  for each row execute function public.dc_weekly_hours_no_overlap();

-- RLS: a specialist manages only their own rows.
alter table public.consultant_weekly_hours enable row level security;
alter table public.consultant_time_off enable row level security;

drop policy if exists consultant_weekly_hours_own on public.consultant_weekly_hours;
create policy consultant_weekly_hours_own on public.consultant_weekly_hours
  for all to authenticated
  using (consultant_id = auth.uid())
  with check (
    consultant_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'consultant')
  );

drop policy if exists consultant_time_off_own on public.consultant_time_off;
create policy consultant_time_off_own on public.consultant_time_off
  for all to authenticated
  using (consultant_id = auth.uid())
  with check (
    consultant_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'consultant')
  );

grant select, insert, update, delete on table public.consultant_weekly_hours to authenticated;
grant select, insert, delete on table public.consultant_time_off to authenticated;

-- Clinic-facing read: verified clinics (or the specialist themself) see a
-- verified specialist's hours and upcoming days off. "Today" is India time.
create or replace function public.get_consultant_availability(p_consultant_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null
      or not exists (
        select 1 from public.profiles p
        where p.id = p_consultant_id and p.role = 'consultant' and p.status = 'verified'
      )
      or (
        auth.uid() <> p_consultant_id
        and not exists (
          select 1 from public.profiles me
          where me.id = auth.uid() and me.role = 'clinic' and me.status = 'verified'
        )
      )
    then jsonb_build_object('hours', '[]'::jsonb, 'time_off', '[]'::jsonb)
    else jsonb_build_object(
      'hours', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'weekday', h.weekday, 'start_minute', h.start_minute, 'end_minute', h.end_minute)
               order by h.weekday, h.start_minute)
        from public.consultant_weekly_hours h
        where h.consultant_id = p_consultant_id), '[]'::jsonb),
      'time_off', coalesce((
        select jsonb_agg(t.off_date order by t.off_date)
        from public.consultant_time_off t
        where t.consultant_id = p_consultant_id and t.off_date >= (now() at time zone 'Asia/Kolkata')::date), '[]'::jsonb)
    )
  end;
$$;

revoke all on function public.get_consultant_availability(uuid) from public, anon;
grant execute on function public.get_consultant_availability(uuid) to authenticated;

notify pgrst, 'reload schema';
