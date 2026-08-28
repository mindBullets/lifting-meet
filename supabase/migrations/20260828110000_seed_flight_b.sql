-- A second flight on Platform 1, so switching has somewhere to switch to.
-- Development seed: guarded, and it does nothing once Flight B exists.

do $$
declare
  v_meet     uuid;
  v_platform uuid;
  v_flight   uuid;
  v_ath      uuid;
  v_entry    uuid;
  v_band     text;
  r          record;
begin
  select id into v_meet from meets order by meet_date desc limit 1;
  if v_meet is null then
    raise notice 'no meet, skipping';
    return;
  end if;

  select id into v_platform from platforms where meet_id = v_meet order by number limit 1;

  if exists (select 1 from flights where meet_id = v_meet and name = 'Flight B') then
    raise notice 'Flight B already exists, skipping';
    return;
  end if;

  insert into flights (meet_id, platform_id, name, order_index)
  values (v_meet, v_platform, 'Flight B', 2)
  returning id into v_flight;

  -- Classes this field needs that the first flight did not.
  insert into divisions
    (meet_id, code, label, sex, weight_class_max, age_category, age_min, age_max, order_index)
  values
    (v_meet, 'W132-OPEN', 'Women Open · 132', 'f', 132, 'open', null, null, 15),
    (v_meet, 'M181-OPEN', 'Men Open · 181',   'm', 181, 'open', null, null, 35),
    (v_meet, 'W132-MASTERS_1', 'Women Masters 1 · 132', 'f', 132, 'masters_1', 40, 49, 125),
    (v_meet, 'M242-MASTERS_2', 'Men Masters 2 · 242',   'm', 242, 'masters_2', 50, 59, 145)
  on conflict (meet_id, code) do nothing;

  for r in
    select * from (values
      ('Rosa Lim',   'f', date '1979-02-25', 131.4::numeric, 'W132',  9, 165::numeric),
      ('Tom Reyes',  'm', date '1988-05-14', 179.2,          'M181', 10, 275),
      ('Kai Osei',   'm', date '2001-11-08', 196.5,          'M198', 11, 315),
      ('Nate Cole',  'm', date '1969-08-30', 240.1,          'M242', 12, 385)
    ) as t (name, sex, dob, bw, wclass, lot, opener)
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

    -- Openers only, all pending, so the flight arrives with a full queue.
    update attempts a
       set weight = r.opener
     where a.entry_id = v_entry and a.lift = 'squat' and a.attempt_number = 1;
  end loop;

  raise notice 'Flight B: % entries', (select count(*) from entries where flight_id = v_flight);
end;
$$;
