-- Age divisions as USA Powerlifting defines them.
--
-- Source: the USAPL rulebook's division table. Each band runs from an age
-- "through the day before turning" the next threshold, and competition age is
-- age on meet day — which is what age_basis 'meet_date' already encodes, so
-- that setting was right.
--
-- The bands this fixture actually uses were already correct: Teen 1 14-15,
-- Teen 2 16-17, Teen 3 18-19, Junior 20-23, Masters 1-4 in ten-year steps. What
-- was missing was the rest of the ladder. Youth is three bands, not one, and
-- Masters runs to 7, not 4 — a 72-year-old had nowhere to place, and a
-- 9-year-old was silently dropped into Open alone.

create or replace function age_band(dob date, on_date date)
returns text
language sql
immutable
as $$
  select case
    when dob is null then null
    else (
      select case
        when yrs between   8 and   9 then 'youth_1'
        when yrs between  10 and  11 then 'youth_2'
        when yrs between  12 and  13 then 'youth_3'
        when yrs between  14 and  15 then 'teen_1'
        when yrs between  16 and  17 then 'teen_2'
        when yrs between  18 and  19 then 'teen_3'
        when yrs between  20 and  23 then 'junior'
        when yrs between  40 and  49 then 'masters_1'
        when yrs between  50 and  59 then 'masters_2'
        when yrs between  60 and  69 then 'masters_3'
        when yrs between  70 and  79 then 'masters_4'
        when yrs between  80 and  89 then 'masters_5'
        when yrs between  90 and  99 then 'masters_6'
        when yrs between 100 and 109 then 'masters_7'
        -- 24 to 39 is Open only, which every lifter already has.
        else null
      end
      from (select extract(year from age(on_date, dob))::int as yrs) t
    )
  end;
$$;
