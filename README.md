# PIXEL CRAFT 2.0 — Development App

Dynamic, database-driven evolution of the approved Pixel Craft website.
Developed separately from the protected baseline at
`../PIXEL-CRAFT-MASTER/` — that directory must never be modified from here.

## Stack

- **Frontend:** existing HTML/CSS/GSAP site + Vite (minimal build, env vars)
- **Backend:** Supabase (Postgres + Auth + Storage + Realtime)
- **Hosting (later):** Vercel — static `dist/` output

## Layout

| Path | Purpose |
|---|---|
| `index.html` | Public site — ported from `complete.html`, asset paths rebased to `/assets/`, loads `src/main.js` |
| `admin/index.html` + `src/admin/` | Admin dashboard — login, 7 modules (dashboard, media, people, journey, problem, timer, champions) |
| `src/` | ES modules — `lib/supabase.js` client, `main.js` boot, `modules/` (Phase 4+) |
| `public/assets/` | Existing images (fallback until Supabase Storage upload) |
| `supabase/migrations/` | `0001_schema` → `0004_storage_realtime` (apply in order) |
| `supabase/seed.sql` | Current approved content as published rows |
| `supabase/rollback.sql` | Full teardown, reverse dependency order |
| `supabase/tests/` | `local_stubs.sql` (Supabase emulation) + `test_migrations.sql` (32 checks) |
| `reference/source-sections/` | Original per-section files, read-only reference |

## Setup

```bash
npm install
cp .env.example .env.local   # fill in Supabase URL + anon key
npm run dev                  # http://localhost:5173  (site)  /admin/ (dashboard)
npm run build                # → dist/ for Vercel
```

## Database

Migrations are **NOT applied anywhere yet**. To test locally against plain
PostgreSQL 16:

```bash
createdb pixelcraft_dev
psql -d pixelcraft_dev -f supabase/tests/local_stubs.sql
for f in supabase/migrations/00*.sql supabase/seed.sql; do
  psql -d pixelcraft_dev -v ON_ERROR_STOP=1 -f "$f"
done
psql -d pixelcraft_dev -f supabase/tests/test_migrations.sql   # 32 checks
```

Production apply (Phase 3, requires approval): Supabase SQL editor or
`supabase db push` after `supabase link`.

## Security model (summary)

- RLS on every table; `is_published` gates public reads
- `is_admin()` security-definer helper — no recursive RLS on admin_profiles
- `admin_profiles` has no insert policy → no self-service admins
- Problem Statement content readable only via `public_problem_content()`
  when `is_published AND is_unlocked`; fails closed (NULL) otherwise
- Timer is a singleton row; all mutations via admin-checked RPCs on DB clock
- Only the anon key ships to the browser
