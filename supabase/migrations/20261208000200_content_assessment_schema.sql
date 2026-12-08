-- MathMantra Phase 2/3: learning content, question bank, tests and learner records.
create type public.difficulty_level as enum ('easy','medium','hard');
create type public.content_language as enum ('EN','HI');
create type public.live_session_status as enum ('scheduled','live','ended','cancelled');
create type public.test_type as enum ('full','sectional','topic','previous_year');
create type public.attempt_status as enum ('in_progress','submitted','expired');

create table public.videos (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  title text not null,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  status public.publish_status not null default 'draft',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  title text not null,
  scheduled_at timestamptz not null,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  recording_youtube_id text check (recording_youtube_id is null or recording_youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  status public.live_session_status not null default 'scheduled',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  title text not null,
  file_path text not null unique,
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  content_type text not null check (content_type = 'application/pdf'),
  status public.publish_status not null default 'draft',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid not null references public.profiles(id),
  filename text not null,
  total_rows integer not null default 0 check (total_rows between 0 and 500),
  ok_rows integer not null default 0 check (ok_rows >= 0),
  error_rows integer not null default 0 check (error_rows >= 0),
  status text not null default 'previewed' check (status in ('previewed','committed','undone')),
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  difficulty public.difficulty_level not null,
  language public.content_language not null default 'EN',
  stem text not null check (char_length(stem) between 1 and 10000),
  stem_image_path text,
  explanation text not null default '',
  marks_centi integer not null default 100 check (marks_centi between 0 and 100000),
  negative_centi integer not null default 0 check (negative_centi between 0 and 100000),
  import_batch_id uuid references public.import_batches(id) on delete set null,
  content_hash text,
  status public.publish_status not null default 'draft',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index questions_topic_hash_unique on public.questions(topic_id, content_hash) where content_hash is not null;

create table public.options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null check (label in ('A','B','C','D','E')),
  option_text text not null check (char_length(option_text) between 1 and 4000),
  image_path text,
  position smallint not null default 0,
  unique (question_id, label),
  unique (id, question_id)
);

create table public.question_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_option_id uuid not null,
  foreign key (correct_option_id, question_id) references public.options(id, question_id) on delete cascade
);

create table public.tests (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 180),
  description text not null default '',
  type public.test_type not null,
  duration_minutes integer not null check (duration_minutes between 1 and 600),
  start_at timestamptz,
  end_at timestamptz,
  max_attempts smallint not null default 1 check (max_attempts between 1 and 20),
  shuffle boolean not null default false,
  status public.publish_status not null default 'draft',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tests_window_valid check (start_at is null or end_at is null or end_at > start_at)
);

create table public.test_sections (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests(id) on delete cascade,
  name text not null,
  position integer not null default 0,
  duration_minutes integer check (duration_minutes is null or duration_minutes between 1 and 600),
  unique (test_id, position),
  unique (id, test_id)
);

