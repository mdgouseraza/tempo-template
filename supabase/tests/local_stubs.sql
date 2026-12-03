-- ============================================================================
-- LOCAL TEST STUBS — plain PostgreSQL only.
-- Emulates the Supabase-provided objects the migrations depend on:
--   roles anon/authenticated/service_role
--   auth schema + auth.users + auth.uid()
--   storage schema + storage.buckets + storage.objects + storage.foldername()
--   supabase_realtime publication
-- DO NOT apply to a real Supabase project — everything here already exists.
-- auth.uid() reads the app.test_uid GUC so tests can impersonate users:
--   select set_config('app.test_uid', '<uuid>', false);
-- ============================================================================

-- roles (no IF NOT EXISTS for roles in PG16 → guarded DO block)
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon')          then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname='service_role')  then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
create schema if not exists storage;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  created_at timestamptz default now()
);

-- auth.uid() stub: returns the test uid, NULL when unset (≈ anonymous)
create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('app.test_uid', true), '')::uuid
$$;

-- minimal storage schema emulation
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text,
  owner uuid,
  created_at timestamptz default now()
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text)
returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1]
$$;

-- realtime publication stub
drop publication if exists supabase_realtime;
create publication supabase_realtime;
