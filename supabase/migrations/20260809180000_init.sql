-- Learn to Stay: private profiles + one journal entry per day
create extension if not exists "pgcrypto";

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text,
  created_at timestamptz not null default now(),
  constraint username_format check (
    username ~ '^[a-z0-9_]{3,24}$'
  )
);

create table public.daily_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  entry_date date not null,
  started boolean not null default false,
  completed jsonb not null default '{}'::jsonb,
  answers jsonb not null default '{}'::jsonb,
  journal_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

create index daily_entries_user_date_idx
  on public.daily_entries (user_id, entry_date desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger daily_entries_set_updated_at
before update on public.daily_entries
for each row execute function public.set_updated_at();

-- Create profile from auth metadata on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  uname text;
  dname text;
begin
  uname := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  dname := nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');

  if uname is null or uname = '' then
    uname := split_part(new.email, '@', 1);
  end if;

  uname := regexp_replace(uname, '[^a-z0-9_]', '', 'g');
  if char_length(uname) < 3 then
    uname := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, uname, coalesce(dname, uname))
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.daily_entries enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "entries_select_own"
  on public.daily_entries for select
  to authenticated
  using (auth.uid() = user_id);

create policy "entries_insert_own"
  on public.daily_entries for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "entries_update_own"
  on public.daily_entries for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "entries_delete_own"
  on public.daily_entries for delete
  to authenticated
  using (auth.uid() = user_id);
