-- MathMantra Phase 4: server-authoritative test lifecycle and grading.
create or replace function public.start_test(p_test_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_test public.tests;
  v_attempt public.attempts;
  v_questions jsonb;
  v_now timestamptz;
  v_used_attempts integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if public.current_app_role() <> 'student' then raise exception 'A student account is required'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and is_active = true) then
    raise exception 'Active student profile required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_test_id::text, 0));
  v_now := clock_timestamp();

  select t.* into v_test
  from public.tests t join public.courses c on c.id = t.course_id
  where t.id = p_test_id and t.status = 'published' and c.status = 'published';
  if not found then raise exception 'Test is not available'; end if;
  if v_test.start_at is not null and v_now < v_test.start_at then raise exception 'Test has not started yet'; end if;
  if v_test.end_at is not null and v_now > v_test.end_at then raise exception 'Test window has closed'; end if;
  if not exists (
    select 1 from public.enrollments
    where user_id = auth.uid() and course_id = v_test.course_id and status = 'active'
  ) then raise exception 'Active course enrollment required'; end if;

  select * into v_attempt from public.attempts
  where test_id = p_test_id and user_id = auth.uid() and status = 'in_progress'
  for update;

  if found and v_now <= v_attempt.expires_at + interval '5 seconds' then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'section_id', s.id,
        'section_name', s.name,
        'stem', q.stem,
        'stem_image_path', q.stem_image_path,
        'language', q.language,
        'difficulty', q.difficulty,
        'marks_centi', coalesce(tq.marks_override_centi, q.marks_centi),
        'negative_centi', coalesce(tq.negative_override_centi, q.negative_centi),
        'options', (
          select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'text', o.option_text, 'image_path', o.image_path)
            order by case when v_test.shuffle then md5(o.id::text || v_attempt.id::text) end, o.position), '[]'::jsonb)
          from public.options o where o.question_id = q.id
        ),
        'saved_answer', (
          select jsonb_build_object('selected_option_id', aa.selected_option_id, 'marked_for_review', aa.marked_for_review, 'time_spent_seconds', aa.time_spent_seconds)
          from public.attempt_answers aa where aa.attempt_id = v_attempt.id and aa.question_id = q.id
        )
      )
      order by case when v_test.shuffle then md5(q.id::text || v_attempt.id::text) end, s.position, tq.position
    ), '[]'::jsonb) into v_questions
    from public.test_questions tq
    join public.test_sections s on s.id = tq.section_id and s.test_id = tq.test_id
    join public.questions q on q.id = tq.question_id
    where tq.test_id = p_test_id;
    return jsonb_build_object('attempt_id', v_attempt.id, 'started_at', v_attempt.started_at, 'expires_at', v_attempt.expires_at, 'status', v_attempt.status, 'questions', v_questions, 'resumed', true);
  end if;

  if found then
    update public.attempts set status = 'expired', submitted_at = coalesce(submitted_at, v_now)
    where id = v_attempt.id;
  end if;

  select count(*) into v_used_attempts from public.attempts
  where test_id = p_test_id and user_id = auth.uid();
  if v_used_attempts >= v_test.max_attempts then raise exception 'Maximum attempts reached'; end if;

  insert into public.attempts (test_id, user_id, started_at, expires_at)
  values (
    p_test_id, auth.uid(), v_now,
    least(v_now + make_interval(mins => v_test.duration_minutes), coalesce(v_test.end_at, 'infinity'::timestamptz))
  ) returning * into v_attempt;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'question_id', q.id,
      'section_id', s.id,
      'section_name', s.name,
      'stem', q.stem,
      'stem_image_path', q.stem_image_path,
      'language', q.language,
      'difficulty', q.difficulty,
      'marks_centi', coalesce(tq.marks_override_centi, q.marks_centi),
      'negative_centi', coalesce(tq.negative_override_centi, q.negative_centi),
      'options', (
        select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'text', o.option_text, 'image_path', o.image_path)
          order by case when v_test.shuffle then md5(o.id::text || v_attempt.id::text) end, o.position), '[]'::jsonb)
        from public.options o where o.question_id = q.id
      ),
      'saved_answer', null
    )
    order by case when v_test.shuffle then md5(q.id::text || v_attempt.id::text) end, s.position, tq.position
  ), '[]'::jsonb) into v_questions
  from public.test_questions tq
  join public.test_sections s on s.id = tq.section_id and s.test_id = tq.test_id
  join public.questions q on q.id = tq.question_id
  where tq.test_id = p_test_id;

  return jsonb_build_object('attempt_id', v_attempt.id, 'started_at', v_attempt.started_at, 'expires_at', v_attempt.expires_at, 'status', v_attempt.status, 'questions', v_questions, 'resumed', false);
