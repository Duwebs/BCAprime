-- ============================================================
-- BCAPrime — Student Telemetry & Admin Observability Schema
-- Migration: supabase-student-telemetry.sql
-- Backed 100% by Supabase
-- ============================================================

-- 1. Create table for granular student telemetry & event logs
create table if not exists public.student_telemetry (
  id bigint generated always as identity primary key,
  user_id text,                                    -- nullable for guest students
  user_email text default '',
  user_name text default '',
  event_type text not null,                        -- e.g. material_upload, subject_add, primecode_run, search_zero_results, pdf_opened, app_runtime_error
  status text not null check (status in ('attempt', 'success', 'failed')),
  error_message text,                              -- nullable, recorded on failures
  metadata jsonb not null default '{}'::jsonb,     -- additional context (e.g. language, query, duration_ms, file_size)
  is_pwa_installed boolean not null default false, -- whether app is installed as PWA on student device
  device_type text not null default 'mobile',      -- mobile | tablet | desktop
  created_at timestamptz not null default now()
);

-- Fast lookup indexes
create index if not exists idx_student_telemetry_created on public.student_telemetry (created_at desc);
create index if not exists idx_student_telemetry_event_type on public.student_telemetry (event_type);
create index if not exists idx_student_telemetry_status on public.student_telemetry (status);
create index if not exists idx_student_telemetry_user on public.student_telemetry (user_id);
create index if not exists idx_student_telemetry_failed on public.student_telemetry (status, created_at desc) where status = 'failed';
create index if not exists idx_student_telemetry_zero_search on public.student_telemetry (event_type, created_at desc) where event_type = 'search_zero_results';

-- Enable Row Level Security (RLS)
alter table public.student_telemetry enable row level security;

-- Policies:
-- 1. Anyone (anonymous students & authenticated users) can insert telemetry safely
drop policy if exists "Anyone can insert student telemetry" on public.student_telemetry;
create policy "Anyone can insert student telemetry"
  on public.student_telemetry for insert
  to anon, authenticated
  with check (true);

-- 2. Only Admin (openmailon@gmail.com or is_admin() role) can view telemetry logs
drop policy if exists "Only admin can select student telemetry" on public.student_telemetry;
create policy "Only admin can select student telemetry"
  on public.student_telemetry for select
  to authenticated
  using (
    public.is_admin()
    or auth.jwt() ->> 'email' = 'openmailon@gmail.com'
  );

-- 2. Add real-time auth, PWA & activity telemetry columns to user_profiles
alter table public.user_profiles add column if not exists is_pwa_installed boolean default false;
alter table public.user_profiles add column if not exists auth_state text default 'signed_out';
alter table public.user_profiles add column if not exists last_active_at timestamptz default now();

-- Per-user activity counters on user_profiles for instant dashboard rendering
alter table public.user_profiles add column if not exists uploads_attempted integer default 0;
alter table public.user_profiles add column if not exists uploads_succeeded integer default 0;
alter table public.user_profiles add column if not exists uploads_failed integer default 0;
alter table public.user_profiles add column if not exists subjects_attempted integer default 0;
alter table public.user_profiles add column if not exists subjects_succeeded integer default 0;
alter table public.user_profiles add column if not exists subjects_failed integer default 0;
alter table public.user_profiles add column if not exists primecode_runs_succeeded integer default 0;
alter table public.user_profiles add column if not exists primecode_runs_failed integer default 0;
alter table public.user_profiles add column if not exists pdfs_read integer default 0;

-- 3. Safe RPC to increment student stats non-blockingly without race conditions
create or replace function public.increment_student_telemetry(
  p_uid text,
  p_column text
)
returns void
language plpgsql
security definer
as $$
declare
  allowed_columns text[] := array[
    'uploads_attempted',
    'uploads_succeeded',
    'uploads_failed',
    'subjects_attempted',
    'subjects_succeeded',
    'subjects_failed',
    'primecode_runs_succeeded',
    'primecode_runs_failed',
    'pdfs_read'
  ];
begin
  if p_uid is null or p_uid = '' then
    return;
  end if;

  if p_column = any(allowed_columns) then
    execute format(
      'update public.user_profiles set %I = coalesce(%I, 0) + 1, last_active_at = now() where uid = %L',
      p_column, p_column, p_uid
    );
  end if;
end;
$$;

-- Grant execution to anon and authenticated users
grant execute on function public.increment_student_telemetry(text, text) to anon, authenticated;

-- 4. Register in Supabase Realtime publication
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'student_telemetry'
  ) then
    alter publication supabase_realtime add table public.student_telemetry;
  end if;
end $$;
