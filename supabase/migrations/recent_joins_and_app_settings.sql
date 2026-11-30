-- ============================================================
-- BCAPrime — Recently Joined Peers & App Settings Schema
-- Migration: recent_joins_and_app_settings.sql
-- Backed 100% by Supabase
-- ============================================================

-- 1. App Settings Table (Key-Value configuration for global feature toggles)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default 'true'::jsonb,
  description text,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Seed default recent_joins_enabled setting
insert into public.app_settings (key, value, description)
values ('recent_joins_enabled', 'true'::jsonb, 'Global visibility master switch for Recently Joined Peers horizontal strip on Study Desk')
on conflict (key) do nothing;

-- Enable RLS on app_settings
alter table public.app_settings enable row level security;

-- App Settings RLS Policies:
-- 1. Everyone (guests & authenticated students) can read app settings
drop policy if exists "Anyone can read app settings" on public.app_settings;
create policy "Anyone can read app settings"
  on public.app_settings for select
  to anon, authenticated
  using (true);

-- 2. Only Admin (openmailon@gmail.com) can insert/update app settings
drop policy if exists "Admin can modify app settings" on public.app_settings;
create policy "Admin can modify app settings"
  on public.app_settings for all
  to authenticated
  using (
    auth.jwt() ->> 'email' = 'openmailon@gmail.com'
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  )
  with check (
    auth.jwt() ->> 'email' = 'openmailon@gmail.com'
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );


-- 2. Per-Student Visibility Control (show_in_recent_joins column on user_profiles)
do $$
begin
  if not exists (
    select 1 from information_schema.columns 
    where table_schema = 'public' 
      and table_name = 'user_profiles' 
      and column_name = 'show_in_recent_joins'
  ) then
    alter table public.user_profiles 
      add column show_in_recent_joins boolean not null default true;
  end if;
end $$;

-- Fast index for querying recently joined active peers
create index if not exists idx_user_profiles_recent_joins 
  on public.user_profiles (show_in_recent_joins, created_at desc)
  where show_in_recent_joins = true;

-- 3. Update Policy on user_profiles for Admin to update show_in_recent_joins
-- (Admins can update any profile row in user_profiles)
drop policy if exists "Admin can update all profiles" on public.user_profiles;
create policy "Admin can update all profiles"
  on public.user_profiles for update
  to authenticated
  using (
    auth.jwt() ->> 'email' = 'openmailon@gmail.com'
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or auth.uid()::text = uid
  )
  with check (
    auth.jwt() ->> 'email' = 'openmailon@gmail.com'
    or (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    or auth.uid()::text = uid
  );

-- Enable realtime broadcasting on app_settings and user_profiles if publication exists
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.app_settings;
    exception when others then
      -- table already in publication
    end;
  end if;
end $$;