end;
$$;

create or replace function public.save_test_answer(
  p_attempt_id uuid,
  p_question_id uuid,
  p_selected_option_id uuid default null,
  p_marked_for_review boolean default false,
  p_time_spent_seconds integer default 0
)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare v_attempt public.attempts;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_attempt from public.attempts
  where id = p_attempt_id and user_id = auth.uid()
  for update;
  if not found then raise exception 'Attempt not found'; end if;
  if v_attempt.status <> 'in_progress' then raise exception 'Attempt is not in progress'; end if;
  if clock_timestamp() > v_attempt.expires_at + interval '5 seconds' then raise exception 'Attempt time has expired'; end if;
  if not exists (select 1 from public.test_questions where test_id = v_attempt.test_id and question_id = p_question_id) then
    raise exception 'Question is not part of this test';
  end if;
  if p_selected_option_id is not null and not exists (
    select 1 from public.options where id = p_selected_option_id and question_id = p_question_id
  ) then raise exception 'Selected option does not belong to this question'; end if;
  if p_time_spent_seconds < 0 or p_time_spent_seconds > 86400 then raise exception 'Invalid time spent'; end if;

  insert into public.attempt_answers (attempt_id, question_id, selected_option_id, marked_for_review, time_spent_seconds, updated_at)
  values (p_attempt_id, p_question_id, p_selected_option_id, p_marked_for_review, p_time_spent_seconds, clock_timestamp())
  on conflict (attempt_id, question_id) do update set
    selected_option_id = excluded.selected_option_id,
    marked_for_review = excluded.marked_for_review,
    time_spent_seconds = greatest(public.attempt_answers.time_spent_seconds, excluded.time_spent_seconds),
    updated_at = excluded.updated_at;
end;
$$;

