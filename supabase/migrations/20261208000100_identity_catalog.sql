-- MathMantra Phase 1: identity, role model and course catalog.
create extension if not exists pgcrypto;

create type public.app_role as enum ('student', 'teacher', 'admin');
create type public.publish_status as enum ('draft', 'published', 'archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role public.app_role not null default 'student',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  constraint profiles_full_name_length check (char_length(full_name) <= 120)
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  exam_family text not null,
  description text not null default '',
  status public.publish_status not null default 'draft',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_title_length check (char_length(title) between 2 and 160),
  constraint courses_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  slug text not null,
  description text not null default '',
  position integer not null default 0,
  status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  unique (course_id, slug),
  constraint subjects_title_length check (char_length(title) between 2 and 120)
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null,
  slug text not null,
  description text not null default '',
  position integer not null default 0,
  status public.publish_status not null default 'draft',
  created_at timestamptz not null default now(),
  unique (subject_id, slug),
  constraint topics_title_length check (char_length(title) between 2 and 160)
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'suspended', 'completed')),
  enrolled_at timestamptz not null default now(),
  unique (user_id, course_id)
);

create table public.activity_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index courses_status_created_idx on public.courses(status, created_at desc);
create index subjects_course_position_idx on public.subjects(course_id, position);
create index topics_subject_position_idx on public.topics(subject_id, position);
create index enrollments_user_idx on public.enrollments(user_id, status);
create index enrollments_course_idx on public.enrollments(course_id, status);
create index activity_log_created_idx on public.activity_log(created_at desc);

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role from public.profiles where id = auth.uid() and is_active = true
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.current_app_role() = 'admin'::public.app_role, false)
$$;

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
      and (c.created_by = auth.uid() or public.is_admin())
  )
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.enroll_in_course(target_course uuid)
returns public.enrollments
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare result public.enrollments;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and is_active = true) then raise exception 'Active profile required'; end if;
  if not exists (select 1 from public.courses where id = target_course and status = 'published') then
    raise exception 'Course is not available for enrollment';
  end if;
  insert into public.enrollments(user_id, course_id)
  values (auth.uid(), target_course)
  on conflict (user_id, course_id) do update set status = 'active'
  returning * into result;
  return result;
end;
$$;

create or replace function public.set_user_role(target_user uuid, new_role public.app_role)
returns void
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare previous_role public.app_role;
begin
  if not public.is_admin() then raise exception 'Administrator permission required'; end if;
  if target_user = auth.uid() and new_role <> 'admin' then
    raise exception 'Administrators cannot demote their own active account through this action';
  end if;
  select role into previous_role from public.profiles where id = target_user for update;
  if previous_role is null then raise exception 'User profile not found'; end if;
  update public.profiles set role = new_role where id = target_user;
  insert into public.activity_log(actor_id, action, entity, entity_id, metadata)
  values (auth.uid(), 'user.role_changed', 'profile', target_user,
    jsonb_build_object('from', previous_role, 'to', new_role));
end;
$$;

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.enrollments enable row level security;
alter table public.activity_log enable row level security;

create policy profiles_read_self_or_admin on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy courses_read_published_or_manager on public.courses
  for select to authenticated using (status = 'published' or created_by = auth.uid() or public.is_admin());
create policy courses_insert_teacher on public.courses
  for insert to authenticated with check (
    public.current_app_role() in ('teacher', 'admin') and created_by = auth.uid()
  );
create policy courses_update_manager on public.courses
  for update to authenticated using (created_by = auth.uid() or public.is_admin())
  with check (created_by = auth.uid() or public.is_admin());
create policy courses_delete_manager on public.courses
  for delete to authenticated using (created_by = auth.uid() or public.is_admin());

create policy subjects_read_published_or_manager on public.subjects
  for select to authenticated using (
    exists (select 1 from public.courses c where c.id = course_id and c.status = 'published')
    or public.owns_course(course_id)
  );
create policy subjects_insert_manager on public.subjects
  for insert to authenticated with check (public.owns_course(course_id));
create policy subjects_update_manager on public.subjects
  for update to authenticated using (public.owns_course(course_id))
  with check (public.owns_course(course_id));
create policy subjects_delete_manager on public.subjects
  for delete to authenticated using (public.owns_course(course_id));

create policy topics_read_published_or_manager on public.topics
  for select to authenticated using (
    exists (
      select 1 from public.subjects s join public.courses c on c.id = s.course_id
      where s.id = subject_id and s.status = 'published' and c.status = 'published'
    )
    or exists (select 1 from public.subjects s where s.id = subject_id and public.owns_course(s.course_id))
  );
create policy topics_insert_manager on public.topics
  for insert to authenticated with check (
    exists (select 1 from public.subjects s where s.id = subject_id and public.owns_course(s.course_id))
  );
create policy topics_update_manager on public.topics
  for update to authenticated using (
    exists (select 1 from public.subjects s where s.id = subject_id and public.owns_course(s.course_id))
  ) with check (
    exists (select 1 from public.subjects s where s.id = subject_id and public.owns_course(s.course_id))
  );
create policy topics_delete_manager on public.topics
  for delete to authenticated using (
    exists (select 1 from public.subjects s where s.id = subject_id and public.owns_course(s.course_id))
  );

create policy enrollments_read_self_or_manager on public.enrollments
  for select to authenticated using (user_id = auth.uid() or public.owns_course(course_id));
create policy activity_log_read_admin on public.activity_log
  for select to authenticated using (public.is_admin());

-- Do not permit clients to insert or alter role/enrollment/audit rows directly.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
revoke all on public.enrollments from anon, authenticated;
grant select on public.enrollments to authenticated;
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;

grant select, insert, update, delete on public.courses to authenticated;
grant select, insert, update, delete on public.subjects to authenticated;
grant select, insert, update, delete on public.topics to authenticated;
grant usage, select on sequence public.activity_log_id_seq to authenticated;

revoke all on function public.current_app_role() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.owns_course(uuid) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.owns_course(uuid) to authenticated;

revoke all on function public.set_user_role(uuid, public.app_role) from public;
grant execute on function public.set_user_role(uuid, public.app_role) to authenticated;
revoke all on function public.enroll_in_course(uuid) from public;
grant execute on function public.enroll_in_course(uuid) to authenticated;
