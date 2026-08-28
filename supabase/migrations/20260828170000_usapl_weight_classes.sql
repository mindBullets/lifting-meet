-- USAPL weight classes, in kilograms, read in pounds.
--
-- Origin weighs in pounds and calls classes by their pound names, and that does
-- not change. But the sanctioned boundary is metric, and a class edge is
-- exactly where rounding decides who competes against whom: 66.3 kg is inside
-- the 70 kg class and outside the 65, and no pound approximation of that is
-- reliable at the margin. So the ceiling is stored in kg, bodyweight stays in
-- pounds as it is measured, and the conversion happens once, here.
--
-- The pound name is derived by truncation, which is where the familiar numbers
-- come from: 56 kg is 123.5 lb and has always been called 123.
--
-- This reclassifies several of the seeded lifters, correctly. W148 is not a
-- USAPL women's class at all — the ladder runs 65 kg (143) then 70 kg (154) —
-- so lifters near 146 lb move to W154 rather than sitting in a class that does
-- not exist.

comment on column divisions.weight_class_max is
  'Class ceiling in KILOGRAMS (USAPL). Null means the unlimited class.';

/* ══ The ladders ═══════════════════════════════════════════════════════════ */

create or replace function weight_class_ceiling_kg(p_sex text, p_bodyweight_lb numeric)
returns numeric
language sql
immutable
as $$
  -- Lightest class the lifter makes. Null falls out when they are over the
  -- last bound, which is the unlimited class.
  select min(c)
  from unnest(
    case when p_sex = 'f'
      then array[44, 48, 52, 56, 60, 65, 70, 75, 82.5, 90, 100]::numeric[]
      else array[52, 56, 60, 67.5, 75, 82.5, 90, 100, 110, 125, 140]::numeric[]
    end
  ) as c
  where c >= p_bodyweight_lb / 2.2046226218;
$$;

/**
 * "W123" — the pound name for a kilogram class.
 *
 * Truncated, not rounded: 56 kg is 123.5 lb and the class has always been 123.
 */
create or replace function weight_class_code(p_sex text, p_ceiling_kg numeric)
returns text
language sql
immutable
as $$
  select case when p_sex = 'f' then 'W' else 'M' end
      || case
           when p_ceiling_kg is null then
             case when p_sex = 'f' then '220+' else '308+' end
           else floor(p_ceiling_kg * 2.2046226218)::int::text
         end;
$$;

/* ══ Assignment ════════════════════════════════════════════════════════════
   Divisions are created on demand rather than pre-seeded. Two sexes times a
   dozen classes times fifteen age bands is a few hundred rows, nearly all of
   them empty, and an awards list should hold the divisions that were actually
   contested. */

create or replace function ensure_division(
  p_meet_id      uuid,
  p_sex          text,
  p_ceiling_kg   numeric,
  p_age_category text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code  text;
  v_id    uuid;
  v_label text;
  v_order int;
begin
  v_code := weight_class_code(p_sex, p_ceiling_kg)
            || '-' || upper(p_age_category);

  select id into v_id from divisions
   where meet_id = p_meet_id and code = v_code;
  if v_id is not null then
    return v_id;
  end if;

  v_label :=
    case when p_sex = 'f' then 'Women' else 'Men' end
    || ' ' || initcap(replace(p_age_category, '_', ' '))
    || ' · ' || replace(weight_class_code(p_sex, p_ceiling_kg),
                        case when p_sex = 'f' then 'W' else 'M' end, '');

  -- Open first, then age bands; within that, lightest class first.
  v_order := (case when p_age_category = 'open' then 0 else 100 end)
             + coalesce(p_ceiling_kg, 999)::int;

  insert into divisions
    (meet_id, code, label, sex, weight_class_max, age_category, order_index)
  values
    (p_meet_id, v_code, v_label, p_sex, p_ceiling_kg, p_age_category, v_order)
  returning id into v_id;

  return v_id;
end;
$$;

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
  v_ceiling   numeric;
  v_open      uuid;
  v_age       uuid;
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

  if v_bw is null then
    delete from entry_divisions where entry_id = p_entry_id;
    return jsonb_build_object('status', 'awaiting_weigh_in');
  end if;

  v_sex := coalesce(v_sex, 'm');
  v_ceiling := weight_class_ceiling_kg(v_sex, v_bw);
  v_open := ensure_division(v_meet, v_sex, v_ceiling, 'open');

  v_as_of := case when v_basis = 'jan_1'
                  then make_date(extract(year from v_meet_date)::int, 1, 1)
                  else v_meet_date end;
  v_band := age_band(v_dob, v_as_of);
  if v_band is not null then
    v_age := ensure_division(v_meet, v_sex, v_ceiling, v_band);
  end if;

  -- Rewrite rather than merge: a corrected bodyweight can move someone between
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
    'class_kg', v_ceiling,
    'age_band', v_band
  );
end;
$$;

revoke all on function assign_divisions(uuid) from public, anon;
grant execute on function assign_divisions(uuid) to authenticated;
revoke all on function ensure_division(uuid, text, numeric, text) from public, anon;

/* ══ Reclassify everyone against the metric ladder ═════════════════════════ */

do $$
declare
  e record;
  v_sex text; v_ceiling numeric; v_band text; v_open uuid; v_age uuid;
  v_meet_date date; v_basis text;
begin
  for e in
    select en.id, en.meet_id, en.bodyweight, a.sex, a.birth_date,
           m.meet_date, m.age_basis
    from entries en
    join meets m on m.id = en.meet_id
    left join athletes a on a.id = en.athlete_id
    where en.bodyweight is not null
  loop
    v_sex := coalesce(e.sex, 'm');
    v_ceiling := weight_class_ceiling_kg(v_sex, e.bodyweight);
    v_open := ensure_division(e.meet_id, v_sex, v_ceiling, 'open');

    v_basis := e.age_basis; v_meet_date := e.meet_date;
    v_band := age_band(
      e.birth_date,
      case when v_basis = 'jan_1'
           then make_date(extract(year from v_meet_date)::int, 1, 1)
           else v_meet_date end);

    v_age := null;
    if v_band is not null then
      v_age := ensure_division(e.meet_id, v_sex, v_ceiling, v_band);
    end if;

    delete from entry_divisions where entry_id = e.id;
    insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
    values (e.id, v_open, e.meet_id, true);
    if v_age is not null then
      insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
      values (e.id, v_age, e.meet_id, false);
    end if;
  end loop;

  -- Classes nobody made are not divisions of this meet.
  delete from divisions d
   where not exists (
     select 1 from entry_divisions ed where ed.division_id = d.id
   );
end;
$$;
