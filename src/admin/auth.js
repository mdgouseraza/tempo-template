// Auth views — login form and missing-credentials setup screen.
import { supabase } from '../lib/supabase.js';
import { el, toast } from './ui.js';

export function renderLogin(root) {
  root.innerHTML = '';
  const err = el('div', { class: 'login-err' });
  const email = el('input', { type: 'email', placeholder: 'admin@example.com', autocomplete: 'username' });
  const pass = el('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password' });
  const btn = el('button', { class: 'btn primary', type: 'submit' }, 'Sign in');

  const form = el('form', { class: 'login-card' },
    el('h1', {}, 'PIXEL CRAFT'),
    el('p', { class: 'sub' }, 'Administrator dashboard'),
    el('label', {}, 'Email'), email,
    el('label', {}, 'Password'), pass,
    err, btn
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Signing in…';
    err.textContent = '';
    const { error } = await supabase.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
    if (error) {
      err.textContent = error.message || 'Login failed';
      btn.disabled = false; btn.textContent = 'Sign in';
      return;
    }
    location.reload();
  };
  root.innerHTML = '';
  const wrap = el('div', { class: 'login-wrap' }, form);
  root.appendChild(wrap);
  email.focus();
}

export function renderSetup(root) {
  root.innerHTML = '';
  const wrap = el('div', { class: 'login-wrap' },
    el('div', { class: 'card setup-box' },
      el('h2', {}, 'Supabase not configured'),
      el('p', { class: 'muted' },
        'The dashboard needs two environment variables before it can talk to the database.'),
      el('ol', {},
        el('li', {}, 'Copy ', el('code', {}, '.env.example'), ' to ', el('code', {}, '.env.local')),
        el('li', {}, 'Set ', el('code', {}, 'VITE_SUPABASE_URL'), ' and ', el('code', {}, 'VITE_SUPABASE_ANON_KEY')),
        el('li', {}, 'Restart ', el('code', {}, 'npm run dev')),
      ),
      el('p', { class: 'faint', style: 'font-size:.8rem' },
        'The anon key is public-by-design — Row Level Security enforces all access. No service-role key is ever used in the frontend.')
    )
  );
  root.appendChild(wrap);
}
