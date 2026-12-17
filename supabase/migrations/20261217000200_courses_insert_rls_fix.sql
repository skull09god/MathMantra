-- Allow active teachers and admins to create courses.
drop policy if exists courses_insert_teacher on public.courses;
drop policy if exists courses_insert_manager on public.courses;

create policy courses_insert_manager
on public.courses
for insert
to authenticated
with check (
  created_by = auth.uid()
  AND (
    public.is_admin()
    OR public.current_app_role() = 'teacher'::public.app_role
  )
);
