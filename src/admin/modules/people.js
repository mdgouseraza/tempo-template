// People Manager — HOD, faculty, students, volunteers.
// CRUD + reorder + photo upload/replace. Draft = is_published=false.
import { supabase } from '../../lib/supabase.js';
import { api, uploadAsset, replaceAssetFile, publicUrl } from '../api.js';
import { el, loading, errBox, toast, openModal, confirmDialog, field, textInput, numInput, selectInput, pubPill, fmtBytes } from '../ui.js';

const CATS = [
  ['hod', 'HOD'],
  ['faculty', 'Faculty Coordinators'],
  ['student', 'Student Coordinators'],
  ['volunteer', 'Volunteers'],
];
const CAT_LABEL = Object.fromEntries(CATS);
const SECTION_TAG = { hod: 's4', faculty: 's3a', student: 's3b', volunteer: 's5' };
const STORAGE_DIR = { hod: 'hod', faculty: 'faculty', student: 'students', volunteer: 'volunteers' };

export async function renderPeople(root, params) {
  const cat = params.get('cat') || 'hod';
  loading(root);

  const [{ data: people, error }, { data: assets }] = await Promise.all([
    supabase.from('people').select('*').order('sort_order'),
    supabase.from('media_assets').select('*'),
  ]);
  if (error) { errBox(root, 'Failed to load people: ' + error.message, () => renderPeople(root, params)); return; }

  const assetById = Object.fromEntries((assets || []).map(a => [a.id, a]));
  const list = (people || []).filter(p => p.category === cat);

  // tabs
  const tabs = el('div', { class: 'tabs' },
    ...CATS.map(([k, label]) =>
      el('button', { class: `tab${k === cat ? ' active' : ''}`, onclick: () => { location.hash = `#/people?cat=${k}`; } },
        `${label} (${(people || []).filter(p => p.category === k).length})`))
  );

  // toolbar
  const toolbar = el('div', { class: 'toolbar' },
    el('button', { class: 'btn primary', onclick: () => personForm(null, cat, list, assetById, () => renderPeople(root, params)) }, '+ Add person'),
    el('span', { class: 'faint', style: 'font-size:.8rem' }, `${list.length} record(s) — unpublished records are hidden from the public site`)
  );

  // grid
  const grid = el('div', { class: 'person-grid' });
  if (!list.length) {
    grid.appendChild(el('div', { class: 'empty' }, 'No records in this category yet.'));
  }
  list.forEach((p, i) => {
    const asset = p.image_asset_id ? assetById[p.image_asset_id] : null;
    const imgUrl = asset ? publicUrl(asset) : null;
    const card = el('div', { class: 'person-card' },
      el('div', { class: `ph${imgUrl ? '' : ' placeholder'}`, style: imgUrl ? `background-image:url('${imgUrl}')` : '' },
        imgUrl ? null : 'No photo'),
      el('div', { class: 'body' },
        el('div', { style: 'display:flex;justify-content:space-between;gap:.5rem;align-items:flex-start' },
          el('div', {},
            el('div', { class: 'nm' }, p.name),
            el('div', { class: 'rl' }, p.role_label || CAT_LABEL[p.category] || p.category)),
          pubPill(p.is_published)),
        p.subtitle ? el('div', { class: 'faint', style: 'font-size:.75rem' }, p.subtitle) : null,
        p.detail ? el('div', { class: 'faint', style: 'font-size:.75rem' }, p.detail) : null,
        el('div', { class: 'acts' },
          el('button', { class: 'btn sm', disabled: i === 0, onclick: () => move(root, params, p, -1) }, '↑'),
          el('button', { class: 'btn sm', disabled: i === list.length - 1, onclick: () => move(root, params, p, 1) }, '↓'),
          el('button', { class: 'btn sm', onclick: () => personForm(p, cat, list, assetById, () => renderPeople(root, params)) }, 'Edit'),
          el('button', { class: 'btn sm danger', onclick: () => del(root, params, p) }, 'Delete')
        )
      )
    );
    grid.appendChild(card);
  });

  root.innerHTML = '';
  root.appendChild(tabs);
  root.appendChild(toolbar);
  root.appendChild(grid);
}

async function move(root, params, person, dir) {
  // swap sort_order with neighbour in same category
  const { data: all } = await supabase.from('people').select('*').eq('category', person.category).order('sort_order');
  const idx = all.findIndex(p => p.id === person.id);
  const other = all[idx + dir];
  if (!other) return;
  const [a, b] = [person.sort_order, other.sort_order];
  await Promise.all([
    api.update('people', person.id, { sort_order: b }),
    api.update('people', other.id, { sort_order: a }),
  ]);
  renderPeople(root, params);
}

