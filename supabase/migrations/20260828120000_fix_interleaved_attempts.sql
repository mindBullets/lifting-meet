-- Straighten the seed into a state a meet could actually be in.
--
-- Flight A had round 2 partly scored while round 1 was still unfinished, which
-- cannot happen: everyone takes a first attempt before anyone takes a second.
-- The fixture was written before the order understood rounds, so it encoded the
-- bug it was meant to exercise.
--
-- Target: round 1 resolved for everyone, round 2 declared for everyone and
-- resolved for nobody, round 3 not yet declared. That is what a flight looks
-- like the moment the second round is called.

do $$
declare
  v_meet   uuid;
  v_flight uuid;
  r        record;
begin
  select id into v_meet from meets order by meet_date desc limit 1;
  select id into v_flight from flights where meet_id = v_meet and name = 'Flight A';
  if v_flight is null then
    raise notice 'no Flight A, skipping';
    return;
  end if;

  -- Round 3 is not open yet, so nothing may be declared in it.
  update attempts a
     set weight = null, result = null, logged_at = null, logged_by = null
    from entries e
   where a.entry_id = e.id
     and e.flight_id = v_flight
     and a.lift = 'squat'
     and a.attempt_number = 3;

  for r in
    select * from (values
      -- name,          SQ1 weight, SQ1 result, SQ2 weight (declared, pending)
      ('Alex Wu',     185::numeric, 'no',   185::numeric),  -- missed, repeats
      ('Dana Reyes',  205,          'good', 225),
      ('Jorge Pena',  315,          'good', 345),
      ('Lena Brooks', 135,          'good', 150),
      ('Maya Kim',    235,          'good', 255),
      ('Omar Diaz',   405,          'good', 425),
      ('Priya Nair',  215,          'good', 230),
      ('Sam Torres',  365,          'good', 385)
    ) as t (name, w1, r1, w2)
  loop
    update attempts a
       set weight    = r.w1,
           result    = r.r1::attempt_result,
           logged_at = now()
      from entries e
     where a.entry_id = e.id
       and e.flight_id = v_flight
       and e.display_name = r.name
       and a.lift = 'squat'
       and a.attempt_number = 1;

    update attempts a
       set weight    = r.w2,
           result    = null,
           logged_at = null,
           logged_by = null
      from entries e
     where a.entry_id = e.id
       and e.flight_id = v_flight
       and e.display_name = r.name
       and a.lift = 'squat'
       and a.attempt_number = 2;
  end loop;

  raise notice 'Flight A squat: round 1 resolved %, round 2 pending %',
    (select count(*) from attempts a join entries e on e.id = a.entry_id
      where e.flight_id = v_flight and a.lift = 'squat'
        and a.attempt_number = 1 and a.result is not null),
    (select count(*) from attempts a join entries e on e.id = a.entry_id
      where e.flight_id = v_flight and a.lift = 'squat'
        and a.attempt_number = 2 and a.weight is not null and a.result is null);
end;
$$;
