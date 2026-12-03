// PIXEL CRAFT Admin — application bootstrap.
// Order: env check → supabase client → auth session → is_admin() → router.
import '../admin/admin.css';
import { supabase, isSupabaseConfigured } from './lib/supabase.js';
import { toast } from './admin/ui.js';
import { renderLogin, renderSetup } from './admin/auth.js';
import { route } from './admin/router.js';

const root = document.getElementById('root');

async function boot() {
  if (!isSupabaseConfigured()) {
    renderSetup(root);
    return;
  }

  // Restore session (supabase-js persists it in localStorage)
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    renderLogin(root);
    supabase.auth.onAuthStateChange((_e, s) => {
      if (s) location.reload();
    });
    return;
  }

  // Verify admin privilege server-side (RLS would block anyway; this gives UX)
  const { data: isAdmin, error } = await supabase.rpc('is_admin');
  if (error || !isAdmin) {
    await supabase.auth.signOut();
    root.innerHTML = '';
    const div = document.createElement('div');
    div.className = 'login-wrap';
    div.innerHTML = `<div class="login-card">
      <h1>ACCESS DENIED</h1>
      <p class="sub">This account is not registered as a Pixel Craft administrator.</p>
      <button class="btn primary" id="back">Back to login</button>
    </div>`;
    div.querySelector('#back').onclick = () => renderLogin(root);
    root.appendChild(div);
    return;
  }

  window.addEventListener('hashchange', route);
  route();
}

boot().catch((e) => {
  console.error(e);
  toast('Dashboard failed to initialise: ' + (e.message || e), 'err');
});
