-- Progress tracking, access requests, photo proof, per-user settings.

-- Per-user preferences (custom timer durations, sound toggle, etc.)
alter table public.profiles
  add column if not exists settings jsonb not null default '{}'::jsonb;

-- Immutable record of every focus timer run. No update/delete policies on
-- purpose: sessions are a mirror of what actually happened, not editable.
create table public.timer_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  entry_date date not null,
  step_id text not null,
  planned_seconds integer not null check (planned_seconds > 0),
  actual_seconds integer not null check (actual_seconds >= 0),
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create index timer_sessions_user_date_idx
  on public.timer_sessions (user_id, entry_date desc);

alter table public.timer_sessions enable row level security;

create policy "sessions_select_own"
  on public.timer_sessions for select
  to authenticated
  using (auth.uid() = user_id);

create policy "sessions_insert_own"
  on public.timer_sessions for insert
  to authenticated
  with check (auth.uid() = user_id);

-- People asking to join. Insert-only for the public; only the service role
-- (dashboard) can read, so requesters cannot see each other.
create table public.access_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  contact text not null check (char_length(contact) between 3 and 160),
  reason text not null check (char_length(reason) between 10 and 1000),
  created_at timestamptz not null default now()
);

alter table public.access_requests enable row level security;

create policy "access_requests_insert_public"
  on public.access_requests for insert
  to anon, authenticated
  with check (true);

-- Photo proof attached to a day (array of {path, step_id, caption, taken_at}).
alter table public.daily_entries
  add column if not exists photos jsonb not null default '[]'::jsonb;

-- Private storage bucket for proof photos, one folder per user id.
insert into storage.buckets (id, name, public)
values ('proofs', 'proofs', false)
on conflict (id) do nothing;

create policy "proofs_read_own"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "proofs_insert_own"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "proofs_delete_own"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'proofs' and (storage.foldername(name))[1] = auth.uid()::text);
