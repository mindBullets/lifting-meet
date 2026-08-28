-- A fourth lifter in W123, so the "outside the top three" row has data.
--
-- Deliberately the weakest of the four: she sits fourth on every board, which
-- is the case the card exists for. Seeded across all three lifts, and with a
-- squat already scored, so the row appears whichever lift is on the platform
-- rather than only on the one that happens to be live.

do $$
declare
  v_meet   uuid;
  v_flight uuid;
  v_ath    uuid;
  v_entry  uuid;
begin
  select id into v_meet from meets order by meet_date desc limit 1;
  select id into v_flight from flights where meet_id = v_meet and name = 'Flight A';
  if v_flight is null then
    raise notice 'no Flight A, skipping';
    return;
  end if;
  if exists (select 1 from entries where meet_id = v_meet and display_name = 'Bea Nakamura') then
    raise notice 'already seeded, skipping';
    return;
  end if;

  insert into athletes (full_name, sex, birth_date)
  values ('Bea Nakamura', 'f', date '1993-06-11')
  returning id into v_ath;

  insert into entries
    (meet_id, athlete_id, flight_id, display_name, bodyweight, lot_number, status)
  values (v_meet, v_ath, v_flight, 'Bea Nakamura', 118.3, 17, 'lifting')
  returning id into v_entry;

  -- Squat: round 1 taken, round 2 declared. Matches the rest of Flight A.
  update attempts set weight = 115, result = 'good', logged_at = now()
   where entry_id = v_entry and lift = 'squat' and attempt_number = 1;
  update attempts set weight = 130
   where entry_id = v_entry and lift = 'squat' and attempt_number = 2;

  -- Openers for the lifts not yet running, on the same ratios as the rest.
  update attempts set weight = 65
   where entry_id = v_entry and lift = 'bench' and attempt_number = 1;
  update attempts set weight = 140
   where entry_id = v_entry and lift = 'deadlift' and attempt_number = 1;
end;
$$;

-- Place her. assign_divisions is security definer and checks staff membership,
-- so it cannot be called from a migration; the same rules are applied directly.
do $$
declare
  e record;
  v_ceiling numeric;
  v_band    text;
  v_open    uuid;
  v_age     uuid;
begin
  for e in
    select en.id, en.meet_id, en.bodyweight, a.sex, a.birth_date,
           m.meet_date, m.age_basis
    from entries en
    join meets m on m.id = en.meet_id
    left join athletes a on a.id = en.athlete_id
    where en.display_name = 'Bea Nakamura'
  loop
    v_ceiling := weight_class_ceiling_kg(coalesce(e.sex, 'm'), e.bodyweight);
    v_open := ensure_division(e.meet_id, coalesce(e.sex, 'm'), v_ceiling, 'open');

    v_band := age_band(
      e.birth_date,
      case when e.age_basis = 'jan_1'
           then make_date(extract(year from e.meet_date)::int, 1, 1)
           else e.meet_date end);

    delete from entry_divisions where entry_id = e.id;
    insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
    values (e.id, v_open, e.meet_id, true);

    if v_band is not null then
      v_age := ensure_division(e.meet_id, coalesce(e.sex, 'm'), v_ceiling, v_band);
      insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
      values (e.id, v_age, e.meet_id, false);
    end if;
  end loop;
end;
$$;
