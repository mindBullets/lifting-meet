-- Getting lifters into the meet, and assigning what they compete in.
--
-- Division assignment lives here rather than in TypeScript because it is a rule
-- about the data, and because weigh-in is not the only thing that will ever
-- need it: a corrected bodyweight has to reassign too.

/* ══ Which divisions does this entry belong in ═════════════════════════════
   Every lifter is in Open for their weight class, plus whatever age band they
   fall into on the day. Nobody opts out, so this is a derivation and not a
   choice -- but the result is stored, not recomputed on read. A mistyped scale
   reading gets corrected, and that has to be a deliberate, visible change to
   someone's placings rather than a silent reshuffle of the board mid-meet. */

create or replace function assign_divisions(p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meet      uuid;
  v_bw        numeric;
  v_sex       text;
  v_dob       date;
  v_meet_date date;
  v_basis     text;
  v_as_of     date;
  v_band      text;
  v_open      uuid;
  v_age       uuid;
  v_class     numeric;
begin
  select e.meet_id, e.bodyweight, a.sex, a.birth_date, m.meet_date, m.age_basis
    into v_meet, v_bw, v_sex, v_dob, v_meet_date, v_basis
  from entries e
  join meets m on m.id = e.meet_id
  left join athletes a on a.id = e.athlete_id
  where e.id = p_entry_id;

  if v_meet is null then
    raise exception 'entry % does not exist', p_entry_id
      using errcode = 'no_data_found';
  end if;

  if not is_meet_staff(v_meet) then
    raise exception 'not authorised to run this meet'
      using errcode = 'insufficient_privilege';
  end if;

  -- No scale reading yet means no weight class, so nothing to place them in.
  if v_bw is null then
    delete from entry_divisions where entry_id = p_entry_id;
    return jsonb_build_object('status', 'awaiting_weigh_in');
  end if;

  -- Lightest class the lifter makes. A null ceiling is superheavyweight and
  -- sorts last, so it is only chosen when nothing else fits.
  select d.id, d.weight_class_max
    into v_open, v_class
  from divisions d
  where d.meet_id = v_meet
    and d.sex = v_sex
    and d.age_category = 'open'
    and (d.weight_class_max is null or d.weight_class_max >= v_bw)
  order by d.weight_class_max asc nulls last
  limit 1;

  if v_open is null then
    raise exception 'no open division for % at % lb', v_sex, v_bw
      using errcode = 'no_data_found';
  end if;

  v_as_of := case when v_basis = 'jan_1'
                  then make_date(extract(year from v_meet_date)::int, 1, 1)
                  else v_meet_date end;
  v_band := age_band(v_dob, v_as_of);

  if v_band is not null then
    select d.id into v_age
    from divisions d
    where d.meet_id = v_meet
      and d.sex = v_sex
      and d.age_category = v_band
      and d.weight_class_max is not distinct from v_class
    limit 1;
  end if;

  -- Rewrite rather than merge: a bodyweight change can move someone between
  -- classes, and a stale link would leave them on two boards at once.
  delete from entry_divisions where entry_id = p_entry_id;

  insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
  values (p_entry_id, v_open, v_meet, true);

  if v_age is not null then
    insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
    values (p_entry_id, v_age, v_meet, false);
  end if;

  update entries
     set status = case when status = 'registered' then 'weighed_in' else status end
   where id = p_entry_id;

  return jsonb_build_object(
    'status', 'assigned',
    'age_band', v_band,
    'divisions', (
      select coalesce(jsonb_agg(d.label order by d.order_index), '[]'::jsonb)
      from entry_divisions ed
      join divisions d on d.id = ed.division_id
      where ed.entry_id = p_entry_id
    )
  );
end;
$$;

revoke all on function assign_divisions(uuid) from public, anon;
grant execute on function assign_divisions(uuid) to authenticated;

/* ══ Set a bodyweight and place the lifter in one step ══════════════════════
   Two writes that must not come apart: an entry with a weight but no divisions
   would sit in the meet placing in nothing at all. */

create or replace function set_bodyweight(p_entry_id uuid, p_bodyweight numeric)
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
  if p_bodyweight is not null and p_bodyweight <= 0 then
    raise exception 'bodyweight must be above zero'
      using errcode = 'invalid_parameter_value';
  end if;

  update entries set bodyweight = p_bodyweight where id = p_entry_id;

  insert into meet_events (meet_id, entry_id, kind, after, actor_id)
  values (v_meet, p_entry_id, 'bodyweight_set',
          jsonb_build_object('bodyweight', p_bodyweight), auth.uid());

  return assign_divisions(p_entry_id);
end;
$$;

revoke all on function set_bodyweight(uuid, numeric) from public, anon;
grant execute on function set_bodyweight(uuid, numeric) to authenticated;

/* ══ Import one row of the sign-up sheet ═══════════════════════════════════
   Matching on name is crude, but it is what a gym sign-up sheet gives you.
   Re-importing the same sheet updates the athlete rather than creating a
   second one, so a repeated upload is not eight duplicate lifters. */

create or replace function import_entry(
  p_meet_id    uuid,
  p_flight_id  uuid,
  p_name       text,
  p_sex        text,
  p_birth_date date default null,
  p_lot        int  default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_athlete uuid;
  v_entry   uuid;
  v_created boolean := false;
begin
  if not is_meet_staff(p_meet_id) then
    raise exception 'not authorised to run this meet'
      using errcode = 'insufficient_privilege';
  end if;
  if p_sex not in ('f', 'm') then
    raise exception 'sex must be f or m, got %', p_sex
      using errcode = 'invalid_parameter_value';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'a name is required'
      using errcode = 'invalid_parameter_value';
  end if;

  select id into v_athlete
  from athletes
  where lower(full_name) = lower(trim(p_name))
  limit 1;

  if v_athlete is null then
    insert into athletes (full_name, sex, birth_date)
    values (trim(p_name), p_sex, p_birth_date)
    returning id into v_athlete;
  else
    -- Keep what the sheet knows, without erasing what we already had.
    update athletes
       set birth_date = coalesce(p_birth_date, birth_date),
           sex        = p_sex
     where id = v_athlete;
  end if;

  select id into v_entry
  from entries
  where meet_id = p_meet_id and athlete_id = v_athlete;

  if v_entry is null then
    insert into entries
      (meet_id, athlete_id, flight_id, display_name, lot_number, status)
    values
      (p_meet_id, v_athlete, p_flight_id, trim(p_name), p_lot, 'registered')
    returning id into v_entry;
    v_created := true;
  else
    update entries
       set flight_id  = p_flight_id,
           lot_number = coalesce(p_lot, lot_number)
     where id = v_entry;
  end if;

  return jsonb_build_object(
    'entry_id', v_entry,
    'athlete_id', v_athlete,
    'created', v_created
  );
end;
$$;

revoke all on function import_entry(uuid, uuid, text, text, date, int) from public, anon;
grant execute on function import_entry(uuid, uuid, text, text, date, int) to authenticated;