create table public.test_questions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests(id) on delete cascade,
  section_id uuid not null,
  question_id uuid not null references public.questions(id) on delete restrict,
  position integer not null default 0,
  marks_override_centi integer check (marks_override_centi is null or marks_override_centi between 0 and 100000),
  negative_override_centi integer check (negative_override_centi is null or negative_override_centi between 0 and 100000),
  unique (test_id, question_id),
  unique (section_id, position),
  foreign key (section_id, test_id) references public.test_sections(id, test_id) on delete cascade
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.tests(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete cascade,
  started_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  status public.attempt_status not null default 'in_progress',
  score_centi integer not null default 0,
  correct integer not null default 0,
  wrong integer not null default 0,
  skipped integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index attempts_one_in_progress_per_user_test
  on public.attempts(user_id, test_id) where status = 'in_progress';
create index attempts_test_status_score on public.attempts(test_id, status, score_centi desc);
create index attempts_user_created on public.attempts(user_id, created_at desc);

create table public.attempt_answers (
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  selected_option_id uuid references public.options(id) on delete set null,
  marked_for_review boolean not null default false,
  time_spent_seconds integer not null default 0 check (time_spent_seconds between 0 and 86400),
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  body text not null check (char_length(body) between 1 and 5000),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index videos_topic_status on public.videos(topic_id, status);
create index live_sessions_topic_scheduled on public.live_sessions(topic_id, scheduled_at);
create index resources_topic_status on public.resources(topic_id, status);
create index questions_topic_difficulty on public.questions(topic_id, difficulty, status);
create index questions_subject on public.questions(subject_id);
create index options_question_position on public.options(question_id, position);
create index tests_course_status on public.tests(course_id, status, start_at);
create index test_sections_test_position on public.test_sections(test_id, position);
create index test_questions_test_section_position on public.test_questions(test_id, section_id, position);
create index attempt_answers_question on public.attempt_answers(question_id);
create index announcements_course_created on public.announcements(course_id, created_at desc);

create or replace function public.owns_topic(target_topic uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.topics t
    join public.subjects s on s.id = t.subject_id
    where t.id = target_topic and public.owns_course(s.course_id)
  )
$$;

create or replace function public.can_view_topic(target_topic uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$
  select public.owns_topic(target_topic) or exists (
    select 1 from public.topics t
    join public.subjects s on s.id = t.subject_id
    join public.courses c on c.id = s.course_id
    join public.enrollments e on e.course_id = c.id
    where t.id = target_topic and t.status = 'published'
      and s.status = 'published' and c.status = 'published'
      and e.user_id = auth.uid() and e.status = 'active'
  )
$$;

create or replace function public.can_manage_test(target_test uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.tests t where t.id = target_test and public.owns_course(t.course_id))
$$;

create or replace function public.owns_question(target_question uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.questions q where q.id = target_question and public.owns_topic(q.topic_id))
$$;

create or replace function public.can_view_question_image(target_question uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$
  select public.owns_question(target_question) or exists (
    select 1 from public.questions q
    join public.topics t on t.id = q.topic_id
    join public.subjects s on s.id = t.subject_id
    join public.courses c on c.id = s.course_id
    join public.enrollments e on e.course_id = c.id
    join public.test_questions tq on tq.question_id = q.id
    join public.tests te on te.id = tq.test_id
    where q.id = target_question and q.status = 'published'
      and t.status = 'published' and s.status = 'published' and c.status = 'published'
      and te.status = 'published' and e.user_id = auth.uid() and e.status = 'active'
  )
$$;

create or replace function public.enforce_created_by()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then new.created_by := auth.uid(); end if;
  else
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;

create trigger videos_created_by before insert or update on public.videos
  for each row execute function public.enforce_created_by();
create trigger live_sessions_created_by before insert or update on public.live_sessions
  for each row execute function public.enforce_created_by();
create trigger resources_created_by before insert or update on public.resources
  for each row execute function public.enforce_created_by();
create trigger questions_created_by before insert or update on public.questions
  for each row execute function public.enforce_created_by();
create trigger tests_created_by before insert or update on public.tests
  for each row execute function public.enforce_created_by();
create trigger announcements_created_by before insert or update on public.announcements
  for each row execute function public.enforce_created_by();

create or replace function public.validate_question_scope()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
declare expected_subject uuid;
begin
  select subject_id into expected_subject from public.topics where id = new.topic_id;
  if expected_subject is null or expected_subject <> new.subject_id then
    raise exception 'Question subject must match the selected topic';
  end if;
  return new;
end;
$$;
create trigger questions_validate_scope before insert or update of subject_id, topic_id on public.questions
  for each row execute function public.validate_question_scope();

create or replace function public.validate_test_question_scope()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
declare
  question_course uuid;
  test_course uuid;
  target_test uuid;
begin
  if tg_op = 'DELETE' then target_test := old.test_id; else target_test := new.test_id; end if;
  if exists (select 1 from public.tests where id = target_test and status = 'published')
    or exists (select 1 from public.attempts where test_id = target_test and status = 'in_progress') then
    raise exception 'Unpublish the test and finish active attempts before changing its question list';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  select s.course_id into question_course
    from public.questions q join public.subjects s on s.id = q.subject_id
    where q.id = new.question_id;
  select course_id into test_course from public.tests where id = new.test_id;
  if question_course is null or test_course is null or question_course <> test_course then
    raise exception 'Test questions must belong to the same course as the test';
  end if;
  return new;
end;
$$;
create trigger test_questions_validate_scope before insert or update or delete on public.test_questions
  for each row execute function public.validate_test_question_scope();

create or replace function public.validate_attempt_answer_scope()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
declare target_test uuid;
begin
  select test_id into target_test from public.attempts where id = new.attempt_id;
  if target_test is null or not exists (
    select 1 from public.test_questions where test_id = target_test and question_id = new.question_id
  ) then raise exception 'Answer question is not part of this attempt'; end if;
  if new.selected_option_id is not null and not exists (
    select 1 from public.options where id = new.selected_option_id and question_id = new.question_id
  ) then raise exception 'Selected option does not belong to this question'; end if;
  return new;
end;
$$;
create trigger attempt_answers_validate_scope before insert or update on public.attempt_answers
  for each row execute function public.validate_attempt_answer_scope();

create or replace function public.prevent_published_question_key_changes()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op <> 'INSERT' and (
    exists (select 1 from public.questions where id = old.question_id and status = 'published')
    or exists (select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id where tq.question_id = old.question_id and (t.status = 'published' or exists (select 1 from public.attempts a where a.test_id = t.id and a.status = 'in_progress')))
  ) then raise exception 'Unpublish the question and finish active attempts before changing its answer key'; end if;
  if tg_op <> 'DELETE' and (
    exists (select 1 from public.questions where id = new.question_id and status = 'published')
    or exists (select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id where tq.question_id = new.question_id and (t.status = 'published' or exists (select 1 from public.attempts a where a.test_id = t.id and a.status = 'in_progress')))
  ) then raise exception 'Unpublish the question and finish active attempts before changing its answer key'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger question_keys_immutable_when_published before insert or update or delete on public.question_keys
  for each row execute function public.prevent_published_question_key_changes();

create or replace function public.prevent_published_option_changes()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op <> 'INSERT' and (
    exists (select 1 from public.questions where id = old.question_id and status = 'published')
    or exists (select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id where tq.question_id = old.question_id and (t.status = 'published' or exists (select 1 from public.attempts a where a.test_id = t.id and a.status = 'in_progress')))
  ) then raise exception 'Unpublish the question and finish active attempts before changing its options'; end if;
  if tg_op <> 'DELETE' and (
    exists (select 1 from public.questions where id = new.question_id and status = 'published')
    or exists (select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id where tq.question_id = new.question_id and (t.status = 'published' or exists (select 1 from public.attempts a where a.test_id = t.id and a.status = 'in_progress')))
  ) then raise exception 'Unpublish the question and finish active attempts before changing its options'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger options_immutable_when_published before insert or update or delete on public.options
  for each row execute function public.prevent_published_option_changes();

create or replace function public.prevent_published_section_changes()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op <> 'INSERT' and (exists (select 1 from public.tests where id = old.test_id and status = 'published') or exists (select 1 from public.attempts where test_id = old.test_id and status = 'in_progress'))
    then raise exception 'Unpublish the test and finish active attempts before changing its sections'; end if;
  if tg_op <> 'DELETE' and (exists (select 1 from public.tests where id = new.test_id and status = 'published') or exists (select 1 from public.attempts where test_id = new.test_id and status = 'in_progress'))
    then raise exception 'Unpublish the test and finish active attempts before changing its sections'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger test_sections_immutable_when_published before insert or update or delete on public.test_sections
  for each row execute function public.prevent_published_section_changes();

create or replace function public.prevent_question_edits_during_attempts()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.test_questions tq join public.tests t on t.id = tq.test_id
    where tq.question_id = old.id and (t.status = 'published' or exists (select 1 from public.attempts a where a.test_id = t.id and a.status = 'in_progress'))
  ) then raise exception 'Question is used by a published test or an active attempt'; end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger questions_protect_active_tests before update or delete on public.questions
  for each row execute function public.prevent_question_edits_during_attempts();
create or replace function public.validate_question_publish()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
declare option_count integer;
begin
  if new.status = 'published' then
    select count(*) into option_count from public.options where question_id = new.id;
    if option_count < 2 or option_count > 5 then
      raise exception 'A published question must have between 2 and 5 options';
    end if;
    if not exists (select 1 from public.question_keys where question_id = new.id) then
      raise exception 'A published question must have a correct answer key';
    end if;
  end if;
  return new;
end;
$$;
create trigger questions_validate_publish before insert or update of status on public.questions
  for each row execute function public.validate_question_publish();

create or replace function public.validate_test_publish()
returns trigger language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.status = 'published' then
    if not exists (select 1 from public.test_sections where test_id = new.id) then
      raise exception 'A published test must contain at least one section';
    end if;
    if not exists (select 1 from public.test_questions where test_id = new.id) then
      raise exception 'A published test must contain at least one question';
    end if;
    if exists (
      select 1 from public.test_questions tq
      join public.questions q on q.id = tq.question_id
      left join public.question_keys k on k.question_id = q.id
      where tq.test_id = new.id and (q.status <> 'published' or k.question_id is null)
    ) then
      raise exception 'Every test question must be published and have an answer key';
    end if;
  end if;
  return new;
end;
$$;
create trigger tests_validate_publish before insert or update of status on public.tests
  for each row execute function public.validate_test_publish();

alter table public.videos enable row level security;
alter table public.live_sessions enable row level security;
alter table public.resources enable row level security;
alter table public.import_batches enable row level security;
alter table public.questions enable row level security;
alter table public.options enable row level security;
alter table public.question_keys enable row level security;
alter table public.tests enable row level security;
alter table public.test_sections enable row level security;
alter table public.test_questions enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.announcements enable row level security;

create policy videos_read on public.videos for select to authenticated
  using ((status = 'published' and public.can_view_topic(topic_id)) or public.owns_topic(topic_id));
create policy videos_manage on public.videos for all to authenticated
  using (public.owns_topic(topic_id)) with check (public.owns_topic(topic_id));

create policy live_sessions_read on public.live_sessions for select to authenticated
  using ((status <> 'cancelled' and public.can_view_topic(topic_id)) or public.owns_topic(topic_id));
create policy live_sessions_manage on public.live_sessions for all to authenticated
  using (public.owns_topic(topic_id)) with check (public.owns_topic(topic_id));

create policy resources_read on public.resources for select to authenticated
  using ((status = 'published' and public.can_view_topic(topic_id)) or public.owns_topic(topic_id));
create policy resources_manage on public.resources for all to authenticated
  using (public.owns_topic(topic_id)) with check (public.owns_topic(topic_id));

create policy import_batches_read on public.import_batches for select to authenticated
  using (uploaded_by = auth.uid() or public.is_admin());
create policy import_batches_insert on public.import_batches for insert to authenticated
  with check (uploaded_by = auth.uid() and public.current_app_role() in ('teacher','admin'));

create policy questions_manage on public.questions for all to authenticated
  using (public.owns_topic(topic_id)) with check (public.owns_topic(topic_id));
create policy options_manage on public.options for all to authenticated
  using (public.owns_question(question_id)) with check (public.owns_question(question_id));
create policy question_keys_manage on public.question_keys for all to authenticated
  using (public.owns_question(question_id)) with check (public.owns_question(question_id));

create policy tests_read on public.tests for select to authenticated
  using (
    (status = 'published' and exists (
      select 1 from public.enrollments e join public.courses c on c.id = e.course_id
      where e.course_id = tests.course_id and c.status = 'published'
        and e.user_id = auth.uid() and e.status = 'active'
    )) or public.owns_course(course_id)
  );
create policy tests_manage on public.tests for all to authenticated
  using (public.owns_course(course_id)) with check (public.owns_course(course_id));
create policy test_sections_manage on public.test_sections for all to authenticated
  using (public.can_manage_test(test_id)) with check (public.can_manage_test(test_id));
create policy test_questions_manage on public.test_questions for all to authenticated
  using (public.can_manage_test(test_id)) with check (public.can_manage_test(test_id));

create policy attempts_read_own_or_manager on public.attempts for select to authenticated
  using (user_id = auth.uid() or public.can_manage_test(test_id) or public.is_admin());
create policy attempt_answers_read_own_or_manager on public.attempt_answers for select to authenticated
  using (
    exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = auth.uid())
    or exists (select 1 from public.attempts a where a.id = attempt_id and public.can_manage_test(a.test_id))
    or public.is_admin()
  );

create policy announcements_read on public.announcements for select to authenticated
  using (
    public.owns_course(course_id) or exists (
      select 1 from public.enrollments e join public.courses c on c.id = e.course_id
      where e.course_id = announcements.course_id and e.user_id = auth.uid()
        and e.status = 'active' and c.status = 'published'
    )
  );
create policy announcements_manage on public.announcements for all to authenticated
  using (public.owns_course(course_id)) with check (public.owns_course(course_id));

-- Private buckets. File paths begin with the topic UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('course-resources','course-resources',false,10485760,array['application/pdf']),
  ('question-images','question-images',false,5242880,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy course_resources_read on storage.objects for select to authenticated
  using (bucket_id = 'course-resources' and public.can_view_topic((storage.foldername(name))[1]::uuid));
create policy course_resources_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'course-resources' and public.owns_topic((storage.foldername(name))[1]::uuid));
create policy course_resources_delete on storage.objects for delete to authenticated
  using (bucket_id = 'course-resources' and public.owns_topic((storage.foldername(name))[1]::uuid));

create policy question_images_read on storage.objects for select to authenticated
  using (bucket_id = 'question-images' and public.can_view_question_image((storage.foldername(name))[2]::uuid));
create policy question_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'question-images' and public.owns_topic((storage.foldername(name))[1]::uuid));
create policy question_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'question-images' and public.owns_topic((storage.foldername(name))[1]::uuid));

