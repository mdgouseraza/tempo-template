-- ============================================================================
-- PIXEL CRAFT 2.0 — 0003 RLS POLICIES
-- Row Level Security on every table. Pattern:
--   public  → SELECT only is_published rows (or public-safe data)
--   admin   → full access, gated by public.is_admin() (no recursion:
--             is_admin is security-definer and bypasses admin_profiles RLS)
-- NOTE: Supabase grants table privileges to anon/authenticated by default;
-- explicit grants below make the requirement self-documenting.
-- ============================================================================

begin;

-- ── admin_profiles ──────────────────────────────────────────────────────────
alter table public.admin_profiles enable row level security;
-- NO insert/update/delete policy → nobody can self-register as admin.
-- Admins may read their own row only.
create policy admin_profiles_select_own
  on public.admin_profiles for select to authenticated
  using (id = auth.uid());
grant select on public.admin_profiles to authenticated;

-- ── people ──────────────────────────────────────────────────────────────────
alter table public.people enable row level security;
create policy people_public_read
  on public.people for select to anon, authenticated
  using (is_published = true);
create policy people_admin_all
  on public.people for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.people to authenticated;
grant select on public.people to anon;

-- ── media_assets ────────────────────────────────────────────────────────────
alter table public.media_assets enable row level security;
create policy media_public_read
  on public.media_assets for select to anon, authenticated
  using (is_published = true);
create policy media_admin_all
  on public.media_assets for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.media_assets to authenticated;
grant select on public.media_assets to anon;

-- ── event_rounds ────────────────────────────────────────────────────────────
alter table public.event_rounds enable row level security;
create policy rounds_public_read
  on public.event_rounds for select to anon, authenticated
  using (is_published = true);
create policy rounds_admin_all
  on public.event_rounds for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.event_rounds to authenticated;
grant select on public.event_rounds to anon;

-- ── problem_statement_settings ─────────────────────────────────────────────
alter table public.problem_statement_settings enable row level security;
create policy ps_settings_public_read
  on public.problem_statement_settings for select to anon, authenticated
  using (is_published = true);
create policy ps_settings_admin_all
  on public.problem_statement_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.problem_statement_settings to authenticated;
grant select on public.problem_statement_settings to anon;

-- ── problem_statement_content — NO public read policy at all ───────────────
-- The hidden problem statement is readable ONLY by admins (direct table read
-- for preview) or via public_problem_content() when unlocked+published.
alter table public.problem_statement_content enable row level security;
create policy ps_content_admin_all
  on public.problem_statement_content for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.problem_statement_content to authenticated;
-- deliberately NO grant to anon.

-- ── event_timer — public read, admin write ─────────────────────────────────
alter table public.event_timer enable row level security;
create policy timer_public_read
  on public.event_timer for select to anon, authenticated
  using (true);
create policy timer_admin_all
  on public.event_timer for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.event_timer to authenticated;
grant select on public.event_timer to anon;

-- ── champion_teams ──────────────────────────────────────────────────────────
alter table public.champion_teams enable row level security;
create policy teams_public_read
  on public.champion_teams for select to anon, authenticated
  using (is_published = true);
create policy teams_admin_all
  on public.champion_teams for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.champion_teams to authenticated;
grant select on public.champion_teams to anon;

-- ── champion_members — inherits team publish state ─────────────────────────
alter table public.champion_members enable row level security;
create policy members_public_read
  on public.champion_members for select to anon, authenticated
  using (exists (
    select 1 from public.champion_teams t
    where t.id = champion_members.team_id and t.is_published = true
  ));
create policy members_admin_all
  on public.champion_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.champion_members to authenticated;
grant select on public.champion_members to anon;

commit;
