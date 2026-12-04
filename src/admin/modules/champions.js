// Champions Manager — teams, members, ranks, images, ordering.
// Variable team count; rank_position drives podium order.
import { supabase } from '../../lib/supabase.js';
import { api, uploadAsset, publicUrl, validateImage } from '../api.js';
import { el, loading, errBox, toast, openModal, confirmDialog, field, textInput, numInput, pubPill } from '../ui.js';

export async function renderChampions(root) {
  loading(root);
  const [{ data: teams, error: tErr }, { data: members, error: mErr }, { data: assets }] = await Promise.all([
    supabase.from('champion_teams').select('*').order('rank_position'),
    supabase.from('champion_members').select('*').order('sort_order'),
    supabase.from('media_assets').select('*'),
  ]);
  if (tErr || mErr) { errBox(root, 'Failed to load champions: ' + (tErr || mErr).message, () => renderChampions(root)); return; }

  const assetById = Object.fromEntries((assets || []).map(a => [a.id, a]));
  const membersByTeam = {};
  (members || []).forEach(m => { (membersByTeam[m.team_id] ||= []).push(m); });
  const list = (teams || []).slice().sort((a, b) => a.rank_position - b.rank_position);

  root.innerHTML = '';
  root.appendChild(el('div', { class: 'toolbar' },
    el('button', { class: 'btn primary', onclick: () => teamForm(null, list.length + 1, assetById, () => renderChampions(root)) }, '+ Add team'),
    el('span', { class: 'faint', style: 'font-size:.8rem' }, 'Rank 1 = champion (center podium). Teams support any count.')));

  if (!list.length) {
    root.appendChild(el('div', { class: 'empty' }, 'No champion teams yet. Add the first team to populate the podium.'));
    return;
  }

  list.forEach((t, i) => {
    const asset = t.image_asset_id ? assetById[t.image_asset_id] : null;
    const imgUrl = asset ? publicUrl(asset) : null;
    const mems = membersByTeam[t.id] || [];

    const card = el('div', { class: 'person-card', style: 'margin-bottom:1rem' },
      el('div', { style: 'display:flex;gap:1rem;padding:1rem;align-items:flex-start;flex-wrap:wrap' },
        imgUrl
          ? el('img', { class: 'thumb-lg', src: imgUrl, alt: t.name })
          : el('div', { class: 'thumb-lg', style: 'display:grid;place-items:center;color:var(--faint);border:1px dashed var(--line2)' }, 'No logo'),
        el('div', { flex: 1, minWidth: 200 },
          el('div', { style: 'display:flex;gap:.6rem;align-items:center;flex-wrap:wrap' },
            el('span', { class: 'pill', style: 'background:var(--gold);color:#000' }, `#${t.rank_position}`),
            el('strong', { style: 'font-size:1.05rem' }, t.name),
            pubPill(t.is_published)),
          mems.length
            ? el('div', { class: 'muted', style: 'font-size:.82rem;margin-top:.35rem' },
                mems.map(m => m.name).join(' · '))
            : el('div', { class: 'faint', style: 'font-size:.8rem;margin-top:.35rem' }, 'No members listed'),
          el('div', { class: 'acts', style: 'margin-top:.6rem' },
            el('button', { class: 'btn sm', onclick: () => move(root, t, -1) }, '↑ Rank'),
            el('button', { class: 'btn sm', onclick: () => move(root, t, 1) }, '↓ Rank'),
            el('button', { class: 'btn sm', onclick: () => teamForm(t, null, assetById, () => renderChampions(root), mems) }, 'Edit'),
            el('button', { class: 'btn sm danger', onclick: () => delTeam(root, t) }, 'Delete')))));
    root.appendChild(card);
  });
}

async function move(root, team, dir) {
  const { data: all } = await supabase.from('champion_teams').select('*').order('rank_position');
  const idx = all.findIndex(t => t.id === team.id);
  const other = all[idx + dir];
  if (!other) return;
  await Promise.all([
    api.update('champion_teams', team.id, { rank_position: other.rank_position, sort_order: other.sort_order }),
    api.update('champion_teams', other.id, { rank_position: team.rank_position, sort_order: team.sort_order }),
  ]);
  renderChampions(root);
}

async function delTeam(root, t) {
  const ok = await confirmDialog(`Delete "${t.name}" and all its members? This cannot be undone.`, { confirmLabel: 'Delete team' });
  if (!ok) return;
  const { error } = await api.remove('champion_teams', t.id); // members cascade
  if (error) { toast(error.message, 'err'); return; }
  toast(`Deleted ${t.name}`, 'ok');
  renderChampions(root);
}

