// Media Manager — upload, preview, replace, delete Supabase Storage assets.
import { supabase } from '../../lib/supabase.js';
import { api, uploadAsset, replaceAssetFile, deleteAsset, publicUrl, validateImage } from '../api.js';
import { el, loading, errBox, toast, openModal, confirmDialog, field, textInput, selectInput, pubPill, fmtBytes, fmtDate } from '../ui.js';

const DIRS = ['hod', 'faculty', 'students', 'volunteers', 'teams', 'misc'];
const DIR_LABEL = { hod: 'HOD', faculty: 'Faculty', students: 'Students', volunteers: 'Volunteers', teams: 'Teams', misc: 'Other' };

export async function renderMedia(root) {
  loading(root);
  const [{ data: assets, error }] = await supabase.from('media_assets').select('*').order('created_at', { ascending: false });
  if (error) { errBox(root, 'Failed to load media: ' + error.message, () => renderMedia(root)); return; }

  const search = textInput('', { type: 'search', placeholder: 'Search filename or path…' });
  const dirSel = selectInput([['', 'All folders'], ...DIRS.map(d => [d, DIR_LABEL[d]])], '');

  const grid = el('div', { class: 'media-grid' });
  const draw = () => {
    grid.innerHTML = '';
    const q = search.value.trim().toLowerCase();
    const dir = dirSel.value;
    const list = (assets || []).filter(a =>
      (!dir || a.storage_path.startsWith(dir + '/')) &&
      (!q || (a.filename || '').toLowerCase().includes(q) || a.storage_path.toLowerCase().includes(q)));
    if (!list.length) { grid.appendChild(el('div', { class: 'empty' }, 'No assets match.')); return; }
    list.forEach(a => {
      const url = publicUrl(a);
      const item = el('div', { class: 'media-item' },
        el('div', { class: 'thumb-wrap', style: `background-image:url('${url}')`, title: 'Click to preview', onclick: () => preview(a) }),
        el('div', { class: 'meta' },
          el('div', { class: 'fn', title: a.filename || a.storage_path }, a.filename || a.storage_path),
          el('div', { class: 'faint' }, `${DIR_LABEL[a.storage_path.split('/')[0]] || a.storage_path.split('/')[0]} · ${fmtBytes(a.size_bytes)}`),
          el('div', { style: 'margin-top:.3rem' }, pubPill(a.is_published))),
        el('div', { class: 'acts' },
          el('button', { class: 'btn sm', onclick: () => replaceForm(a, () => renderMedia(root)) }, 'Replace'),
          el('button', { class: 'btn sm danger', onclick: () => delAsset(root, a) }, 'Delete'))
      );
      grid.appendChild(item);
    });
  };
  search.addEventListener('input', draw);
  dirSel.addEventListener('change', draw);

  // upload dropzone
  const fileI = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif', multiple: true, style: 'display:none' });
  const catSel = selectInput(DIRS.map(d => [d, DIR_LABEL[d]]), 'misc');
  const upStatus = el('div', { class: 'faint', style: 'font-size:.8rem;margin-top:.5rem' });
  const dz = el('div', { class: 'dropzone' },
    el('div', { class: 'big' }, '⇪'),
    el('div', {}, 'Drag & drop images here, or '),
    el('span', { style: 'color:var(--neon);font-weight:700' }, 'browse'),
    el('div', { class: 'faint', style: 'font-size:.78rem;margin-top:.4rem' }, 'PNG · JPG · WebP · AVIF — max 5 MB each'));

  const doUpload = async (files) => {
    const dir = catSel.value;
    const sectionTag = { hod: 's4', faculty: 's3a', students: 's3b', volunteers: 's5', teams: 's11' }[dir] || null;
    let ok = 0, fail = 0;
    for (const f of files) {
      const r = await uploadAsset(f, { category: dir, sectionTag });
      if (r.error) { fail++; toast(`${f.name}: ${r.error.message}`, 'err'); }
      else ok++;
    }
    upStatus.textContent = fail ? `${ok} uploaded, ${fail} failed` : `${ok} file(s) uploaded`;
    if (ok) renderMedia(root);
  };

  dz.addEventListener('click', () => fileI.click());
  fileI.addEventListener('change', () => { if (fileI.files.length) doUpload([...fileI.files]); fileI.value = ''; });
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', e => {
    e.preventDefault(); dz.classList.remove('over');
    if (e.dataTransfer.files.length) doUpload([...e.dataTransfer.files]);
  });

  root.innerHTML = '';
  root.appendChild(el('div', { class: 'toolbar' },
    search, dirSel,
    el('span', { class: 'faint', style: 'font-size:.8rem;margin-left:auto' }, `${(assets || []).length} asset(s)`)));
  root.appendChild(el('div', { class: 'card' },
    el('h2', {}, 'Upload'),
    el('div', { class: 'form-grid' },
      field('Target folder', catSel, 'Choose where files are stored in the media bucket'),
      field('Files', fileI, 'Or drag & drop anywhere on the zone below')),
    dz, upStatus));
  root.appendChild(grid);
  draw();
}

