-- Keep database authorization aligned with the role-aware UI. A former teacher
-- must lose write access immediately after an administrator demotes the account.
create or replace function public.owns_course(target_course uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.courses c
    where c.id = target_course
      and (
        public.is_admin()
        or (public.current_app_role() = 'teacher'::public.app_role and c.created_by = auth.uid())
      )
  )
$$;

drop policy if exists courses_read_published_or_manager on public.courses;
create policy courses_read_published_or_manager on public.courses
  for select to authenticated using (status = 'published' or public.owns_course(id));

drop policy if exists courses_update_manager on public.courses;
create policy courses_update_manager on public.courses
  for update to authenticated using (public.owns_course(id))
  with check (public.owns_course(id));

drop policy if exists courses_delete_manager on public.courses;
create policy courses_delete_manager on public.courses
  for delete to authenticated using (public.owns_course(id));

-- Complete missing live-class metadata and provide an atomic CSV question import.
alter table public.live_sessions
  add column if not exists meeting_url text,
  add column if not exists recording_youtube_id text;

alter table public.live_sessions
  add constraint live_sessions_meeting_url_valid
  check (meeting_url is null or meeting_url ~* '^https?://');

create or replace function public.import_question_batch(
  p_course_id uuid,
  p_filename text,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_row jsonb;
  v_topic public.topics;
  v_question public.questions;
  v_batch public.import_batches;
  v_option_id uuid;
  v_correct_id uuid;
  v_label text;
  v_text text;
  v_difficulty public.difficulty_level;
  v_marks integer;
  v_negative integer;
  v_count integer := 0;
  v_topic_matches integer;
  v_i integer;
  v_correct text;
  v_options text[];
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not public.owns_course(p_course_id) then raise exception 'You cannot import questions into this course'; end if;
  if p_rows is null or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Import payload must be a JSON array';
  end if;
  if jsonb_array_length(p_rows) < 1 or jsonb_array_length(p_rows) > 500 then
    raise exception 'Import must contain between 1 and 500 question rows';
  end if;

  insert into public.import_batches(uploaded_by, filename, total_rows, ok_rows, error_rows, status)
  values (auth.uid(), left(coalesce(nullif(p_filename,''),'questions.csv'),255), jsonb_array_length(p_rows), 0, 0, 'previewed')
  returning * into v_batch;

  for v_row in select value from jsonb_array_elements(p_rows)
  loop
    select count(*) into v_topic_matches
    from public.topics t
    join public.subjects s on s.id = t.subject_id
    where s.course_id = p_course_id
      and (t.id::text = v_row->>'topic' or lower(t.title) = lower(v_row->>'topic'));
    if v_topic_matches = 0 then raise exception 'Import row %: topic "%" does not exist in this course', v_count + 1, v_row->>'topic'; end if;
    if v_topic_matches > 1 then raise exception 'Import row %: topic name "%" is ambiguous; use its topic UUID', v_count + 1, v_row->>'topic'; end if;
    select t.* into v_topic
    from public.topics t
    join public.subjects s on s.id = t.subject_id
    where s.course_id = p_course_id
      and (t.id::text = v_row->>'topic' or lower(t.title) = lower(v_row->>'topic'));

    v_options := array[
      coalesce(v_row->>'option_a',''), coalesce(v_row->>'option_b',''),
      coalesce(v_row->>'option_c',''), coalesce(v_row->>'option_d','')
    ];
    if coalesce(trim(v_row->>'question'),'') = '' or exists (select 1 from unnest(v_options) as opt(value) where trim(value) = '')
       or (select count(distinct trim(value)) from unnest(v_options) as opt(value)) <> 4 then
      raise exception 'Import row %: question and four distinct non-empty options are required', v_count + 1;
    end if;

    v_correct := upper(coalesce(v_row->>'correct',''));
    if v_correct not in ('A','B','C','D') then raise exception 'Import row %: correct must be A, B, C or D', v_count + 1; end if;
    v_difficulty := lower(coalesce(v_row->>'difficulty','medium'))::public.difficulty_level;
    v_marks := round(coalesce(nullif(v_row->>'marks','')::numeric,1) * 100)::integer;
    v_negative := round(coalesce(nullif(v_row->>'negative','')::numeric,0) * 100)::integer;
    if v_marks not between 0 and 100000 or v_negative not between 0 and 100000 then
      raise exception 'Import row %: marks are outside the supported range', v_count + 1;
    end if;

    insert into public.questions(
      subject_id, topic_id, difficulty, language, stem, explanation, marks_centi, negative_centi, status, created_by
    ) values (
      v_topic.subject_id, v_topic.id, v_difficulty, 'EN', trim(v_row->>'question'),
      coalesce(v_row->>'explanation',''), v_marks, v_negative, 'draft', auth.uid()
    ) returning * into v_question;

    v_correct_id := null;
    for v_i in 1..4 loop
      v_label := chr(64 + v_i);
      v_text := v_options[v_i];
      insert into public.options(question_id,label,option_text,position)
      values(v_question.id,v_label,trim(v_text),v_i-1)
      returning id into v_option_id;
      if v_label = v_correct then v_correct_id := v_option_id; end if;
    end loop;
    insert into public.question_keys(question_id,correct_option_id) values(v_question.id,v_correct_id);
    update public.questions set status = 'published' where id = v_question.id;
    v_count := v_count + 1;
  end loop;

  update public.import_batches set ok_rows = v_count, status = 'committed' where id = v_batch.id;
  return jsonb_build_object('batch_id',v_batch.id,'imported',v_count,'status','committed');
end;
$$;

revoke all on function public.import_question_batch(uuid,text,jsonb) from public, anon;
grant execute on function public.import_question_batch(uuid,text,jsonb) to authenticated;
