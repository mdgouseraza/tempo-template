-- ============================================================================
-- PIXEL CRAFT 2.0 — 0002 FUNCTIONS
-- Security helpers and RPCs. All security-definer functions use a FIXED EMPTY
-- search_path and fully-qualified names (Supabase best practice — prevents
-- search_path hijacking).
-- ============================================================================

begin;

-- ── is_admin() ──────────────────────────────────────────────────────────────
-- SECURITY DEFINER: runs as the function owner (postgres), which bypasses RLS
-- on admin_profiles — so policies calling is_admin() do NOT recurse into
-- admin_profiles RLS. Only rows manually inserted into admin_profiles grant
-- admin; there is no self-service path.
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_profiles ap
    where ap.id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ── public_problem_content() ────────────────────────────────────────────────
-- The ONLY public read path for the hidden problem statement.
-- Returns NULL unless BOTH is_published AND is_unlocked are true.
-- Locked/unpublished → NULL for EVERYONE (anon, authenticated non-admin,
-- even admin via this function — admins read the table directly instead).
create or replace function public.public_problem_content()
returns table (content text, guidance text)
language sql
security definer
stable
set search_path = ''
as $$
  select c.content, c.guidance
  from public.problem_statement_settings s
  join public.problem_statement_content c on c.id = s.id
  where s.id = 1
    and s.is_published = true
    and s.is_unlocked   = true
  limit 1;
$$;

revoke all on function public.public_problem_content() from public;
grant execute on function public.public_problem_content() to anon, authenticated;

-- ── set_active_round() ──────────────────────────────────────────────────────
-- Transactional (functions are atomic): demotes current active → upcoming,
-- promotes target → active. Other statuses are left exactly as the admin set
-- them (no forced completion). Admin-only; slug whitelist enforced.
create or replace function public.set_active_round(p_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_slug not in ('round_01','round_02','break','surprise_round') then
    raise exception 'invalid round slug: %', p_slug using errcode = '22023';
  end if;
  update public.event_rounds
     set status = 'upcoming'
   where status = 'active' and slug <> p_slug;
  update public.event_rounds
     set status = 'active'
   where slug = p_slug;
end;
$$;

revoke all on function public.set_active_round(text) from public;
grant execute on function public.set_active_round(text) to authenticated;

-- ── Timer RPCs — all math on the DATABASE clock (now()) ─────────────────────
-- remaining is always recomputed server-side from target_end, so pause/resume
-- converge regardless of client clock drift.

create or replace function public.timer_start(p_seconds int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_seconds is null or p_seconds <= 0 then
    raise exception 'duration must be positive' using errcode = '22023';
  end if;
  update public.event_timer
     set state = 'running',
         duration_seconds = p_seconds,
         target_end = now() + make_interval(secs => p_seconds)
   where id = 1;
end;
$$;

create or replace function public.timer_start_at(p_target timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_target is null or p_target <= now() then
    raise exception 'target must be in the future' using errcode = '22023';
  end if;
  update public.event_timer
     set state = 'running',
         target_end = p_target,
         duration_seconds = extract(epoch from (p_target - now()))::int
   where id = 1;
end;
$$;

create or replace function public.timer_pause()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_remaining interval;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select greatest(target_end - now(), interval '0')
    into v_remaining
    from public.event_timer where id = 1 and state = 'running';
  if not found then
    raise exception 'timer is not running' using errcode = 'P0001';
  end if;
  update public.event_timer
     set state = 'paused',
         target_end = now() + v_remaining   -- freeze: resume continues to same end
   where id = 1;
end;
$$;

create or replace function public.timer_resume()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.event_timer
     set state = 'running'
   where id = 1 and state = 'paused' and target_end is not null;
  if not found then
    raise exception 'timer is not paused' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.timer_reset()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.event_timer
     set state = 'idle', target_end = null, duration_seconds = null
   where id = 1;
end;
$$;

-- Public helper: lets clients learn the DB clock for offset correction.
create or replace function public.server_now()
returns timestamptz
language sql
security definer
stable
set search_path = ''
as $$ select now(); $$;

revoke all on function public.timer_start(int)       from public;
revoke all on function public.timer_start_at(timestamptz) from public;
revoke all on function public.timer_pause()          from public;
revoke all on function public.timer_resume()         from public;
revoke all on function public.timer_reset()          from public;
grant execute on function public.timer_start(int)       to authenticated;
grant execute on function public.timer_start_at(timestamptz) to authenticated;
grant execute on function public.timer_pause()          to authenticated;
grant execute on function public.timer_resume()         to authenticated;
grant execute on function public.timer_reset()          to authenticated;
revoke all on function public.server_now() from public;
grant execute on function public.server_now() to anon, authenticated;

commit;
