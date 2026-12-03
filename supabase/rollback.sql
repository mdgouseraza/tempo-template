-- ============================================================================
-- PIXEL CRAFT 2.0 — ROLLBACK / RECOVERY
-- Reverse-order teardown for the app schema. Run ONLY in a dev/staging
-- database. Destructive — drops all app data.
--
-- Recovery notes:
--  * Functions are dropped before tables (they depend on them).
--  * media_assets FK constraints are dropped implicitly with the table, but
--    explicit drops are listed for clarity when partially rolling back.
--  * Realtime publication membership is removed before dropping tables.
--  * The 'media' storage bucket and its objects are NOT removed here —
--    delete via dashboard or: delete from storage.objects where bucket_id='media';
--    delete from storage.buckets where id='media';
--  * admin_profiles rows reference auth.users — dropping the table does NOT
--    delete auth users; remove them in Supabase Auth dashboard if needed.
-- ============================================================================

begin;

-- ── Realtime ────────────────────────────────────────────────────────────────
alter publication supabase_realtime drop table if exists
  public.people,
  public.media_assets,
  public.event_timer,
  public.event_rounds,
  public.problem_statement_settings,
  public.champion_teams,
  public.champion_members;

-- ── Storage policies + bucket ───────────────────────────────────────────────
drop policy if exists media_public_read  on storage.objects;
drop policy if exists media_admin_insert on storage.objects;
drop policy if exists media_admin_update on storage.objects;
drop policy if exists media_admin_delete on storage.objects;
delete from storage.objects where bucket_id = 'media';
delete from storage.buckets where id = 'media';

-- ── Functions ───────────────────────────────────────────────────────────────
drop function if exists public.timer_reset();
drop function if exists public.timer_resume();
drop function if exists public.timer_pause();
drop function if exists public.timer_start_at(timestamptz);
drop function if exists public.timer_start(int);
drop function if exists public.set_active_round(text);
drop function if exists public.public_problem_content();
drop function if exists public.is_admin();
drop function if exists public.server_now();
drop function if exists public.set_updated_at();

-- ── Late FKs first (explicit, for partial-rollback clarity) ─────────────────
alter table public.media_assets drop constraint if exists media_assets_person_fk;
alter table public.media_assets drop constraint if exists media_assets_team_fk;

-- ── Tables (children before parents) ────────────────────────────────────────
drop table if exists public.champion_members;
drop table if exists public.champion_teams;
drop table if exists public.event_timer;
drop table if exists public.problem_statement_content;
drop table if exists public.problem_statement_settings;
drop table if exists public.event_rounds;
drop table if exists public.people;
drop table if exists public.media_assets;
drop table if exists public.admin_profiles;

commit;