function teamForm(team, defaultRank, assetById, refresh, existingMembers = []) {
  const isNew = !team;
  const t = team || { name: '', rank_position: defaultRank || 1, sort_order: defaultRank || 1, is_published: false };
  const asset = t.image_asset_id ? assetById[t.image_asset_id] : null;

  const nameI = textInput(t.name, { placeholder: 'Team name' });
  const rankI = numInput(t.rank_position, { min: 1 });
  const sortI = numInput(t.sort_order ?? t.rank_position, { min: 1 });
  const pubSel = selectInput([['true', 'Published'], ['false', 'Draft']], String(t.is_published));
  const fileI = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif' });
  const status = el('div', { class: 'login-err' });
  const saveBtn = el('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Create team' : 'Save team');

  // members editor — rows carry stable ids; save diffs instead of rewriting
  const membersBox = el('div', {});
  let memberRows = existingMembers.map(m => ({ id: m.id, name: m.name || '' }));
  if (isNew) memberRows = [];
  const drawMembers = () => {
    membersBox.innerHTML = '';
    memberRows.forEach((m, i) => {
      const mi = textInput(m.name, { placeholder: `Member ${i + 1} name` });
      mi.addEventListener('input', () => { m.name = mi.value; });
      membersBox.appendChild(el('div', { class: 'btn-row', style: 'margin-bottom:.5rem' },
        mi,
        el('button', { class: 'btn sm danger', type: 'button', onclick: () => { memberRows.splice(i, 1); drawMembers(); } }, '✕')));
    });
    membersBox.appendChild(el('button', {
      class: 'btn sm ghost', type: 'button',
      onclick: () => { memberRows.push({ id: null, name: '' }); drawMembers(); }
    }, '+ Add member'));
  };
  drawMembers();

  const form = el('form', {},
    el('h3', {}, isNew ? 'New champion team' : `Edit — ${t.name}`),
    el('div', { class: 'form-grid' },
      field('Team name *', nameI),
      field('Rank (1 = champion)', rankI),
      field('Sort order', sortI),
      field('Publish state', pubSel),
      field('Team logo / image', fileI, 'Optional. PNG/JPG/WebP/AVIF · max 5 MB')),
    el('h3', { style: 'margin-top:1.2rem' }, 'Members'),
    membersBox,
    status,
    el('div', { class: 'foot' },
      el('button', { class: 'btn ghost', type: 'button', onclick: () => document.querySelector('.modal-bg')?.remove() }, 'Cancel'),
      saveBtn));

  const modal = openModal(form, { wide: true });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = nameI.value.trim();
    if (!name) { status.textContent = 'Team name is required'; status.style.color = 'var(--red)'; return; }
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spinner"></span> Saving…';
    try {
      const patch = {
        name,
        rank_position: parseInt(rankI.value, 10) || 1,
        sort_order: parseInt(sortI.value, 10) || 1,
        is_published: pubSel.value === 'true',
      };
      let teamId = t.id;
      let res;
      if (isNew) res = await api.insert('champion_teams', patch);
      else res = await api.update('champion_teams', teamId, patch);
      if (res.error) throw res.error;
      teamId = res.data.id;

      // logo upload
      if (fileI.files && fileI.files[0]) {
        const v = validateImage(fileI.files[0]);
        if (v) throw new Error(v);
        const up = await uploadAsset(fileI.files[0], {
          category: 'teams', sectionTag: 's11', altText: `${name} logo`, teamId,
        });
        if (up.error) throw up.error;
        const link = await api.update('champion_teams', teamId, { image_asset_id: up.data.id });
        if (link.error) throw link.error;
      }

      // members: diff against existing rows — update kept ids, insert new,
      // delete removed; preserves stable UUIDs across edits.
      const wanted = memberRows.filter(m => m.name.trim());
      const wantedIds = new Set(wanted.filter(m => m.id).map(m => m.id));
      const stale = existingMembers.filter(m => !wantedIds.has(m.id));
      for (const m of stale) await api.remove('champion_members', m.id);
      for (let i = 0; i < wanted.length; i++) {
        const m = wanted[i];
        if (m.id) {
          await api.update('champion_members', m.id, { name: m.name.trim(), sort_order: i + 1 });
        } else {
          const ins = await supabase.from('champion_members').insert({ team_id: teamId, name: m.name.trim(), sort_order: i + 1 });
          if (ins.error) throw ins.error;
        }
      }

      modal.remove();
      toast(isNew ? `${name} created` : `${name} saved`, 'ok');
      refresh();
    } catch (err) {
      status.textContent = err.message || 'Save failed';
      status.style.color = 'var(--red)';
      saveBtn.disabled = false; saveBtn.textContent = isNew ? 'Create team' : 'Save team';
    }
  };
}
