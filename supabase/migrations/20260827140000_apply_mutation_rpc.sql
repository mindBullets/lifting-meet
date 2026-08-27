-- One entry point for every write the scorekeeper makes.
--
-- Three things have to happen together or not at all: the attempt changes, the
-- trail gets a row, and a replayed delivery must not do either twice. A single
-- function makes that one transaction and one round trip.
--
-- It is security definer *and* checks staff membership explicitly, on purpose.
-- Left to RLS, an unauthorised UPDATE would simply match no rows and return
-- success -- the outbox would drain, the header would read "synced", and the
-- database would be untouched. Raising is what turns that silence into a
-- failure the client can surface.

create or replace function apply_mutation(
  p_kind               text,
  p_attempt_id         uuid,
  p_client_mutation_id uuid,
  p_weight             numeric default null,
  p_result             text    default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meet    uuid;
  v_entry   uuid;
  v_before  jsonb;
  v_after   jsonb;
begin
  -- Replay of something already accepted. Return the same shape rather than an
  -- error: the caller retried because it never heard back, not because it did
  -- anything wrong.
  if exists (
    select 1 from meet_events where client_mutation_id = p_client_mutation_id
  ) then
    return jsonb_build_object('status', 'already_applied');
  end if;

  select a.meet_id, a.entry_id,
         jsonb_build_object('weight', a.weight, 'result', a.result)
    into v_meet, v_entry, v_before
  from attempts a
  where a.id = p_attempt_id;

  if v_meet is null then
    raise exception 'attempt % does not exist', p_attempt_id
      using errcode = 'no_data_found';
  end if;

  if not is_meet_staff(v_meet) then
    raise exception 'not authorised to score this meet'
      using errcode = 'insufficient_privilege';
  end if;

  if p_kind = 'log_result' then
    if p_result not in ('good', 'no') then
      raise exception 'result must be good or no, got %', p_result
        using errcode = 'invalid_parameter_value';
    end if;
    update attempts
       set result    = p_result::attempt_result,
           logged_at = now(),
           logged_by = auth.uid()
     where id = p_attempt_id;

  elsif p_kind = 'undo_result' then
    update attempts
       set result    = null,
           logged_at = null,
           logged_by = null
     where id = p_attempt_id;

  elsif p_kind = 'set_weight' then
    -- A resolved attempt is history. Changing its weight would rewrite a lift
    -- that already happened in front of the room.
    if (select result from attempts where id = p_attempt_id) is not null then
      raise exception 'cannot change the weight of an attempt already scored'
        using errcode = 'invalid_parameter_value';
    end if;
    update attempts
       set weight = p_weight
     where id = p_attempt_id;

  else
    raise exception 'unknown mutation kind %', p_kind
      using errcode = 'invalid_parameter_value';
  end if;

  select jsonb_build_object('weight', a.weight, 'result', a.result)
    into v_after
  from attempts a where a.id = p_attempt_id;

  insert into meet_events
    (meet_id, entry_id, attempt_id, kind, before, after, actor_id,
     client_mutation_id)
  values
    (v_meet, v_entry, p_attempt_id, p_kind, v_before, v_after, auth.uid(),
     p_client_mutation_id);

  return jsonb_build_object('status', 'applied', 'after', v_after);
end;
$$;

revoke all on function apply_mutation(text, uuid, uuid, numeric, text) from public, anon;
grant execute on function apply_mutation(text, uuid, uuid, numeric, text) to authenticated;

/* ══ Bootstrapping the first scorekeeper ═══════════════════════════════════
   Someone has to be staff before anyone can be added by staff. The first
   signed-in user to claim an unclaimed meet becomes its owner.

   Through a security definer helper, not a subquery: a policy on meet_staff
   that reads meet_staff directly is the recursion this project already hit
   once. Tighten this to an invite flow before the tool leaves the gym. */

create or replace function meet_has_staff(m uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from meet_staff where meet_id = m);
$$;

drop policy if exists meet_staff_bootstrap on meet_staff;

create policy meet_staff_bootstrap on meet_staff for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and role = 'owner'
    and not meet_has_staff(meet_id)
  );
