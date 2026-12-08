create or replace function public.log_activity_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb := to_jsonb(old);
  v_action text;
  v_entity text := tg_table_name;
  v_entity_id uuid;
  v_metadata jsonb := '{}'::jsonb;
begin
  v_entity_id := nullif(v_new->>'id', '')::uuid;
  case tg_table_name
    when 'courses' then
      if tg_op = 'INSERT' then v_action := 'course_created';
      elsif v_old->>'status' is distinct from v_new->>'status' then v_action := 'course_status_changed'; end if;
      v_metadata := jsonb_build_object('title', v_new->>'title', 'status', v_new->>'status');
    when 'enrollments' then
      if tg_op = 'INSERT' then v_action := 'student_enrolled';
      elsif v_old->>'status' is distinct from v_new->>'status' then v_action := 'enrollment_status_changed'; end if;
      v_metadata := jsonb_build_object('user_id', v_new->>'user_id', 'course_id', v_new->>'course_id', 'status', v_new->>'status');
    when 'questions' then
      if tg_op = 'INSERT' and v_new->>'status' = 'published' then v_action := 'question_published';
      elsif v_old->>'status' is distinct from v_new->>'status' and v_new->>'status' = 'published' then v_action := 'question_published'; end if;
      v_metadata := jsonb_build_object('topic_id', v_new->>'topic_id', 'difficulty', v_new->>'difficulty');
    when 'tests' then
      if tg_op = 'INSERT' and v_new->>'status' = 'published' then v_action := 'test_published';
      elsif v_old->>'status' is distinct from v_new->>'status' and v_new->>'status' = 'published' then v_action := 'test_published'; end if;
      v_metadata := jsonb_build_object('title', v_new->>'title', 'course_id', v_new->>'course_id');
    when 'videos' then
      if tg_op = 'INSERT' then v_action := 'lesson_created';
      elsif v_old->>'status' is distinct from v_new->>'status' then v_action := 'lesson_status_changed'; end if;
      v_metadata := jsonb_build_object('title', v_new->>'title', 'topic_id', v_new->>'topic_id', 'status', v_new->>'status');
    when 'live_sessions' then
      if tg_op = 'INSERT' then v_action := 'live_session_scheduled';
      elsif v_old->>'status' is distinct from v_new->>'status' then v_action := 'live_session_status_changed'; end if;
      v_metadata := jsonb_build_object('title', v_new->>'title', 'topic_id', v_new->>'topic_id', 'status', v_new->>'status');
    when 'resources' then
      if tg_op = 'INSERT' then v_action := 'resource_uploaded';
      elsif v_old->>'status' is distinct from v_new->>'status' then v_action := 'resource_status_changed'; end if;
      v_metadata := jsonb_build_object('title', v_new->>'title', 'topic_id', v_new->>'topic_id', 'status', v_new->>'status');
    when 'announcements' then
      if tg_op = 'INSERT' then v_action := 'announcement_published'; end if;
      v_metadata := jsonb_build_object('title', v_new->>'title', 'course_id', v_new->>'course_id');
    else
      v_action := null;
  end case;
  if v_action is not null then
    insert into public.activity_log(actor_id, action, entity, entity_id, metadata)
    values (auth.uid(), v_action, v_entity, v_entity_id, v_metadata);
  end if;
  return new;
end;
$$;

revoke all on function public.log_activity_event() from public, anon, authenticated;

create trigger courses_activity_log after insert or update on public.courses
  for each row execute function public.log_activity_event();
create trigger enrollments_activity_log after insert or update on public.enrollments
  for each row execute function public.log_activity_event();
create trigger questions_activity_log after insert or update on public.questions
  for each row execute function public.log_activity_event();
create trigger tests_activity_log after insert or update on public.tests
  for each row execute function public.log_activity_event();
create trigger videos_activity_log after insert or update on public.videos
  for each row execute function public.log_activity_event();
create trigger live_sessions_activity_log after insert or update on public.live_sessions
  for each row execute function public.log_activity_event();
create trigger resources_activity_log after insert or update on public.resources
  for each row execute function public.log_activity_event();
create trigger announcements_activity_log after insert or update on public.announcements
  for each row execute function public.log_activity_event();