create or replace function public.submit_test(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_attempt public.attempts;
  v_score integer;
  v_correct integer;
  v_wrong integer;
  v_skipped integer;
  v_status public.attempt_status;
  v_submitted_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_attempt from public.attempts
  where id = p_attempt_id and user_id = auth.uid()
  for update;
  if not found then raise exception 'Attempt not found'; end if;
  if v_attempt.status in ('submitted','expired') then
    return jsonb_build_object('attempt_id', v_attempt.id, 'status', v_attempt.status, 'score_centi', v_attempt.score_centi, 'correct', v_attempt.correct, 'wrong', v_attempt.wrong, 'skipped', v_attempt.skipped, 'submitted_at', v_attempt.submitted_at);
  end if;
  if v_attempt.status <> 'in_progress' then raise exception 'Attempt cannot be submitted'; end if;

  select
    coalesce(sum(case
      when aa.selected_option_id = k.correct_option_id then coalesce(tq.marks_override_centi, q.marks_centi)
      when aa.selected_option_id is not null then -coalesce(tq.negative_override_centi, q.negative_centi)
      else 0 end), 0)::integer,
    count(*) filter (where aa.selected_option_id = k.correct_option_id)::integer,
    count(*) filter (where aa.selected_option_id is not null and aa.selected_option_id <> k.correct_option_id)::integer,
    count(*) filter (where aa.selected_option_id is null)::integer
  into v_score, v_correct, v_wrong, v_skipped
  from public.test_questions tq
  join public.questions q on q.id = tq.question_id
  join public.question_keys k on k.question_id = q.id
  left join public.attempt_answers aa on aa.attempt_id = v_attempt.id and aa.question_id = q.id
  where tq.test_id = v_attempt.test_id;

  v_status := case when clock_timestamp() > v_attempt.expires_at + interval '5 seconds' then 'expired'::public.attempt_status else 'submitted'::public.attempt_status end;
  v_submitted_at := clock_timestamp();
  update public.attempts set
    status = v_status, submitted_at = v_submitted_at,
    score_centi = v_score, correct = v_correct, wrong = v_wrong, skipped = v_skipped
  where id = v_attempt.id;

  return jsonb_build_object('attempt_id', v_attempt.id, 'status', v_status, 'score_centi', v_score, 'correct', v_correct, 'wrong', v_wrong, 'skipped', v_skipped, 'submitted_at', v_submitted_at);
end;
$$;

create or replace function public.get_attempt_review(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare v_attempt public.attempts;
declare v_questions jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_attempt from public.attempts
  where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'Attempt not found'; end if;
  if v_attempt.status not in ('submitted','expired') then raise exception 'Review is available only after submission or expiry'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'question_id', q.id,
    'stem', q.stem,
    'explanation', q.explanation,
    'selected_option_id', aa.selected_option_id,
    'correct_option_id', k.correct_option_id,
    'is_correct', coalesce(aa.selected_option_id = k.correct_option_id, false),
    'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label, 'text', o.option_text) order by o.position), '[]'::jsonb)
      from public.options o where o.question_id = q.id)
  ) order by s.position, tq.position), '[]'::jsonb) into v_questions
  from public.test_questions tq
  join public.test_sections s on s.id = tq.section_id
  join public.questions q on q.id = tq.question_id
  join public.question_keys k on k.question_id = q.id
  left join public.attempt_answers aa on aa.attempt_id = v_attempt.id and aa.question_id = q.id
  where tq.test_id = v_attempt.test_id;

  return jsonb_build_object('attempt_id', v_attempt.id, 'status', v_attempt.status, 'score_centi', v_attempt.score_centi, 'correct', v_attempt.correct, 'wrong', v_attempt.wrong, 'skipped', v_attempt.skipped, 'questions', v_questions);
end;
$$;

create or replace function public.get_attempt_rank(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare v_test_id uuid;
declare v_user_id uuid;
declare v_status public.attempt_status;
declare v_rank bigint;
declare v_total bigint;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select test_id, user_id, status into v_test_id, v_user_id, v_status
  from public.attempts where id = p_attempt_id;
  if not found or v_user_id <> auth.uid() then raise exception 'Attempt not found'; end if;
  if v_status <> 'submitted' then raise exception 'Only submitted attempts are ranked'; end if;

  select ranked.position, ranked.total into v_rank, v_total
  from (
    select a.id,
      rank() over (order by a.score_centi desc, (a.submitted_at - a.started_at) asc, a.submitted_at asc) as position,
      count(*) over () as total
    from public.attempts a
    where a.test_id = v_test_id and a.status = 'submitted'
  ) ranked
  where ranked.id = p_attempt_id;

  return jsonb_build_object('rank', v_rank, 'total', v_total);
end;
$$;

revoke all on function public.start_test(uuid) from public, anon;
revoke all on function public.save_test_answer(uuid,uuid,uuid,boolean,integer) from public, anon;
revoke all on function public.submit_test(uuid) from public, anon;
revoke all on function public.get_attempt_review(uuid) from public, anon;
revoke all on function public.get_attempt_rank(uuid) from public, anon;
grant execute on function public.start_test(uuid) to authenticated;
grant execute on function public.save_test_answer(uuid,uuid,uuid,boolean,integer) to authenticated;
grant execute on function public.submit_test(uuid) to authenticated;
grant execute on function public.get_attempt_review(uuid) to authenticated;
grant execute on function public.get_attempt_rank(uuid) to authenticated;
