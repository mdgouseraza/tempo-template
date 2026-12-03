-- ============================================================================
-- PIXEL CRAFT 2.0 — 0001 SCHEMA
-- Tables, constraints, indexes. FK ordering resolves the circular dependency:
--   media_assets <-> people / champion_teams
-- Strategy: create media_assets WITHOUT person_id/team_id FK constraints,
-- create all referencing tables, then ALTER TABLE to add the FKs.
-- Requires Supabase (auth schema, auth.users, anon/authenticated roles).
-- ============================================================================

begin;

-- ── ADMIN PROFILES ──────────────────────────────────────────────────────────
-- Rows are created MANUALLY only (SQL editor / dashboard). No insert policy
-- exists for anon/authenticated, so self-service admin creation is impossible.
create table if not exists public.admin_profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at   timestamptz not null default now()
);

-- ── MEDIA ASSETS ────────────────────────────────────────────────────────────
-- person_id / team_id FK constraints are added in section "LATE FOREIGN KEYS"
-- at the bottom, after people and champion_teams exist.
create table if not exists public.media_assets (
  id           uuid primary key default gen_random_uuid(),
  storage_path text not null unique,          -- '{category}/{uuid}.{ext}'
  filename     text,
  mime_type    text,
  width        int,
  height       int,
  size_bytes   bigint,
  section_tag  text,                          -- 's3a','s3b','s4','s5','s11',...
  alt_text     text,
  person_id    uuid,                          -- FK added later
  team_id      uuid,                          -- FK added later
  is_published boolean not null default false,
  uploaded_by  uuid references public.admin_profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists media_assets_person_idx on public.media_assets (person_id);
create index if not exists media_assets_team_idx   on public.media_assets (team_id);

-- ── PEOPLE ──────────────────────────────────────────────────────────────────
create table if not exists public.people (
  id             uuid primary key default gen_random_uuid(),
  category       text not null check (category in
                   ('hod','faculty','student','volunteer')),
  name           text not null,
  role_label     text,                        -- "Faculty Coordinator", "Head – ..."
  subtitle       text,                        -- "GM University, Davangere..."
  detail         text,                        -- card sub-line "5th Semester · BS"
  sort_order     int  not null,
  image_asset_id uuid references public.media_assets(id) on delete set null,
  is_published   boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists people_category_order_idx
  on public.people (category, sort_order) where is_published;

-- ── EVENT ROUNDS — exactly four fixed stages ────────────────────────────────
create table if not exists public.event_rounds (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug in
                 ('round_01','round_02','break','surprise_round')),
  title        text not null,
  status       text not null default 'upcoming'
               check (status in ('upcoming','active','completed')),
  announcement text,
  sort_order   int not null unique check (sort_order between 1 and 4),
  is_published boolean not null default false,
  updated_at   timestamptz not null default now()
);
-- At most ONE row may be 'active' — DB-level guarantee, independent of UI.
create unique index if not exists event_rounds_single_active
  on public.event_rounds ((1)) where status = 'active';

-- ── PROBLEM STATEMENT — public settings + protected content ─────────────────
create table if not exists public.problem_statement_settings (
  id            int primary key default 1 check (id = 1),  -- singleton
  heading       text not null,
  introduction  text,
  is_unlocked   boolean not null default false,             -- LOCKED default
  is_published  boolean not null default false,
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.admin_profiles(id) on delete set null
);

create table if not exists public.problem_statement_content (
  id          int primary key default 1 check (id = 1),     -- singleton
  content     text not null,              -- hidden problem statement (~4 lines)
  guidance    text,                       -- optional guidance panel text
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.admin_profiles(id) on delete set null
);
-- NOTE: no is_published here. Public readability is gated entirely by
-- settings.is_published AND settings.is_unlocked via public_problem_content().

-- ── EVENT TIMER — singleton, no is_published (public read) ──────────────────
create table if not exists public.event_timer (
  id               int primary key default 1 check (id = 1),  -- singleton
  state            text not null default 'idle'
                   check (state in ('idle','running','paused','finished')),
  target_end       timestamptz,             -- authoritative end instant (server clock)
  duration_seconds int,
  updated_at       timestamptz not null default now(),
  updated_by       uuid references public.admin_profiles(id) on delete set null
);

-- ── CHAMPION TEAMS / MEMBERS ────────────────────────────────────────────────
create table if not exists public.champion_teams (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  rank_position  int  not null check (rank_position > 0),
  image_asset_id uuid references public.media_assets(id) on delete set null,
  sort_order     int  not null,
  is_published   boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.champion_members (
  id         uuid primary key default gen_random_uuid(),
  team_id    uuid not null references public.champion_teams(id) on delete cascade,
  name       text not null,
  sort_order int  not null
);
create index if not exists champion_members_team_idx
  on public.champion_members (team_id, sort_order);

-- ── LATE FOREIGN KEYS (resolve media_assets <-> people/teams cycle) ─────────
alter table public.media_assets
  add constraint media_assets_person_fk
  foreign key (person_id) references public.people(id) on delete set null;

alter table public.media_assets
  add constraint media_assets_team_fk
  foreign key (team_id) references public.champion_teams(id) on delete set null;

-- ── updated_at trigger ──────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'people','media_assets','event_rounds',
    'problem_statement_settings','problem_statement_content',
    'event_timer','champion_teams'
  ] loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I;
       create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

commit;