async function del(root, params, p) {
  const ok = await confirmDialog(`Delete "${p.name}"? This cannot be undone.`, { confirmLabel: 'Delete person' });
  if (!ok) return;
  const { error } = await api.remove('people', p.id);
  if (error) { toast(error.message, 'err'); return; }
  toast(`Deleted ${p.name}`, 'ok');
  renderPeople(root, params);
}

function personForm(person, cat, list, assetById, refresh) {
  const isNew = !person;
  const p = person || { category: cat, name: '', role_label: CAT_LABEL[cat], sort_order: (list.at(-1)?.sort_order || 0) + 1, is_published: false };
  const asset = p.image_asset_id ? assetById[p.image_asset_id] : null;
  const photoUrl = asset ? publicUrl(asset) : null;

  const nameI = textInput(p.name, { placeholder: 'Full name' });
  const roleI = textInput(p.role_label || '', { placeholder: 'e.g. Faculty Coordinator' });
  const subI = textInput(p.subtitle || '', { placeholder: 'e.g. GM University, Davangere' });
  const detI = textInput(p.detail || '', { placeholder: 'e.g. 5th Semester · BS' });
  const pubSel = selectInput([['true', 'Published (visible)'], ['false', 'Draft (hidden)']], String(p.is_published));
  const fileI = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif' });
  const photoPrev = el('div', { class: 'thumb-lg', style: photoUrl ? `background:url('${photoUrl}') center/cover` : 'display:grid;place-items:center;color:var(--faint);border:1px dashed var(--line2);border-radius:14px' }, photoUrl ? '' : 'No photo');

  const status = el('div', { class: 'login-err' });
  const saveBtn = el('button', { class: 'btn primary', type: 'submit' }, isNew ? 'Create person' : 'Save changes');

  const form = el('form', {},
    el('h3', {}, isNew ? `New ${CAT_LABEL[cat]}` : `Edit — ${p.name}`),
    el('div', { class: 'form-grid' },
      field('Name *', nameI),
      field('Publish state', pubSel),
      field('Role label', roleI),
      field('Subtitle', subI),
      field('Detail line', detI),
      field('Display order', numInput(p.sort_order, { min: 1 })),
      field('Photo', fileI, 'PNG/JPG/WebP/AVIF · max 5 MB. Uploaded to Supabase Storage on save.')
    ),
    el('div', { style: 'display:flex;gap:1rem;margin-top:1rem;align-items:center' }, photoPrev,
      el('div', { class: 'faint', style: 'font-size:.78rem' },
        asset ? el('div', {}, el('div', { class: 'mono' }, asset.storage_path), el('div', {}, fmtBytes(asset.size_bytes))) : 'No image assigned')),
    status,
    el('div', { class: 'foot' },
      el('button', { class: 'btn ghost', type: 'button', onclick: () => document.querySelector('.modal-bg')?.remove() }, 'Cancel'),
      saveBtn)
  );

  const modal = openModal(form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = nameI.value.trim();
    if (!name) { status.textContent = 'Name is required'; status.style.color = 'var(--red)'; return; }
    saveBtn.disabled = true; saveBtn.innerHTML = '<span class="spinner"></span> Saving…';

    try {
      let personId = p.id;
      const patch = {
        category: cat, name,
        role_label: roleI.value.trim() || null,
        subtitle: subI.value.trim() || null,
        detail: detI.value.trim() || null,
        sort_order: parseInt(form.querySelector('input[type=number]').value, 10) || p.sort_order,
        is_published: pubSel.value === 'true',
      };

      let res;
      if (isNew) {
        res = await api.insert('people', patch);
      } else {
        res = await api.update('people', personId, patch);
      }
      if (res.error) throw res.error;
      personId = res.data.id;

      // photo: upload new file if chosen
      if (fileI.files && fileI.files[0]) {
        const file = fileI.files[0];
        if (asset) {
          // replace file inside existing asset row
          const r = await replaceAssetFile(asset, file);
          if (r.error) throw r.error;
        } else {
          const up = await uploadAsset(file, {
            category: STORAGE_DIR[cat], sectionTag: SECTION_TAG[cat],
            altText: `${name} photo`, personId,
          });
          if (up.error) throw up.error;
          const link = await api.update('people', personId, { image_asset_id: up.data.id });
          if (link.error) throw link.error;
        }
      }

      modal.remove();
      toast(isNew ? `${name} created` : `${name} updated`, 'ok');
      refresh();
    } catch (err) {
      status.textContent = err.message || 'Save failed';
      status.style.color = 'var(--red)';
      saveBtn.disabled = false; saveBtn.textContent = isNew ? 'Create person' : 'Save changes';
    }
  };
}
