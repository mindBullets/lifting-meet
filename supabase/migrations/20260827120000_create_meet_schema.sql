-- Origin Competition Manager — core schema.
--
-- Shape follows the plan: meets → entries → attempts is the spine, divisions
-- reach entries through a join table because a lifter places in Open *and* an
-- age band, and attempts carry a denormalized meet_id so every RLS check stays
-- a single-table lookup instead of a per-row join back through entries.
--
-- Nothing derived is stored. Best, total, standings and lifting order stay in
-- src/lib/meet.ts as pure functions, so the rule "a tie goes to the lower
-- bodyweight" exists in exactly one language.

/* ══ Enumerations ═══════════════════════════════════════════════════════════
   Enums only where the set is genuinely fixed. Status columns use text with a
   check so they can grow without an ALTER TYPE dance. */

create type lift_kind as enum ('squat', 'bench', 'deadlift');
create type attempt_result as enum ('good', 'no');

/* ══ Shared helpers ═════════════════════════════════════════════════════════ */

create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Which age band a birth date falls into on a given day. Modelled on standard
-- US federation practice; verify against the USPL rulebook before a real meet.
-- Open is deliberately absent here — every lifter gets Open regardless, so this
-- answers only "which *additional* band, if any".
create or replace function age_band(dob date, on_date date)
returns text
language sql
immutable
as $$
  select case
    when dob is null then null
    else (
      select case
        when yrs between  8 and 13 then 'youth'
        when yrs between 14 and 15 then 'teen_1'
        when yrs between 16 and 17 then 'teen_2'
        when yrs between 18 and 19 then 'teen_3'
        when yrs between 20 and 23 then 'junior'
        when yrs between 40 and 49 then 'masters_1'
        when yrs between 50 and 59 then 'masters_2'
        when yrs between 60 and 69 then 'masters_3'
        when yrs >= 70             then 'masters_4'
        else null
      end
      from (select extract(year from age(on_date, dob))::int as yrs) t
    )
  end;
$$;

/* ══ Identity ═══════════════════════════════════════════════════════════════ */

