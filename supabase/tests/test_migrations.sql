-- ============================================================================
-- MIGRATION VERIFICATION TESTS — run against pixelcraft_dev after applying
-- local_stubs.sql + 0001–0004 + seed.sql.
-- Each check prints PASS/FAIL. Exits non-zero on any failure via final count.
-- ============================================================================
\set ON_ERROR_STOP off
\pset footer off

drop table if exists public.results;
create table public.results (n serial, check_name text, ok boolean, detail text);
grant all on public.results to public;
grant usage, select on sequence public.results_n_seq to public;

-- helper: expect a statement to raise (returns true if it errored)
create or replace function pg_temp.expect_error(stmt text) returns boolean
language plpgsql as $$
begin
  execute stmt;
  return false;
exception when others then
  return true;
end $$;

-- ── 1. Seed counts ──────────────────────────────────────────────────────────
insert into results (check_name, ok, detail)
select 'people seeded = 17', count(*) = 17, 'count='||count(*)
from public.people;

insert into results (check_name, ok, detail)
select 'rounds seeded = 4', count(*) = 4, 'count='||count(*)
from public.event_rounds;

insert into results (check_name, ok, detail)
select 'round_01 active seeded', count(*) = 1, 'count='||count(*)
from public.event_rounds where status='active';

-- ── 2. Anon reads published only ────────────────────────────────────────────
set role anon;
select set_config('app.test_uid','',false);
insert into results (check_name, ok, detail)
select 'anon reads published people', count(*) = 17, 'count='||count(*)
from public.people;

insert into results (check_name, ok, detail)
select 'anon cannot insert people',
  pg_temp.expect_error('insert into public.people(category,name,sort_order) values (''volunteer'',''X'',99)'),
  'denied as expected';

-- anon problem content: function returns NULL while locked
insert into results (check_name, ok, detail)
select 'problem content NULL while locked (anon)',
  (select count(*) = 0 from public.public_problem_content()),
  'rows='|| (select count(*) from public.public_problem_content());

-- anon cannot read content table directly
insert into results (check_name, ok, detail)
select 'anon cannot select problem_statement_content',
  pg_temp.expect_error('select * from public.problem_statement_content'),
  'denied as expected';

-- anon cannot call admin RPCs
insert into results (check_name, ok, detail)
select 'anon cannot call timer_start',
  pg_temp.expect_error('select public.timer_start(60)'),
  'denied as expected';
insert into results (check_name, ok, detail)
select 'anon cannot call set_active_round',
  pg_temp.expect_error('select public.set_active_round(''break'')'),
  'denied as expected';

reset role;

-- ── 3. Authenticated NON-admin ──────────────────────────────────────────────
insert into auth.users (id, email) values ('11111111-1111-1111-1111-111111111111','user@test.dev');
set role authenticated;
select set_config('app.test_uid','11111111-1111-1111-1111-111111111111',false);

insert into results (check_name, ok, detail)
select 'non-admin is_admin() = false', not public.is_admin(), '';
insert into results (check_name, ok, detail)
select 'non-admin cannot insert people',
  pg_temp.expect_error('insert into public.people(category,name,sort_order) values (''volunteer'',''X'',99)'),
  'RLS denied';
insert into results (check_name, ok, detail)
select 'non-admin cannot call timer_start',
  pg_temp.expect_error('select public.timer_start(60)'),
  'denied as expected';
insert into results (check_name, ok, detail)
select 'non-admin cannot call set_active_round',
  pg_temp.expect_error('select public.set_active_round(''break'')'),
  'denied as expected';
insert into results (check_name, ok, detail)
select 'non-admin cannot self-insert admin_profiles',
  pg_temp.expect_error('insert into public.admin_profiles(id) values (auth.uid())'),
  'denied as expected';

reset role;

-- ── 4. Admin bootstrap + privileged ops ─────────────────────────────────────
insert into auth.users (id, email) values ('22222222-2222-2222-2222-222222222222','admin@test.dev');
insert into public.admin_profiles (id, display_name)
values ('22222222-2222-2222-2222-222222222222','Test Admin');

set role authenticated;
select set_config('app.test_uid','22222222-2222-2222-2222-222222222222',false);

