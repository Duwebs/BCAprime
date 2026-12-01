-- Add logo_url column to custom_colleges for Admin-added college logos
alter table public.custom_colleges
  add column if not exists logo_url text;
