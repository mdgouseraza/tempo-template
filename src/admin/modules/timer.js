// Timer Control — singleton event_timer row; all mutations via admin RPCs.
// Display uses server-clock offset so every device converges.
import { supabase } from '../../lib/supabase.js';
import { api, serverOffset } from '../api.js';
import { el, loading, errBox, toast, field, numInput, confirmDialog, pill } from '../ui.js';

let tickTimer = null;

export async function renderTimer(root) {
  loading(root);
  const [{ data: t, error }, { offset }] = await Promise.all([
    supabase.from('event_timer').select('*').eq('id', 1).single(),
    serverOffset(),
  ]);
  if (error) { errBox(root, 'Failed to load timer: ' + error.message, () => renderTimer(root)); return; }

  const state = { offset };
  const display = el('div', { class: 'timer-display' },
    el('span', { class: 'lbl' }, 'TIME REMAINING'),
    el('span', { id: 'tm-val' }, '—:—:—'));
  const statePill = el('span');
  const status = el('div', { class: 'login-err' });

  // controls
  const durI = numInput('', { min: 1, placeholder: 'e.g. 3600' });
  const targetI = el('input', { type: 'datetime-local' });
  const btnStart = el('button', { class: 'btn primary sm', type: 'button', onclick: () => act(api.rpc('timer_start', { p_seconds: parseInt(durI.value, 10) || 0 }), 'Timer started') }, 'Start (duration)');
  const btnStartAt = el('button', { class: 'btn sm', type: 'button', onclick: async () => {
    const d = new Date(targetI.value);
    if (isNaN(d)) { status.textContent = 'Pick a valid date & time'; status.style.color = 'var(--red)'; return; }
    act(api.rpc('timer_start_at', { p_target: d.toISOString() }), 'Timer set to target');
  } }, 'Start at date/time');
  const btnPause = el('button', { class: 'btn sm', type: 'button', onclick: () => act(api.rpc('timer_pause'), 'Timer paused') }, 'Pause');
  const btnResume = el('button', { class: 'btn sm', type: 'button', onclick: () => act(api.rpc('timer_resume'), 'Timer resumed') }, 'Resume');
  const btnReset = el('button', { class: 'btn sm danger', type: 'button', onclick: async () => {
    const ok = await confirmDialog('Reset the timer to idle? The countdown will clear everywhere.', { confirmLabel: 'Reset timer' });
    if (ok) act(api.rpc('timer_reset'), 'Timer reset');
  } }, 'Reset');

  async function act(promise, okMsg) {
    status.textContent = ''; status.style.color = '';
    const { error } = await promise;
    if (error) { status.textContent = error.message; status.style.color = 'var(--red)'; return; }
    toast(okMsg, 'ok');
    renderTimer(root);
  }

  function fmt(ms) {
    if (ms == null || ms < 0) return '00:00:00';
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return [h, m, ss].map(n => String(n).padStart(2, '0')).join(':');
  }

  function update() {
    if (!t) return;
    const now = Date.now() + state.offset;
    let remain = null;
    if (t.state === 'running' && t.target_end) remain = new Date(t.target_end).getTime() - now;
    if (t.state === 'paused' && t.target_end) remain = Math.max(0, new Date(t.target_end).getTime() - now);
    const el2 = document.getElementById('tm-val');
    if (el2) el2.textContent = t.state === 'idle' ? 'IDLE' : fmt(remain);
    statePill.innerHTML = '';
    statePill.appendChild(pill(t.state, t.state));
  }

  // live ticking + realtime refresh
  tickTimer = setInterval(update, 500);
  const channel = supabase.channel('timer-admin')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'event_timer' },
      async () => { const { data } = await supabase.from('event_timer').select('*').eq('id', 1).single(); if (data) { Object.assign(t, data); update(); } })
    .subscribe();

  // cleanup interval + channel on route change
  window.addEventListener('hashchange', () => { clearInterval(tickTimer); supabase.removeChannel(channel); }, { once: true });

  root.innerHTML = '';
  root.appendChild(el('div', { class: 'grid cols-2' },
    el('div', { class: 'card' },
      el('h2', {}, 'Current state'),
      el('div', { style: 'display:flex;align-items:center;gap:.8rem;margin-bottom:.8rem' }, display, statePill),
      el('dl', { class: 'kv' },
        el('dt', {}, 'Target end'), el('dd', {}, t.target_end ? new Date(t.target_end).toLocaleString() : '—'),
        el('dt', {}, 'Duration'), el('dd', {}, t.duration_seconds ? t.duration_seconds + ' seconds' : '—'),
        el('dt', {}, 'Server offset'), el('dd', { class: 'mono' }, `${Math.round(state.offset)} ms`))),
    el('div', { class: 'card' },
      el('h2', {}, 'Controls'),
      el('div', { class: 'form-grid' },
        field('Duration (seconds)', durI, 'Used by “Start” — e.g. 3600 = 1 hour'),
        field('Or target date & time', targetI)),
      el('div', { class: 'btn-row', style: 'margin-top:1rem' },
        btnStart, btnStartAt, btnPause, btnResume, btnReset),
      status,
      el('p', { class: 'faint', style: 'font-size:.78rem;margin-top:1rem' },
        'All timing math runs on the database clock. Every device converges on the same target_end — pause freezes the remaining time server-side.'))));
  update();
}
