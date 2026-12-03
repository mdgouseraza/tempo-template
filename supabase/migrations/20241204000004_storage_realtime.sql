-- ============================================================================
-- PIXEL CRAFT 2.0 — 0004 STORAGE + REALTIME
-- Public-read media bucket with admin-only writes, and realtime publication
-- for all content tables the public site subscribes to.
-- NOTE: storage.* and supabase_realtime publication exist only on Supabase;
-- local plain-Postgres tests stub them (see tests/local_stubs.sql).
-- ============================================================================

begin;

-- ── Storage bucket ──────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', true,
  5242880,  -- 5 MB
  array['image/png','image/jpeg','image/webp','image/avif']
)
on conflict (id) do nothing;

-- storage.objects policies: public can READ objects in the public bucket;
-- only admins can write/delete, and only inside known category folders.
-- NOTE: storage.objects is owned by supabase_storage_admin on Supabase and
-- already has RLS enabled — do NOT ALTER it; CREATE/DROP POLICY only.

drop policy if exists media_public_read on storage.objects;
create policy media_public_read
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'media');

drop policy if exists media_admin_insert on storage.objects;
create policy media_admin_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media'
    and public.is_admin()
    and (storage.foldername(name))[1] in
        ('hod','faculty','students','volunteers','teams','misc')
  );

drop policy if exists media_admin_update on storage.objects;
create policy media_admin_update
  on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());

drop policy if exists media_admin_delete on storage.objects;
create policy media_admin_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());

-- ── Realtime publication ────────────────────────────────────────────────────
-- problem_statement_content is intentionally EXCLUDED: its changes must never
-- broadcast; clients learn about unlocks via problem_statement_settings and
-- then call public_problem_content() themselves.
alter publication supabase_realtime add table
  public.people,
  public.media_assets,
  public.event_timer,
  public.event_rounds,
  public.problem_statement_settings,
  public.champion_teams,
  public.champion_members;

commit;
