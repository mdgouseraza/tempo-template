// Problem Statement Manager — heading, intro, protected content, lock/unlock.
// Security model: content table is admin-read only; public gets it via
// public_problem_content() ONLY when is_published AND is_unlocked.
// While locked, edits are invisible publicly — locked IS the draft state.
import { supabase } from '../../lib/supabase.js';
import { api } from '../api.js';
import { el, loading, errBox, toast, field, textInput, textArea, selectInput, pubPill } from '../ui.js';

const LIMIT = 600; // ~4 lines wrapped on desktop; hard cap prevents abuse

export async function renderProblem(root) {
  loading(root);
  const [sRes, cRes] = await Promise.all([
    supabase.from('problem_statement_settings').select('*').eq('id', 1).single(),
    supabase.from('problem_statement_content').select('*').eq('id', 1).single(),
  ]);
  if (sRes.error || cRes.error) {
    errBox(root, 'Failed to load problem statement: ' + (sRes.error || cRes.error).message, () => renderProblem(root));
    return;
  }
  const s = sRes.data, c = cRes.data;

  const headingI = textInput(s.heading);
  const introI = textInput(s.introduction || '');
  const contentI = textArea(c.content || '', { maxlength: LIMIT, style: 'min-height:130px' });
  const guidanceI = textArea(c.guidance || '', { style: 'min-height:80px' });
  const counter = el('div', { class: 'faint', style: 'font-size:.75rem;text-align:right' },
    `${(c.content || '').length}/${LIMIT}`);
  contentI.addEventListener('input', () => { counter.textContent = `${contentI.value.length}/${LIMIT}`; });

  const unlockSel = selectInput([['false', 'LOCKED — hidden from public'], ['true', 'UNLOCKED — reveal enabled']], String(s.is_unlocked));
  const pubSel = selectInput([['true', 'Published'], ['false', 'Draft']], String(s.is_published));

  const status = el('div', { class: 'login-err' });
  const saveBtn = el('button', { class: 'btn primary', type: 'submit' }, 'Save changes');
  const previewState = { unlocked: s.is_unlocked, showContent: true };

  const preview = buildPreview(s, c, previewState);

  const syncPreview = () => {
    previewState.unlocked = unlockSel.value === 'true';
    previewState.heading = headingI.value;
    previewState.intro = introI.value;
    previewState.content = contentI.value;
    previewState.guidance = guidanceI.value;
    renderPreview(preview.box, previewState);
  };
  [headingI, introI, contentI, guidanceI, unlockSel].forEach(i => i.addEventListener('input', syncPreview));
  unlockSel.addEventListener('change', syncPreview);

  const form = el('form', {},
    el('h3', {}, 'Public-facing settings'),
    el('div', { class: 'form-grid' },
      field('Heading', headingI, 'e.g. DECODE THE PROBLEM'),
      field('Publish state', pubSel)),
    field('Introduction paragraph', introI, 'Visible above the reveal panel at all times'),
    el('h3', { style: 'margin-top:1.4rem' }, 'Protected content (admin preview only while locked)'),
    el('div', { class: 'form-grid' },
      field(`Problem statement (~4 lines, max ${LIMIT} chars)`, contentI),
      field('Guidance panel text (optional)', guidanceI)),
    counter,
    el('h3', { style: 'margin-top:1.4rem' }, 'Reveal permission'),
    field('State', unlockSel,
      'LOCKED = visitors cannot drag and the content is unreadable via the API. UNLOCKED = published content becomes publicly retrievable.'),
    status,
    el('div', { class: 'foot' }, saveBtn),
    el('div', { class: 'notice info', style: 'margin-top:1rem' },
      'Security: while LOCKED the content is not sent to public visitors at all — it is only readable by administrators. Flipping to UNLOCKED + saving publishes it to every visitor in real time.')
  );

  const layout = el('div', { class: 'grid', style: 'grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:1.2rem' },
    el('div', { class: 'card' }, form),
    el('div', {},
      el('div', { class: 'card' },
        el('h2', {}, 'Live preview'),
        preview.box),
      el('div', { class: 'card' },
        el('h2', {}, 'Current state'),
        el('dl', { class: 'kv' },
          el('dt', {}, 'Permission'), el('dd', {}, pillFor(s.is_unlocked)),
          el('dt', {}, 'Published'), el('dd', {}, pubPill(s.is_published)),
          el('dt', {}, 'Updated'), el('dd', {}, s.updated_at ? new Date(s.updated_at).toLocaleString() : '—'))))
  );
  root.innerHTML = '';
  root.appendChild(layout);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const unlocked = unlockSel.value === 'true';
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spinner"></span> Saving…';
    status.textContent = ''; status.style.color = '';
    try {
      const sRes = await api.update('problem_statement_settings', 1, {
        heading: headingI.value.trim() || s.heading,
        introduction: introI.value.trim() || null,
        is_unlocked: unlocked,
        is_published: pubSel.value === 'true',
      });
      if (sRes.error) throw sRes.error;
      const cRes = await api.update('problem_statement_content', 1, {
        content: contentI.value,
        guidance: guidanceI.value.trim() || null,
      });
      if (cRes.error) throw cRes.error;
      toast(unlocked ? 'Saved — problem statement is UNLOCKED publicly' : 'Saved — remains locked', 'ok');
      renderProblem(root);
    } catch (err) {
      status.textContent = err.message || 'Save failed';
      status.style.color = 'var(--red)';
      saveBtn.disabled = false; saveBtn.textContent = 'Save changes';
    }
  };
}

function pillFor(unlocked) {
  return el('span', { class: `pill ${unlocked ? 'unlocked' : 'locked'}` }, unlocked ? 'Unlocked' : 'Locked');
}

function buildPreview(s, c, st) {
  const box = el('div', { class: 'ps-preview' });
  renderPreview(box, { ...st, heading: s.heading, intro: s.introduction, content: c.content, guidance: c.guidance });
  return { box };
}

function renderPreview(box, st) {
  box.className = 'ps-preview' + (st.unlocked ? '' : ' locked');
  box.innerHTML = '';
  box.appendChild(el('div', { class: 'lockbar' },
    el('span', {}, st.unlocked ? '🔓 Unlocked — drag enabled' : '🔒 Locked — interaction disabled'),
    el('span', { class: 'faint' }, 'admin preview')));
  box.appendChild(el('div', { class: 'stage' },
    // guidance (behind)
    el('div', { class: 'guidance' },
      el('div', { class: 'faint', style: 'font-size:.7rem;letter-spacing:.2em;margin-bottom:.5rem' }, '— GUIDANCE —'),
      el('div', {}, st.guidance || '[guidance text]')),
    // problem panel (front, clipped when locked)
    el('div', { class: `problem ${st.unlocked ? 'revealed' : 'hidden-state'}` },
      el('div', { class: 'inner' },
        el('div', { class: 'faint', style: 'font-size:.7rem;letter-spacing:.2em;margin-bottom:.5rem' }, '— PROBLEM —'),
        el('div', {}, st.content || '[problem content]'))),
    // handle
    el('div', { class: 'handle' }, '⟨')));
}
