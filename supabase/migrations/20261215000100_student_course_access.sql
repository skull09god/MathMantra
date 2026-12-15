-- Enforce the student/teacher/admin boundary in the database as well as the UI.
-- Older rows may have a student UUID in courses.created_by; ownership alone must
-- never grant a student authoring or management privileges.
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

-- Students only see published catalog entries. Teachers who own a course and
-- administrators retain access to drafts for authoring and moderation.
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

-- A published course must not expose its draft subjects to enrolled students.
drop policy if exists subjects_read_published_or_manager on public.subjects;
create policy subjects_read_published_or_manager on public.subjects
  for select to authenticated using (
    (status = 'published' and exists (
      select 1 from public.courses c
      join public.enrollments e on e.course_id = c.id
      where c.id = subjects.course_id and c.status = 'published'
        and e.user_id = auth.uid() and e.status = 'active'
    ))
    or public.owns_course(subjects.course_id)
  );
