-- Seed: Origin Winter Open, mid-squat, matching the fixture the prototypes ran
-- on. Reproduces seedState() from src/lib/meet.ts, plus the birth dates and age
-- bands the localStorage model had no way to express.
--
-- Guarded so it is a no-op once any meet exists. That makes `db push` safe to
-- re-run, but it is a development convenience — a real production project
-- should not carry seed data in a migration at all.

do $$
declare
  v_meet   uuid;
  v_flight uuid;
  v_ath    uuid;
  v_entry  uuid;
  v_band   text;
  r        record;
begin
  if exists (select 1 from meets) then
    raise notice 'seed skipped: a meet already exists';
    return;
  end if;

  insert into meets (name, meet_date, venue, status, current_lift, units, age_basis)
  values ('Origin Winter Open', date '2026-12-05',
          'Origin Strength & Conditioning, Belmont CA',
          'live', 'squat', 'lb', 'meet_date')
  returning id into v_meet;

  insert into flights (meet_id, name, order_index)
  values (v_meet, 'Flight A', 1)
  returning id into v_flight;

  update meets set current_flight_id = v_flight where id = v_meet;

  /* ── Divisions ───────────────────────────────────────────────────────────
     Every weight class gets its Open row, since every lifter is in Open no
     matter their age. The age-band rows below exist only for the bands this
     particular field actually lands in. */

  insert into divisions
    (meet_id, code, label, sex, weight_class_max, age_category, age_min, age_max, order_index)
  values
    (v_meet, 'W123-OPEN', 'Women Open · 123', 'f', 123, 'open', null, null, 10),
    (v_meet, 'W148-OPEN', 'Women Open · 148', 'f', 148, 'open', null, null, 20),
    (v_meet, 'W165-OPEN', 'Women Open · 165', 'f', 165, 'open', null, null, 30),
    (v_meet, 'M198-OPEN', 'Men Open · 198',   'm', 198, 'open', null, null, 40),
    (v_meet, 'M220-OPEN', 'Men Open · 220',   'm', 220, 'open', null, null, 50),
    (v_meet, 'M242-OPEN', 'Men Open · 242',   'm', 242, 'open', null, null, 60),

    (v_meet, 'W123-TEEN_3',    'Women Teen 3 · 123',    'f', 123, 'teen_3',    18, 19, 110),
    (v_meet, 'W165-JUNIOR',    'Women Junior · 165',    'f', 165, 'junior',    20, 23, 120),
    (v_meet, 'W148-MASTERS_1', 'Women Masters 1 · 148', 'f', 148, 'masters_1', 40, 49, 130),
    (v_meet, 'M198-MASTERS_2', 'Men Masters 2 · 198',   'm', 198, 'masters_2', 50, 59, 140),
    (v_meet, 'M242-MASTERS_3', 'Men Masters 3 · 242',   'm', 242, 'masters_3', 60, 69, 150);

  /* ── Athletes and entries ────────────────────────────────────────────────
     Birth dates are invented, chosen so the field lands on six different bands
     and the join table is genuinely exercised rather than holding exactly one
     row per lifter. The age division is derived through age_band() rather than
     hardcoded, so the seed proves the function as a side effect. */

  for r in
    select * from (values
      ('Priya Nair',  'f', date '1983-04-12', 143.8::numeric, 'W148', 1),
      ('Alex Wu',     'f', date '1998-09-30', 162.4,          'W165', 2),
      ('Dana Reyes',  'f', date '1995-02-18', 146.2,          'W148', 3),
      ('Maya Kim',    'f', date '2004-07-22', 158.9,          'W165', 4),
      ('Jorge Pena',  'm', date '1974-11-03', 189.3,          'M198', 5),
      ('Sam Torres',  'm', date '1991-06-15', 214.6,          'M220', 6),
      ('Lena Brooks', 'f', date '2008-03-09', 121.7,          'W123', 7),
      ('Omar Diaz',   'm', date '1962-01-27', 218.9,          'M242', 8)
    ) as t (name, sex, dob, bw, wclass, lot)
  loop
    insert into athletes (full_name, sex, birth_date)
    values (r.name, r.sex, r.dob)
    returning id into v_ath;

    -- The trigger fires here and writes nine empty attempt rows.
    insert into entries
      (meet_id, athlete_id, flight_id, display_name, bodyweight, lot_number, status)
    values (v_meet, v_ath, v_flight, r.name, r.bw, r.lot, 'lifting')
    returning id into v_entry;

    -- Open, always, and it is the division the rail shows by default.
    insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
    select v_entry, d.id, v_meet, true
    from divisions d
    where d.meet_id = v_meet and d.code = r.wclass || '-OPEN';

    -- Whatever age band they fall into on meet day, if any. Automatic: nobody
    -- opts out.
    v_band := age_band(r.dob, date '2026-12-05');
    if v_band is not null then
      insert into entry_divisions (entry_id, division_id, meet_id, is_primary)
      select v_entry, d.id, v_meet, false
      from divisions d
      where d.meet_id = v_meet and d.code = r.wclass || '-' || upper(v_band);
    end if;
  end loop;

  /* ── Squat attempts ──────────────────────────────────────────────────────
     Only the declared ones; everything else stays null from the trigger. This
     puts Dana on the platform at 225 with Maya's 235 next, which is the state
     the acceptance walkthrough starts from.

     meet_events stays empty on purpose. These results are the meet's history,
     not this session's, so undo has nothing to reach back into — matching how
     the prototypes seeded an empty history array. */

  for r in
    select * from (values
      ('Priya Nair',  1, 215::numeric, 'good'),
      ('Priya Nair',  2, 230,          'no'),
      ('Priya Nair',  3, 240,          null),
      ('Alex Wu',     1, 185,          'no'),
      ('Alex Wu',     2, 185,          'no'),
      ('Dana Reyes',  1, 205,          'good'),
      ('Dana Reyes',  2, 225,          null),
      ('Maya Kim',    1, 235,          null),
      ('Jorge Pena',  1, 315,          'good'),
      ('Jorge Pena',  2, 345,          null),
      ('Sam Torres',  1, 365,          null),
      ('Lena Brooks', 1, 135,          'good'),
      ('Lena Brooks', 2, 150,          'good'),
      ('Omar Diaz',   1, 405,          'good'),
      ('Omar Diaz',   2, 425,          null)
    ) as t (name, n, w, res)
  loop
    update attempts a
       set weight    = r.w,
           result    = r.res::attempt_result,
           logged_at = case when r.res is null then null else now() end
      from entries e
     where a.entry_id = e.id
       and e.meet_id = v_meet
       and e.display_name = r.name
       and a.lift = 'squat'
       and a.attempt_number = r.n;
  end loop;

  raise notice 'seeded % entries, % attempts, % division links',
    (select count(*) from entries where meet_id = v_meet),
    (select count(*) from attempts where meet_id = v_meet),
    (select count(*) from entry_divisions where meet_id = v_meet);
end;
$$;
