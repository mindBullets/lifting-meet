-- Let staff correct an attempt that has already been judged.
--
-- set_weight refused to touch a scored attempt, on the reasoning that its
-- weight is history. That is right about what the number means and wrong about
-- what a scorekeeper needs: the commonest correction at a meet is a weight
-- typed against the wrong lifter, or a 245 entered as 254, noticed rounds
-- later. Refusing the edit does not preserve the truth, it preserves the typo —
-- and sends staff back to a spreadsheet to fix it.
--
-- Every correction still lands in meet_events with a before and an after, so
-- what changed and who changed it stays answerable. That trail, not a locked
-- row, is what makes a correction defensible.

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
           -- Keep the original judging time on a correction. It is what holds
           -- a lifter's place in the round they actually lifted in, and a
           -- re-judge must not shuffle the board around it.
           logged_at = coalesce(logged_at, now()),
           logged_by = auth.uid()
     where id = p_attempt_id;

  elsif p_kind = 'undo_result' then
    update attempts
       set result    = null,
           logged_at = null,
           logged_by = null
     where id = p_attempt_id;

  elsif p_kind = 'set_weight' then
    -- No longer refused on a scored attempt. Clearing the weight of one would
    -- leave a result with nothing behind it, which the table's own check
    -- rejects, so that single case is still turned away with a reason.
    if p_weight is null
       and (select result from attempts where id = p_attempt_id) is not null then
      raise exception 'clear the result before clearing the weight'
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
