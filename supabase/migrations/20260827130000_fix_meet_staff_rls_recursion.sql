-- Fix: infinite recursion (42P17) when reading athletes or meet_staff.
--
-- meet_staff_manage was declared FOR ALL, so it also gated SELECT, and its
-- USING clause queried meet_staff itself. Evaluating the policy required
-- evaluating the policy. Postgres detects the cycle and aborts every read of
-- meet_staff -- and, transitively, of athletes, whose policy consults it.
--
-- The rule this makes concrete: a policy on table X must never reach X through
-- a plain subquery. Route it through a security definer function, which runs
-- with the definer's rights and so is not re-checked against the same policy.

create or replace function is_meet_owner(m uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from meet_staff
    where meet_id = m
      and user_id = auth.uid()
      and role = 'owner'
  );
$$;

-- "Is this user staff on any meet at all" — the gate for athlete records, which
-- are not scoped to a single meet.
create or replace function is_any_meet_staff()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from meet_staff where user_id = auth.uid()
  );
$$;

-- Rebuild the offending policy on top of the helper.
drop policy if exists meet_staff_manage on meet_staff;

create policy meet_staff_manage on meet_staff for all
  using (is_meet_owner(meet_id))
  with check (is_meet_owner(meet_id));

-- Athletes reached meet_staff directly, which is what dragged them into the
-- cycle. Same treatment: go through the function, never the table.
drop policy if exists athletes_staff_read on athletes;
drop policy if exists athletes_staff_write on athletes;

create policy athletes_staff_read on athletes for select
  using (is_any_meet_staff());

create policy athletes_staff_write on athletes for all
  using (is_any_meet_staff())
  with check (is_any_meet_staff());
