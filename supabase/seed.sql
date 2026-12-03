-- ============================================================================
-- PIXEL CRAFT 2.0 — SEED DATA
-- Current approved content, migrated as published rows so the public site
-- shows exactly what it shows today. Draft/publish flags are TRUE because
-- this content is already live.
--
-- admin_profiles is intentionally EMPTY: the first admin is bootstrapped
-- manually (Supabase Auth user + INSERT via SQL editor).
-- media_assets is intentionally EMPTY: existing images still serve from
-- public/assets fallback paths until the admin uploads replacements to
-- Supabase Storage; people.image_asset_id stays NULL meanwhile.
-- ============================================================================

begin;

-- ── HOD (s4) ────────────────────────────────────────────────────────────────
insert into public.people
  (category, name, role_label, subtitle, sort_order, is_published) values
  ('hod', 'Shankarayya Shastri',
   'Head – B.Tech in Cloud Computing and AI, Blockchain',
   'GM University, Davangere, Karnataka', 1, true);

-- ── FACULTY COORDINATORS (s3a) — approved order preserved ──────────────────
insert into public.people
  (category, name, role_label, subtitle, detail, sort_order, is_published) values
  ('faculty', 'Bhavana H P', 'Faculty Coordinator', null, null, 1, true),
  ('faculty', 'Raksha K',     'Faculty Coordinator', null, null, 2, true);

-- ── STUDENT COORDINATORS (s3b) ──────────────────────────────────────────────
insert into public.people
  (category, name, role_label, subtitle, detail, sort_order, is_published) values
  ('student', 'Gururaj Naik L', 'Student Coordinator', 'GMU', '5th Semester · BS', 1, true),
  ('student', 'Mohammed Atiq',  'Student Coordinator', 'GMU', null,               2, true);

-- ── VOLUNTEERS (s5) — 12 placeholder records matching current tiles ─────────
insert into public.people (category, name, role_label, detail, sort_order, is_published)
select 'volunteer',
       'VOLUNTEER ' || lpad(g::text, 2, '0'),
       'Volunteer',
       'Volunteer profile — name and role to be announced.',
       g, true
from generate_series(1, 12) as g;

-- ── EVENT JOURNEY — four fixed stages ───────────────────────────────────────
-- Seeded: ROUND 01 active, rest upcoming. Admin changes via dashboard.
insert into public.event_rounds (slug, title, status, sort_order, is_published) values
  ('round_01',      'ROUND 01',      'active',   1, true),
  ('round_02',      'ROUND 02',      'upcoming', 2, true),
  ('break',         'BREAK',         'upcoming', 3, true),
  ('surprise_round','SURPRISE ROUND','upcoming', 4, true);

-- ── TIMER — idle until admin configures ─────────────────────────────────────
insert into public.event_timer (id, state) values (1, 'idle')
on conflict (id) do nothing;

-- ── PROBLEM STATEMENT — LOCKED by default, heading/intro published ──────────
insert into public.problem_statement_settings
  (id, heading, introduction, is_unlocked, is_published) values
  (1, 'DECODE THE PROBLEM',
      'Drag right → left · Reveal the guidance hidden beneath',
      false, true)
on conflict (id) do nothing;

insert into public.problem_statement_content (id, content, guidance) values
  (1,
   '[Problem statement description — to be supplied by the organisers.]',
   '[Guidance content — to be supplied by the organisers.]')
on conflict (id) do nothing;

-- ── CHAMPIONS — none yet; admin creates teams when results exist ────────────

commit;
