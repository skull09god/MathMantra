-- Support interactive Google Meet sessions alongside optional YouTube broadcasts.
alter table public.live_sessions
  alter column youtube_id drop not null;

alter table public.live_sessions
  drop constraint if exists live_sessions_youtube_id_check;

alter table public.live_sessions
  add constraint live_sessions_youtube_id_valid
  check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');

alter table public.live_sessions
  add column if not exists google_meet_url text;

alter table public.live_sessions
  add constraint live_sessions_google_meet_url_valid
  check (
    google_meet_url is null
    or google_meet_url ~ '^https://(meet\.google\.com|www\.meet\.google\.com)/[A-Za-z0-9-]+([?#].*)?$'
  );

create index if not exists live_sessions_upcoming_idx
  on public.live_sessions (scheduled_at)
  where status in ('scheduled', 'live');

-- Allow importers to record final batch counts after a successful or partial import.
create policy import_batches_update on public.import_batches for update to authenticated
  using (uploaded_by = auth.uid() or public.is_admin())
  with check (uploaded_by = auth.uid() or public.is_admin());
grant update on public.import_batches to authenticated;
