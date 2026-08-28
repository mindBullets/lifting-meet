-- Rack height, recorded at weigh-in and read out on the platform.
--
-- Two columns rather than one, because they are two different numbers: the
-- squat rack pin and the bench rack pin. Deadlift has no rack, so it has no
-- column — a nullable third would only invite someone to fill it in.
--
-- Constrained to two digits because that is what the pins go up to, and a
-- three-digit rack height is a typo rather than a setting.

alter table entries
  add column rack_height_squat smallint
    check (rack_height_squat is null or rack_height_squat between 1 and 99),
  add column rack_height_bench smallint
    check (rack_height_bench is null or rack_height_bench between 1 and 99);

comment on column entries.rack_height_squat is 'Squat rack pin, 1-99. Null until set.';
comment on column entries.rack_height_bench is 'Bench rack pin, 1-99. Null until set.';

/* ══ Setting one ═══════════════════════════════════════════════════════════
   Through an RPC like every other write, so it lands in the trail and answers
   to the same staff check rather than relying on a table policy alone. */

create or replace function set_rack_height(
  p_entry_id uuid,
  p_lift     text,
  p_height   smallint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meet uuid;
begin
  select meet_id into v_meet from entries where id = p_entry_id;
  if v_meet is null then
    raise exception 'entry % does not exist', p_entry_id
      using errcode = 'no_data_found';
  end if;
  if not is_meet_staff(v_meet) then
    raise exception 'not authorised to run this meet'
      using errcode = 'insufficient_privilege';
  end if;
  if p_lift not in ('squat', 'bench') then
    raise exception 'only squat and bench have a rack height, got %', p_lift
      using errcode = 'invalid_parameter_value';
  end if;
  if p_height is not null and (p_height < 1 or p_height > 99) then
    raise exception 'rack height must be between 1 and 99'
      using errcode = 'invalid_parameter_value';
  end if;

  if p_lift = 'squat' then
    update entries set rack_height_squat = p_height where id = p_entry_id;
  else
    update entries set rack_height_bench = p_height where id = p_entry_id;
  end if;

  insert into meet_events (meet_id, entry_id, kind, after, actor_id)
  values (v_meet, p_entry_id, 'rack_height_set',
          jsonb_build_object('lift', p_lift, 'height', p_height), auth.uid());

  return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function set_rack_height(uuid, text, smallint) from public, anon;
grant execute on function set_rack_height(uuid, text, smallint) to authenticated;

/* ══ Plausible heights for the seeded field ════════════════════════════════
   Taller lifters rack higher. Derived from bodyweight only because the fixture
   has no height on it; it is seed data, not a rule. */

update entries
   set rack_height_squat = greatest(6, least(18, round(bodyweight / 14)::int)),
       rack_height_bench = greatest(4, least(14, round(bodyweight / 20)::int))
 where bodyweight is not null;
