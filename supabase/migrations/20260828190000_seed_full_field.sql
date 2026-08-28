-- Enough lifters that every division has a field worth ranking.
--
-- Several boards held one name, which tells you nothing about whether the
-- standings card works. Seventeen more across two flights puts every division
-- at three deep or better, including the age bands, which were the thin ones:
-- Open fills up on its own because everyone is in it, while Teen 3 and Masters
-- 3 only grow when you seed someone of that age in that class.
--
-- Bodyweights are chosen to sit just under a class ceiling and birth dates just
-- inside an age band, so the assignment rules are exercised at their edges
-- rather than in the comfortable middle.

do $$
declare
  v_meet     uuid;
  v_platform uuid;
  v_flight_b uuid;
  v_flight_c uuid;
  v_flight   uuid;
  v_ath      uuid;
  v_entry    uuid;
  v_ceiling  numeric;
  v_band     text;
  v_open     uuid;
  v_age      uuid;
  v_meet_date date;
  v_basis    text;
  r          record;
begin
  select id, meet_date, age_basis into v_meet, v_meet_date, v_basis
    from meets order by meet_date desc limit 1;
  select id into v_platform from platforms where meet_id = v_meet order by number limit 1;
  select id into v_flight_b from flights where meet_id = v_meet and name = 'Flight B';

  if exists (select 1 from entries where meet_id = v_meet and display_name = 'Zoe Park') then
    raise notice 'already seeded, skipping';
    return;
  end if;

  select id into v_flight_c from flights where meet_id = v_meet and name = 'Flight C';
  if v_flight_c is null then
    insert into flights (meet_id, platform_id, name, order_index)
    values (v_meet, v_platform, 'Flight C', 3)
    returning id into v_flight_c;
  end if;

  for r in
    select * from (values
      -- flight, name,            sex, born,               bw,    squat opener
      ('B', 'Zoe Park',       'f', date '2008-02-14', 119.5::numeric, 130::numeric),
      ('B', 'Mia Okafor',     'f', date '2007-05-30', 121.0,          140),
      ('B', 'Tara Vogel',     'f', date '2005-01-19', 122.0,          155),
      ('B', 'Hana Sato',      'f', date '2004-10-05', 120.4,          150),
      ('B', 'Elena Vasquez',  'f', date '1982-07-11', 128.6,          165),
      ('B', 'Greta Lund',     'f', date '1979-03-22', 130.9,          160),
      ('B', 'Nina Alvi',      'f', date '1984-09-08', 150.2,          200),
      ('B', 'Yuki Mori',      'f', date '2003-12-01', 160.1,          225),
      ('C', 'Sofia Ruiz',     'f', date '2006-04-17', 163.5,          240),
      ('C', 'Devon Blake',    'm', date '1994-08-23', 177.8,          285),
      ('C', 'Marcus Hale',    'm', date '1990-11-30', 180.2,          295),
      ('C', 'Ivan Petrov',    'm', date '1972-06-04', 193.7,          305),
      ('C', 'Rui Costa',      'm', date '1969-02-28', 196.9,          290),
      ('C', 'Bo Jensen',      'm', date '1962-05-15', 214.0,          330),
      ('C', 'Hank Weiss',     'm', date '1959-10-09', 218.2,          320),
      ('C', 'Sal Romano',     'm', date '1974-01-25', 236.4,          390),
      ('C', 'Dmitri Volkov',  'm', date '1970-07-19', 239.8,          375)
    ) as t (flight, name, sex, dob, bw, squat_open)
  loop
    v_flight := case when r.flight = 'B' then v_flight_b else v_flight_c end;

    insert into athletes (full_name, sex, birth_date)
    values (r.name, r.sex, r.dob)
    returning id into v_ath;

    insert into entries
      (meet_id, athlete_id, flight_id, display_name, bodyweight, status)
    values (v_meet, v_ath, v_flight, r.name, r.bw, 'weighed_in')
    returning id into v_entry;

    -- Placement, applied directly: assign_divisions is security definer and
    -- checks staff membership, so it cannot be called from a migration.
    v_ceiling := weight_class_ceiling_kg(r.sex, r.bw);
    v_open := ensure_division(v_meet, r.sex, v_ceiling, 'open');
    insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
    values (v_entry, v_open, v_meet, true);

    v_band := age_band(
      r.dob,
      case when v_basis = 'jan_1'
           then make_date(extract(year from v_meet_date)::int, 1, 1)
           else v_meet_date end);
    if v_band is not null then
      v_age := ensure_division(v_meet, r.sex, v_ceiling, v_band);
      insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
      values (v_entry, v_age, v_meet, false);
    end if;

    -- Openers only, nothing judged: these flights have not lifted.
    update attempts set weight = r.squat_open
     where entry_id = v_entry and lift = 'squat' and attempt_number = 1;
    update attempts
       set weight = round((r.squat_open
             * case when r.sex = 'f' then 0.55 else 0.65 end) / 5) * 5
     where entry_id = v_entry and lift = 'bench' and attempt_number = 1;
    update attempts set weight = round((r.squat_open * 1.20) / 5) * 5
     where entry_id = v_entry and lift = 'deadlift' and attempt_number = 1;
  end loop;

  -- Lot numbers across the whole meet, so the round tiebreak has something to
  -- work with for everyone rather than only the original field.
  with ordered as (
    select id, row_number() over (order by created_at, display_name) as n
    from entries where meet_id = v_meet
  )
  update entries e set lot_number = o.n from ordered o where o.id = e.id;
end;
$$;
