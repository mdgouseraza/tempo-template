// Data-access layer — thin wrappers over supabase-js.
// Every function returns { data, error } shaped like supabase-js so modules
// handle errors uniformly. No fabricated responses anywhere.
import { supabase } from '../lib/supabase.js';
import { toast } from './ui.js';

const db = () => supabase;

// ── generic table helpers ────────────────────────────────────────────────────
export const api = {
  list: (table, opts = {}) =>
    db().from(table).select(opts.select || '*').order(opts.order || 'sort_order', { ascending: true }),

  get: (table, id) => db().from(table).select('*').eq('id', id).single(),

  insert: (table, row) => db().from(table).insert(row).select().single(),

  update: (table, id, patch) => db().from(table).update(patch).eq('id', id).select().single(),

  remove: (table, id) => db().from(table).delete().eq('id', id),

  rpc: (fn, args) => db().rpc(fn, args),
};

// ── storage ──────────────────────────────────────────────────────────────────
const BUCKET = 'media';
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ['image/png', 'image/jpeg', 'image/webp', 'image/avif'];

export function validateImage(file) {
  if (!file) return 'No file selected';
  if (!ALLOWED.includes(file.type)) return `Unsupported type "${file.type}" — use PNG, JPG, WebP or AVIF`;
  if (file.size > MAX_BYTES) return `File too large (${(file.size / 1048576).toFixed(1)} MB > 5 MB)`;
  return null;
}

const extFor = (file) =>
  ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif' }[file.type] || 'png');

// Upload to storage → register media_assets row → return asset.
// storagePath: '{category}/{uuid}.{ext}'
export async function uploadAsset(file, { category = 'misc', sectionTag = null, altText = '', personId = null, teamId = null } = {}) {
  const vErr = validateImage(file);
  if (vErr) return { error: { message: vErr } };

  const ext = extFor(file);
  const storagePath = `${category}/${crypto.randomUUID()}.${ext}`;

  const up = await db().storage.from(BUCKET).upload(storagePath, file, {
    cacheControl: '31536000', upsert: false, contentType: file.type,
  });
  if (up.error) return { error: up.error };

  const { data: pub } = db().storage.from(BUCKET).getPublicUrl(storagePath);

  const row = {
    storage_path: storagePath,
    filename: file.name,
    mime_type: file.type,
    size_bytes: file.size,
    section_tag: sectionTag,
    alt_text: altText || file.name,
    person_id: personId,
    team_id: teamId,
    is_published: true,
  };
  const ins = await api.insert('media_assets', row);
  if (ins.error) {
    // rollback orphaned object
    await db().storage.from(BUCKET).remove([storagePath]);
    return { error: ins.error };
  }
  return { data: { ...ins.data, public_url: pub.publicUrl } };
}

// Replace an existing asset's file: upload new object, update row, delete old.
export async function replaceAssetFile(asset, file) {
  const vErr = validateImage(file);
  if (vErr) return { error: { message: vErr } };
  const up = await uploadAsset(file, {
    category: asset.storage_path.split('/')[0] || 'misc',
    sectionTag: asset.section_tag, altText: asset.alt_text,
    personId: asset.person_id, teamId: asset.team_id,
  });
  if (up.error) return up;
  const oldPath = asset.storage_path;
  const upd = await api.update('media_assets', asset.id, {
    storage_path: up.data.storage_path,
    filename: file.name, mime_type: file.type, size_bytes: file.size,
    width: null, height: null,
  });
  if (upd.error) {
    // keep the original asset + file intact; clean up only the new upload
    await api.remove('media_assets', up.data.id);
    await db().storage.from(BUCKET).remove([up.data.storage_path]);
    return { error: upd.error };
  }
  // swap succeeded — remove the temp row and the old storage object
  await api.remove('media_assets', up.data.id);
  await db().storage.from(BUCKET).remove([oldPath]);
  return upd;
}

export async function deleteAsset(asset) {
  // guard: check references first
  const [{ count: pc }, { count: tc }] = await Promise.all([
    db().from('people').select('id', { count: 'exact', head: true }).eq('image_asset_id', asset.id),
    db().from('champion_teams').select('id', { count: 'exact', head: true }).eq('image_asset_id', asset.id),
  ]);
  if ((pc || 0) + (tc || 0) > 0) {
    return { error: { message: `Asset is assigned to ${pc + tc} record(s) — unassign it first` } };
  }
  const del = await api.remove('media_assets', asset.id);
  if (del.error) return { error: del.error };
  await db().storage.from(BUCKET).remove([asset.storage_path]);
  return { data: true };
}

export function publicUrl(asset) {
  if (!asset) return null;
  return db().storage.from(BUCKET).getPublicUrl(asset.storage_path).data.publicUrl;
}

// ── misc ─────────────────────────────────────────────────────────────────────
export function serverOffset() {
  // returns a promise resolving to {offset} — serverNow - clientNow
  return api.rpc('server_now').then(({ data, error }) => {
    if (error || !data) return { offset: 0 };
    return { offset: new Date(data).getTime() - Date.now() };
  });
}

export { toast };
