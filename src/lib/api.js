// PIXEL CRAFT — public data layer.
// All reads go through the anon key; RLS decides what is visible.
// Every function returns null/[] on failure so callers keep static fallback.
import { supabase } from './supabase.js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
export const isLive = () => supabase !== null;

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Plain text → safe HTML with single newlines rendered as <br>
export const br = (s) => esc(s).replace(/\n/g, '<br>');

export const mediaUrl = (asset) =>
  asset && asset.storage_path
    ? `${SUPABASE_URL}/storage/v1/object/public/media/${asset.storage_path}`
    : null;

async function safe(promise) {
  try {
    const { data, error } = await promise;
    if (error) throw error;
    return data;
  } catch (e) {
    console.warn('[pixel-craft] fetch failed:', e.message || e);
    return null;
  }
}

export async function fetchMediaMap() {
  const rows = await safe(supabase.from('media_assets')
    .select('id, storage_path, alt_text').eq('is_published', true));
  const map = new Map();
  (rows || []).forEach((r) => map.set(r.id, r));
  return map;
}

export async function fetchPeople() {
  const [rows, media] = await Promise.all([
    safe(supabase.from('people')
      .select('*').eq('is_published', true).order('sort_order')),
    fetchMediaMap(),
  ]);
  if (!rows) return null;
  return rows.map((p) => ({
    ...p,
    image_url: mediaUrl(media.get(p.image_asset_id)),
    image_alt: (media.get(p.image_asset_id) || {}).alt_text || p.name,
  }));
}

export async function fetchRounds() {
  const rows = await safe(supabase.from('event_rounds')
    .select('*').eq('is_published', true).order('sort_order'));
  return rows || null;
}

export async function fetchTimer() {
  const [row, nowRes] = await Promise.all([
    safe(supabase.from('event_timer').select('*').eq('id', 1).maybeSingle()),
    safe(supabase.rpc('server_now')),
  ]);
  if (!row) return null;
  // serverNow (ms epoch) minus client now → clock offset for drift-free display
  const serverNow = nowRes ? new Date(nowRes).getTime() : Date.now();
  return { ...row, offsetMs: serverNow - Date.now() };
}

export async function fetchProblemSettings() {
  const row = await safe(supabase.from('problem_statement_settings')
    .select('*').eq('id', 1).maybeSingle());
  return row || null;
}

// The ONLY public path to hidden content — returns [] while locked/unpublished.
export async function fetchProblemContent() {
  const rows = await safe(supabase.rpc('public_problem_content'));
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

export async function fetchChampions() {
  const [teams, members, media] = await Promise.all([
    safe(supabase.from('champion_teams')
      .select('*').eq('is_published', true).order('sort_order')),
    safe(supabase.from('champion_members').select('*').order('sort_order')),
    fetchMediaMap(),
  ]);
  if (!teams) return null;
  const byTeam = new Map();
  (members || []).forEach((m) => {
    byTeam.set(m.team_id, [...(byTeam.get(m.team_id) || []), m]);
  });
  return teams.map((t) => ({
    ...t,
    image_url: mediaUrl(media.get(t.image_asset_id)),
    members: byTeam.get(t.id) || [],
  }));
}

// ── Realtime ────────────────────────────────────────────────────────────────
// One shared channel, filtered postgres_changes per table.
// onEvent(table) fires for any change; caller decides what to refetch.
export function subscribeSite(onEvent, onStatus) {
  if (!supabase) return null;
  const tables = [
    'people', 'media_assets', 'event_rounds', 'event_timer',
    'problem_statement_settings', 'champion_teams', 'champion_members',
  ];
  let channel = supabase.channel('site-content');
  tables.forEach((table) => {
    channel = channel.on('postgres_changes',
      { event: '*', schema: 'public', table },
      (payload) => onEvent(table, payload));
  });
  channel.subscribe((status) => {
    if (onStatus) onStatus(status);
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onEvent('__resync__');
  });
  return channel;
}
