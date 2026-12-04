// Event Journey — exactly four fixed stages (round_01, round_02, break,
// surprise_round). Status upcoming/active/completed; only one active (DB
// enforced via partial unique index + set_active_round RPC).
import { supabase } from '../../lib/supabase.js';
import { api } from '../api.js';
import { el, loading, errBox, toast, field, textInput, selectInput, pubPill } from '../ui.js';

const STATUS_OPTS = [['upcoming', 'Upcoming'], ['active', 'Active'], ['completed', 'Completed']];

export async function renderJourney(root) {
  loading(root);
  const { data: rounds, error } = await supabase
    .from('event_rounds').select('*').order('sort_order');
  if (error) { errBox(root, 'Failed to load journey: ' + error.message, () => renderJourney(root)); return; }

  const list = rounds || [];
  const activeCount = list.filter(r => r.status === 'active').length;

  root.innerHTML = '';
  if (activeCount > 1) {
    root.appendChild(el('div', { class: 'notice warn' },
      'Warning: more than one stage is marked active — the database normally prevents this. Fix statuses below.'));
  }
  root.appendChild(el('p', { class: 'muted', style: 'font-size:.85rem;margin-bottom:1rem' },
    'Four fixed stages. Use “Set active” to move the live highlight — it updates atomically and demotes the previous active stage to upcoming. Other statuses are yours to set.'));

  list.forEach((r, i) => {
    const titleI = textInput(r.title);
    const annI = textInput(r.announcement || '', { placeholder: 'Short status message shown publicly' });
    const statusSel = selectInput(STATUS_OPTS, r.status);
    const pubSel = selectInput([['true', 'Published'], ['false', 'Draft']], String(r.is_published));
    const statusEl = el('div', { class: 'login-err' });
    const saveBtn = el('button', { class: 'btn sm primary', type: 'submit' }, 'Save');

    const titleF = field('Stage title', titleI); titleF.classList.add('full');
    const annF = field('Announcement', annI, 'Shown on the public journey'); annF.classList.add('full');
    const card = el('div', { class: 'stage-card' },
      el('div', { class: 'ord' }, String(r.sort_order).padStart(2, '0')),
      el('div', { class: 'fields' },
        titleF,
        field('Status', statusSel),
        field('Publish', pubSel),
        annF),
      el('div', { style: 'display:flex;flex-direction:column;gap:.5rem;min-width:150px' },
        pubPill(r.is_published),
        pillFor(r.status),
        el('div', { class: 'btn-row', style: 'flex-direction:column' },
          el('button', {
            class: 'btn sm',
            disabled: r.status === 'active',
            title: r.status === 'active' ? 'Already the active stage' : 'Atomically make this the single active stage',
            onclick: async () => {
              const { error } = await api.rpc('set_active_round', { p_slug: r.slug });
              if (error) { toast(error.message, 'err'); return; }
              toast(`${r.title} is now active`, 'ok');
              renderJourney(root);
            }
          }, r.status === 'active' ? '● Active' : 'Set active'),
          saveBtn))
    );

    // save handler (plain button — keeps the card grid layout simple)
    saveBtn.onclick = async () => {
      saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spinner"></span>';
      statusEl.textContent = ''; statusEl.style.color = '';
      // 'active' is only ever set through the atomic set_active_round RPC —
    // a direct UPDATE collides with the single-active partial unique index.
    const wantsActive = statusSel.value === 'active';
    const patch = {
      title: titleI.value.trim() || r.title,
      announcement: annI.value.trim() || null,
      is_published: pubSel.value === 'true',
    };
    if (!wantsActive) patch.status = statusSel.value;
    const { error } = await api.update('event_rounds', r.id, patch);
    if (error) {
      statusEl.textContent = error.message; statusEl.style.color = 'var(--red)';
      saveBtn.disabled = false; saveBtn.textContent = 'Save';
      return;
    }
    if (wantsActive && r.status !== 'active') {
      const { error: rpcErr } = await api.rpc('set_active_round', { p_slug: r.slug });
      if (rpcErr) {
        statusEl.textContent = rpcErr.message; statusEl.style.color = 'var(--red)';
        saveBtn.disabled = false; saveBtn.textContent = 'Save';
        return;
      }
    }
    toast(`${r.title} saved`, 'ok');
    renderJourney(root);
    };

    card.appendChild(statusEl);
    root.appendChild(card);
  });
}

function pillFor(status) {
  return el('span', { class: `pill ${status}` }, status);
}
