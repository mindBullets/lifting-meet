-- Platforms, and flights that belong to one.
--
-- Origin runs a single platform, but a meet with two runs them independently:
-- platform 1 can be on its third squat flight while platform 2 has moved to
-- bench. So the pointer to "what is happening now" belongs to the platform, not
-- the meet. Moving it is cheap today and impossible to retrofit mid-event.

create table platforms (
  id                uuid primary key default gen_random_uuid(),
  meet_id           uuid not null references meets (id) on delete cascade,
  name              text not null,
  number            int not null,
  current_flight_id uuid,
  current_lift      lift_kind not null default 'squat',
  created_at        timestamptz not null default now(),
  unique (meet_id, number),
  constraint platforms_id_meet_uk unique (id, meet_id)
);

create index platforms_meet_idx on platforms (meet_id);

alter table flights
  add column platform_id uuid,
  add constraint flights_id_meet_uk unique (id, meet_id);

/* ── Backfill: one platform per existing meet, owning every flight ────────── */

do $$
declare
  m record;
  v_platform uuid;
begin
  for m in select id, current_flight_id, current_lift from meets loop
    insert into platforms (meet_id, name, number, current_flight_id, current_lift)
    values (m.id, 'Platform 1', 1, m.current_flight_id, m.current_lift)
    returning id into v_platform;

    update flights set platform_id = v_platform where meet_id = m.id;
  end loop;
end;
$$;

alter table flights
  alter column platform_id set not null,
  add constraint flights_platform_fk
    foreign key (platform_id, meet_id) references platforms (id, meet_id)
    on delete cascade;

alter table platforms
  add constraint platforms_current_flight_fk
    foreign key (current_flight_id, meet_id) references flights (id, meet_id)
    on delete set null;

/* ── The meet no longer decides what is on a platform ─────────────────────── */

alter table meets
  drop constraint if exists meets_current_flight_fk;
alter table meets
  drop column if exists current_flight_id,
  drop column if exists current_lift;

/* ── Access: same rules as everything else scoped to a meet ───────────────── */

alter table platforms enable row level security;

create policy platforms_read on platforms for select
  using (is_meet_public(meet_id) or is_meet_staff(meet_id));
create policy platforms_write on platforms for all
  using (is_meet_staff(meet_id)) with check (is_meet_staff(meet_id));

alter table platforms replica identity full;
alter publication supabase_realtime add table platforms;

/* ── Moving a platform to another flight, or another lift ─────────────────── */

create or replace function set_platform_focus(
  p_platform_id uuid,
  p_flight_id   uuid default null,
  p_lift        text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meet uuid;
begin
  select meet_id into v_meet from platforms where id = p_platform_id;
  if v_meet is null then
    raise exception 'platform % does not exist', p_platform_id
      using errcode = 'no_data_found';
  end if;
  if not is_meet_staff(v_meet) then
    raise exception 'not authorised to run this meet'
      using errcode = 'insufficient_privilege';
  end if;

  -- A platform can only show a flight that runs on it.
  if p_flight_id is not null
     and not exists (
       select 1 from flights
       where id = p_flight_id and platform_id = p_platform_id
     ) then
    raise exception 'flight % does not run on this platform', p_flight_id
      using errcode = 'invalid_parameter_value';
  end if;

  update platforms
     set current_flight_id = coalesce(p_flight_id, current_flight_id),
         current_lift      = coalesce(p_lift::lift_kind, current_lift)
   where id = p_platform_id;

  insert into meet_events (meet_id, kind, after, actor_id)
  values (v_meet, 'platform_focus_set',
          jsonb_build_object('platform_id', p_platform_id,
                             'flight_id', p_flight_id,
                             'lift', p_lift),
          auth.uid());

  return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function set_platform_focus(uuid, uuid, text) from public, anon;
grant execute on function set_platform_focus(uuid, uuid, text) to authenticated;
