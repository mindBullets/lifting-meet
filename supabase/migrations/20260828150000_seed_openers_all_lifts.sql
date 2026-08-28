-- An opening attempt for every lift, for every lifter.
--
-- The fixture only declared squat openers, so switching to Bench or Deadlift
-- showed a full flight with an empty board and nobody on the platform. That is
-- a real state at the very start of a lift, but it is a poor one to build and
-- test against, and it is not how a meet arrives at bench: openers are
-- collected at weigh-in, long before the bar is loaded.
--
-- Derived from each lifter's squat opener rather than invented independently,
-- so the numbers stay plausible relative to each other. Ratios are rough
-- competition norms, rounded to the nearest 5 lb, and only ever fill an
-- attempt that has no weight — nothing already declared is touched.

do $$
declare
  filled int := 0;
begin
  with squat_openers as (
    select
      e.id            as entry_id,
      coalesce(a.sex, 'm') as sex,
      sq.weight       as squat_open
    from entries e
    left join athletes a on a.id = e.athlete_id
    join attempts sq
      on sq.entry_id = e.id
     and sq.lift = 'squat'
     and sq.attempt_number = 1
    where sq.weight is not null
  ),
  targets as (
    select
      s.entry_id,
      -- Women bench a smaller share of their squat than men do; deadlifts sit
      -- above the squat for both.
      round((s.squat_open * case when s.sex = 'f' then 0.55 else 0.65 end) / 5) * 5
        as bench_open,
      round((s.squat_open * 1.20) / 5) * 5
        as deadlift_open
    from squat_openers s
  )
  update attempts a
     set weight = case a.lift
                    when 'bench'    then t.bench_open
                    when 'deadlift' then t.deadlift_open
                  end
    from targets t
   where a.entry_id = t.entry_id
     and a.attempt_number = 1
     and a.lift in ('bench', 'deadlift')
     and a.weight is null;

  get diagnostics filled = row_count;
  raise notice 'declared % opening attempts', filled;
end;
$$;