grant select, insert, update, delete on public.videos, public.live_sessions, public.resources to authenticated;
grant select, insert, update, delete on public.questions, public.options, public.question_keys to authenticated;
grant select, insert, update, delete on public.tests, public.test_sections, public.test_questions to authenticated;
grant select on public.import_batches, public.attempts, public.attempt_answers to authenticated;
grant select, insert on public.import_batches to authenticated;

revoke all on function public.owns_topic(uuid) from public, anon;
revoke all on function public.can_view_topic(uuid) from public, anon;
revoke all on function public.can_manage_test(uuid) from public, anon;
revoke all on function public.owns_question(uuid) from public, anon;
revoke all on function public.can_view_question_image(uuid) from public, anon;
grant execute on function public.owns_topic(uuid) to authenticated;
grant execute on function public.can_view_topic(uuid) to authenticated;
grant execute on function public.can_manage_test(uuid) to authenticated;
grant execute on function public.owns_question(uuid) to authenticated;
grant execute on function public.can_view_question_image(uuid) to authenticated;

revoke all on function public.enforce_created_by() from public, anon, authenticated;
revoke all on function public.validate_question_publish() from public, anon, authenticated;
revoke all on function public.validate_test_publish() from public, anon, authenticated;
revoke all on function public.validate_question_scope() from public, anon, authenticated;
revoke all on function public.validate_test_question_scope() from public, anon, authenticated;
revoke all on function public.validate_attempt_answer_scope() from public, anon, authenticated;
revoke all on function public.prevent_published_question_key_changes() from public, anon, authenticated;
revoke all on function public.prevent_published_option_changes() from public, anon, authenticated;
revoke all on function public.prevent_published_section_changes() from public, anon, authenticated;
revoke all on function public.prevent_question_edits_during_attempts() from public, anon, authenticated;
grant select, insert, update, delete on public.announcements to authenticated;