-- A person. Outlives any single meet, which is what makes lifetime bests and
-- repeat-competitor autofill possible later. Carries a birth date, so it is
-- personal data — the RLS below keeps it away from spectators entirely.
create table athletes (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  sex         text not null check (sex in ('f', 'm')),
  birth_date  date,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger athletes_touch before update on athletes
  for each row execute function touch_updated_at();

/* ══ The event ══════════════════════════════════════════════════════════════ */

create table meets (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  meet_date         date not null,
  venue             text,
  status            text not null default 'setup'
                      check (status in ('setup', 'live', 'complete', 'archived')),
  current_lift      lift_kind not null default 'squat',
  current_flight_id uuid,
  units             text not null default 'lb' check (units in ('lb', 'kg')),
  -- Which day age is reckoned on. Federations differ; stored so it is a
  -- setting rather than a rewrite.
  age_basis         text not null default 'meet_date'
                      check (age_basis in ('meet_date', 'jan_1')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger meets_touch before update on meets
  for each row execute function touch_updated_at();

create table flights (
  id          uuid primary key default gen_random_uuid(),
  meet_id     uuid not null references meets (id) on delete cascade,
  name        text not null,
  order_index int not null default 0,
  unique (meet_id, name)
);

-- Circular by nature: a meet points at the flight currently on the platform.
alter table meets
  add constraint meets_current_flight_fk
  foreign key (current_flight_id) references flights (id) on delete set null;

-- One row per awardable thing: "Women Masters 1 · 148". Open is simply the row
-- with no age bounds, so every lifter matches it and no special case is needed.
create table divisions (
  id               uuid primary key default gen_random_uuid(),
  meet_id          uuid not null references meets (id) on delete cascade,
  code             text not null,
  label            text not null,
  sex              text not null check (sex in ('f', 'm')),
  weight_class_max numeric(5, 1),          -- null means superheavyweight
  age_category     text not null,          -- 'open', 'masters_1', …
  age_min          int,
  age_max          int,
  order_index      int not null default 0,
  unique (meet_id, code),
  -- Lets entry_divisions reference the pair, so a link can never cross meets.
  constraint divisions_id_meet_uk unique (id, meet_id)
);

/* ══ Participation ══════════════════════════════════════════════════════════ */

create table entries (
  id           uuid primary key default gen_random_uuid(),
  meet_id      uuid not null references meets (id) on delete cascade,
  athlete_id   uuid references athletes (id) on delete restrict,
  flight_id    uuid not null references flights (id) on delete restrict,
  -- Copied from the athlete on purpose: the grid and the spectator screen
  -- render a name without ever joining to personal data.
  display_name text not null,
  bodyweight   numeric(5, 1) check (bodyweight is null or bodyweight > 0),
  lot_number   int,
  status       text not null default 'registered'
                 check (status in ('registered', 'weighed_in', 'lifting',
                                   'done', 'withdrawn', 'dq')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (meet_id, athlete_id),
  constraint entries_id_meet_uk unique (id, meet_id)
);

create trigger entries_touch before update on entries
  for each row execute function touch_updated_at();

-- The join that age categories force. One lifter, one set of lifts, several
-- placings, each against a different field.
create table entry_divisions (
  entry_id    uuid not null,
  division_id uuid not null,
  meet_id     uuid not null references meets (id) on delete cascade,
  is_primary  boolean not null default false,
  primary key (entry_id, division_id),
  -- Both sides carry meet_id, so the database itself rules out linking an
  -- entry to another meet's division. Without this the denormalized meet_id
  -- is only as trustworthy as the code that writes it.
  foreign key (entry_id, meet_id)
    references entries (id, meet_id) on delete cascade,
  foreign key (division_id, meet_id)
    references divisions (id, meet_id) on delete cascade
);

-- The rail shows one division, so exactly one has to be marked.
create unique index entry_divisions_one_primary
  on entry_divisions (entry_id) where is_primary;

/* ══ The core ═══════════════════════════════════════════════════════════════ */

-- Nine rows per entry, written up front by the trigger below. Every action on
-- competition day is then a plain UPDATE — no upsert, no branching on whether
-- the row exists yet, and the grid maps one-to-one onto rows.
create table attempts (
  id             uuid primary key default gen_random_uuid(),
  entry_id       uuid not null,
  meet_id        uuid not null,
  lift           lift_kind not null,
  attempt_number int not null check (attempt_number between 1 and 3),
  weight         numeric(6, 1) check (weight is null or weight > 0),
  result         attempt_result,
  logged_at      timestamptz,
  logged_by      uuid references auth.users (id) on delete set null,
  updated_at     timestamptz not null default now(),
  unique (entry_id, lift, attempt_number),
  -- A result with no declared weight is meaningless, and would put a phantom
  -- row in the lifting order.
  constraint attempts_result_needs_weight
    check (result is null or weight is not null),
  -- The whole point of carrying meet_id here is that RLS can trust it without
  -- a join. This constraint is what earns that trust.
  foreign key (entry_id, meet_id)
    references entries (id, meet_id) on delete cascade
);

create trigger attempts_touch before update on attempts
  for each row execute function touch_updated_at();

create or replace function create_attempt_rows()
returns trigger
language plpgsql
as $$
begin
  insert into attempts (entry_id, meet_id, lift, attempt_number)
  select new.id, new.meet_id, l, n
  from unnest(enum_range(null::lift_kind)) as l,
       generate_series(1, 3) as n;
  return new;
end;
$$;

create trigger entries_create_attempts
  after insert on entries
  for each row execute function create_attempt_rows();

/* ══ Trail ══════════════════════════════════════════════════════════════════
   Append-only. Undo never deletes — it appends a compensating row — because the
   brief's worst case is announcing the wrong winner and correcting it in
   public, and that correction has to be defensible afterwards. */

create table meet_events (
  id                 bigint generated always as identity primary key,
  meet_id            uuid not null references meets (id) on delete cascade,
  entry_id           uuid references entries (id) on delete set null,
  attempt_id         uuid references attempts (id) on delete set null,
  kind               text not null,
  before             jsonb,
  after              jsonb,
  actor_id           uuid references auth.users (id) on delete set null,
  -- Generated by the client before the request leaves the outbox. When a write
  -- times out you cannot know whether it landed; this makes the retry collide
  -- harmlessly instead of logging a lift twice.
  client_mutation_id uuid unique,
  created_at         timestamptz not null default now()
);

/* ══ Access ═════════════════════════════════════════════════════════════════ */

create table meet_staff (
  meet_id    uuid not null references meets (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'scorekeeper'
               check (role in ('owner', 'scorekeeper', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (meet_id, user_id)
);

/* ══ Indexes ════════════════════════════════════════════════════════════════ */

create index attempts_meet_idx    on attempts (meet_id);
create index attempts_entry_idx   on attempts (entry_id);
-- The lifting order reads exactly this slice: declared but not yet resolved.
create index attempts_pending_idx on attempts (meet_id, lift, weight)
  where result is null and weight is not null;

create index entries_meet_idx           on entries (meet_id);
create index entries_flight_idx         on entries (flight_id);
create index entry_divisions_div_idx    on entry_divisions (division_id);
create index divisions_meet_idx         on divisions (meet_id);
create index meet_events_meet_idx       on meet_events (meet_id, id desc);
create index meet_staff_user_idx        on meet_staff (user_id);

/* ══ Row level security ═════════════════════════════════════════════════════
   Spectators read a live meet with the anon key and no account. Staff sign in
   and are the only ones who can write. Both helpers are security definer so
   they see past RLS on the tables they consult — without that, the meet_staff
   policy would consult meet_staff and recurse. */

create or replace function is_meet_staff(m uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from meet_staff
    where meet_id = m and user_id = auth.uid()
  );
$$;

create or replace function is_meet_public(m uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from meets
    where id = m and status in ('live', 'complete')
  );
$$;

alter table athletes        enable row level security;
alter table meets           enable row level security;
alter table flights         enable row level security;
alter table divisions       enable row level security;
alter table entries         enable row level security;
alter table entry_divisions enable row level security;
alter table attempts        enable row level security;
alter table meet_events     enable row level security;
alter table meet_staff      enable row level security;

-- Athletes hold birth dates, so they never reach an anonymous reader. The
-- spectator screen does not need them: entries.display_name is denormalized
-- precisely so the public path never joins to personal data.
create policy athletes_staff_read on athletes for select
  using (exists (select 1 from meet_staff where user_id = auth.uid()));
create policy athletes_staff_write on athletes for all
  using (exists (select 1 from meet_staff where user_id = auth.uid()))
  with check (exists (select 1 from meet_staff where user_id = auth.uid()));

create policy meets_read on meets for select
  using (status in ('live', 'complete') or is_meet_staff(id));
create policy meets_write on meets for update
  using (is_meet_staff(id)) with check (is_meet_staff(id));
create policy meets_insert on meets for insert
  to authenticated with check (true);

create policy flights_read on flights for select
  using (is_meet_public(meet_id) or is_meet_staff(meet_id));
create policy flights_write on flights for all
  using (is_meet_staff(meet_id)) with check (is_meet_staff(meet_id));

create policy divisions_read on divisions for select
  using (is_meet_public(meet_id) or is_meet_staff(meet_id));
create policy divisions_write on divisions for all
  using (is_meet_staff(meet_id)) with check (is_meet_staff(meet_id));

create policy entries_read on entries for select
  using (is_meet_public(meet_id) or is_meet_staff(meet_id));
create policy entries_write on entries for all
  using (is_meet_staff(meet_id)) with check (is_meet_staff(meet_id));

create policy entry_divisions_read on entry_divisions for select
  using (is_meet_public(meet_id) or is_meet_staff(meet_id));
create policy entry_divisions_write on entry_divisions for all
  using (is_meet_staff(meet_id)) with check (is_meet_staff(meet_id));

create policy attempts_read on attempts for select
  using (is_meet_public(meet_id) or is_meet_staff(meet_id));
create policy attempts_write on attempts for all
  using (is_meet_staff(meet_id)) with check (is_meet_staff(meet_id));

-- The trail is staff-only: it names who pressed what, and spectators have no
-- business reading it.
create policy meet_events_staff_read on meet_events for select
  using (is_meet_staff(meet_id));
create policy meet_events_staff_append on meet_events for insert
  with check (is_meet_staff(meet_id));

create policy meet_staff_read on meet_staff for select
  using (user_id = auth.uid() or is_meet_staff(meet_id));
create policy meet_staff_manage on meet_staff for all
  using (exists (
    select 1 from meet_staff s
    where s.meet_id = meet_staff.meet_id
      and s.user_id = auth.uid()
      and s.role = 'owner'
  ))
  with check (exists (
    select 1 from meet_staff s
    where s.meet_id = meet_staff.meet_id
      and s.user_id = auth.uid()
      and s.role = 'owner'
  ));

/* ══ Realtime ═══════════════════════════════════════════════════════════════
   The projection screen and any second staff laptop subscribe to these two.
   Full replica identity so an UPDATE carries the old row as well as the new,
   which is what lets a client reconcile against its own optimistic state. */

alter table attempts replica identity full;
alter table entries  replica identity full;

alter publication supabase_realtime add table attempts;
alter publication supabase_realtime add table entries;
