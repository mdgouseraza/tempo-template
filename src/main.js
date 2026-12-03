// PIXEL CRAFT — public site data layer (Phase 2 foundation).
// Currently a no-op bootstrap: verifies env config and stays out of the way.
// Phase 4/6 will add hydration + realtime modules here.
import { isSupabaseConfigured } from './lib/supabase.js';

if (isSupabaseConfigured()) {
  console.info('[pixel-craft] Supabase configured — data modules pending');
} else {
  console.info('[pixel-craft] Supabase not configured — running static fallback');
}