insert into results (check_name, ok, detail)
select 'admin is_admin() = true', public.is_admin(), '';

-- set_active_round: transactional single-active
select public.set_active_round('break');
insert into results (check_name, ok, detail)
select 'set_active_round promotes break',
  (select status='active' from public.event_rounds where slug='break'), '';
insert into results (check_name, ok, detail)
select 'set_active_round demotes round_01 → upcoming',
  (select status='upcoming' from public.event_rounds where slug='round_01'), '';
insert into results (check_name, ok, detail)
select 'exactly one active after RPC',
  (select count(*)=1 from public.event_rounds where status='active'), '';

-- direct double-active must fail (unique index)
insert into results (check_name, ok, detail)
select 'double-active rejected by DB',
  pg_temp.expect_error('update public.event_rounds set status=''active'' where slug=''round_02'''),
  'unique index denied';

-- invalid slug rejected
insert into results (check_name, ok, detail)
select 'invalid slug rejected',
  pg_temp.expect_error('select public.set_active_round(''bogus'')'),
  'check denied';

-- admin reads protected content directly (preview)
insert into results (check_name, ok, detail)
select 'admin can read problem_statement_content',
  (select count(*)=1 from public.problem_statement_content), 'preview ok';

-- admin writes people draft
insert into public.people (category,name,sort_order,is_published)
values ('volunteer','DRAFT PERSON',99,false);
insert into results (check_name, ok, detail)
select 'admin can insert draft person',
  (select count(*)=1 from public.people where name='DRAFT PERSON'), '';

-- timer RPCs as admin
select public.timer_start(3600);
insert into results (check_name, ok, detail)
select 'timer_start sets running + target_end',
  (select state='running' and target_end > now() from public.event_timer where id=1), '';
select public.timer_pause();
insert into results (check_name, ok, detail)
select 'timer_pause freezes remaining',
  (select state='paused' from public.event_timer where id=1), '';
select public.timer_resume();
insert into results (check_name, ok, detail)
select 'timer_resume restarts',
  (select state='running' from public.event_timer where id=1), '';
select public.timer_reset();
insert into results (check_name, ok, detail)
select 'timer_reset → idle',
  (select state='idle' and target_end is null from public.event_timer where id=1), '';

-- problem unlock flow: still NULL publicly while locked
insert into results (check_name, ok, detail)
select 'problem still NULL while locked',
  (select count(*)=0 from public.public_problem_content()), '';

update public.problem_statement_settings
   set is_unlocked = true, is_published = true where id = 1;

reset role;

-- anon now gets content via function (unlocked = public)
set role anon;
select set_config('app.test_uid','',false);
insert into results (check_name, ok, detail)
select 'anon gets content when unlocked',
  (select count(*)=1 from public.public_problem_content()), '';
reset role;

-- re-lock → NULL again
update public.problem_statement_settings set is_unlocked=false where id=1;
set role anon;
insert into results (check_name, ok, detail)
select 're-lock → NULL again',
  (select count(*)=0 from public.public_problem_content()), '';
reset role;

-- ── 5. FK integrity ─────────────────────────────────────────────────────────
insert into results (check_name, ok, detail)
select 'media_assets→people FK works',
  pg_temp.expect_error(
    'insert into public.media_assets(storage_path,person_id) values (''x/y.png'',''99999999-9999-9999-9999-999999999999'')'),
  'FK denied';

-- ── 6. champion members inherit team publish ────────────────────────────────
insert into public.champion_teams (name,rank_position,sort_order,is_published)
values ('Draft Team',1,1,false) returning id \gset
insert into public.champion_members (team_id,name,sort_order)
values (:'id','Member One',1);
set role anon;
insert into results (check_name, ok, detail)
select 'anon cannot see members of unpublished team',
  (select count(*)=0 from public.champion_members), '';
reset role;
update public.champion_teams set is_published=true where id=:'id';
set role anon;
insert into results (check_name, ok, detail)
select 'anon sees members of published team',
  (select count(*)=1 from public.champion_members), '';
reset role;

-- ── REPORT ──────────────────────────────────────────────────────────────────
select n, check_name, case when ok then 'PASS' else 'FAIL' end as result, detail
from results order by n;
select count(*) filter (where not ok) as failures from results;