function preview(a) {
  const url = publicUrl(a);
  const modal = openModal(el('div', {},
    el('h3', {}, a.filename || a.storage_path),
    el('div', { style: 'text-align:center;margin-bottom:1rem' },
      el('img', { src: url, style: 'max-width:100%;max-height:55vh;border-radius:12px;border:1px solid var(--line)' })),
    el('dl', { class: 'kv' },
      el('dt', {}, 'Path'), el('dd', { class: 'mono' }, a.storage_path),
      el('dt', {}, 'Type'), el('dd', {}, a.mime_type || '—'),
      el('dt', {}, 'Size'), el('dd', {}, fmtBytes(a.size_bytes)),
      el('dt', {}, 'Section'), el('dd', {}, a.section_tag || '—'),
      el('dt', {}, 'State'), el('dd', {}, pubPill(a.is_published)),
      el('dt', {}, 'Uploaded'), el('dd', {}, fmtDate(a.created_at))),
    el('div', { class: 'foot' },
      el('button', { class: 'btn ghost', onclick: () => modal.remove() }, 'Close'),
      el('button', { class: 'btn primary', onclick: () => { modal.remove(); replaceForm(a, () => renderMedia(document.getElementById('page'))); } }, 'Replace file'),
      el('button', { class: 'btn danger', onclick: async () => { modal.remove(); await delAsset(null, a); } }, 'Delete'))
  ), { wide: true });
}

function replaceForm(a, refresh) {
  const fileI = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/avif' });
  const status = el('div', { class: 'login-err' });
  const btn = el('button', { class: 'btn primary', type: 'submit' }, 'Upload replacement');
  const form = el('form', {},
    el('h3', {}, `Replace — ${a.filename || a.storage_path}`),
    el('p', { class: 'muted', style: 'font-size:.85rem' }, 'The new file takes this asset\'s place everywhere it is referenced. The old file is deleted from storage.'),
    field('New image', fileI),
    status,
    el('div', { class: 'foot' },
      el('button', { class: 'btn ghost', type: 'button', onclick: () => document.querySelector('.modal-bg')?.remove() }, 'Cancel'), btn));
  const modal = openModal(form);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = fileI.files[0];
    const v = validateImage(f);
    if (v) { status.textContent = v; status.style.color = 'var(--red)'; return; }
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Uploading…';
    const r = await replaceAssetFile(a, f);
    if (r.error) {
      status.textContent = r.error.message; status.style.color = 'var(--red)';
      btn.disabled = false; btn.textContent = 'Upload replacement'; return;
    }
    modal.remove();
    toast('Asset replaced', 'ok');
    refresh ? refresh() : renderMedia(document.getElementById('page'));
  };
}

async function delAsset(root, a) {
  const ok = await confirmDialog(
    `Delete "${a.filename || a.storage_path}"? The file will be removed from storage and the database.`,
    { confirmLabel: 'Delete asset' });
  if (!ok) return;
  const r = await deleteAsset(a);
  if (r.error) { toast(r.error.message, 'err'); return; }
  toast('Asset deleted', 'ok');
  if (root) renderMedia(root); else renderMedia(document.getElementById('page'));
}
