-- More lifters in Flight A, so divisions have a field worth ranking.
--
-- The standings card is built to show a top three and was showing one name,
-- because the biggest class in the seed held two people. That is a fixture
-- problem, not a display one: a meet with one lifter per weight class has no
-- standings to speak of.
--
-- Everyone added here follows the same rule as the rest of Flight A — round 1
-- resolved, round 2 declared and unresolved — so the flight stays in a state a
-- meet could actually be in.

do $$
declare
  v_meet   uuid;
  v_flight uuid;
  v_ath    uuid;
  v_entry  uuid;
  v_band   text;
  r        record;
begin
  select id into v_meet from meets order by meet_date desc limit 1;
  select id into v_flight from flights where meet_id = v_meet and name = 'Flight A';
  if v_flight is null then
    raise notice 'no Flight A, skipping';
    return;
  end if;

  if exists (select 1 from entries where meet_id = v_meet and display_name = 'Iris Chen') then
    raise notice 'already seeded, skipping';
    return;
  end if;

  insert into divisions
    (meet_id, code, label, sex, weight_class_max, age_category, age_min, age_max, order_index)
  values
    (v_meet, 'W123-JUNIOR', 'Women Junior · 123', 'f', 123, 'junior', 20, 23, 115)
  on conflict (meet_id, code) do nothing;

  for r in
    select * from (values
      -- name,       sex, born,               bw,   class, lot, SQ1,  SQ1 result, SQ2
      ('Iris Chen',   'f', date '1996-05-20', 119.8::numeric, 'W123', 13, 125::numeric, 'good', 140::numeric),
      ('Nadia Petrov','f', date '2005-09-14', 122.5,          'W123', 14, 145,          'good', 160),
      ('Ruth Salas',  'f', date '1985-11-02', 147.1,          'W148', 15, 195,          'good', 210),
      ('Caleb Frost', 'm', date '1999-03-18', 195.2,          'M198', 16, 300,          'good', 330)
    ) as t (name, sex, dob, bw, wclass, lot, w1, r1, w2)
  loop
    insert into athletes (full_name, sex, birth_date)
    values (r.name, r.sex, r.dob)
    returning id into v_ath;

    insert into entries
      (meet_id, athlete_id, flight_id, display_name, bodyweight, lot_number, status)
    values (v_meet, v_ath, v_flight, r.name, r.bw, r.lot, 'lifting')
    returning id into v_entry;

    insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
    select v_entry, d.id, v_meet, true
    from divisions d where d.meet_id = v_meet and d.code = r.wclass || '-OPEN';

    v_band := age_band(r.dob, date '2026-12-05');
    if v_band is not null then
      insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
      select v_entry, d.id, v_meet, false
      from divisions d
      where d.meet_id = v_meet and d.code = r.wclass || '-' || upper(v_band);
    end if;

    update attempts a
       set weight = r.w1, result = r.r1::attempt_result, logged_at = now()
     where a.entry_id = v_entry and a.lift = 'squat' and a.attempt_number = 1;

    update attempts a
       set weight = r.w2, result = null, logged_at = null
     where a.entry_id = v_entry and a.lift = 'squat' and a.attempt_number = 2;
  end loop;

  raise notice 'Flight A now has % lifters',
    (select count(*) from entries where flight_id = v_flight);
end;
$$;
