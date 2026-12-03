// PIXEL CRAFT — Event Journey hydration.
// The s6 inline script exposes window.__pcJourneyApply(statuses) which maps
// DB status → lit/done/active classes. Scroll pinning was removed; the rail
// now reflects live event_rounds status only.
import { fetchRounds } from '../lib/api.js';

const SLUG_ORDER = ['round_01', 'round_02', 'break', 'surprise_round'];

export async function hydrateJourney() {
  const rows = await fetchRounds();
  if (!rows || !rows.length || !window.__pcJourneyApply) return;
  // Fixed 4-stage layout: sort_order 1..4 → rail items 0..3
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const statuses = SLUG_ORDER.map((slug, i) => {
    const r = bySlug.get(slug) || rows.find((x) => x.sort_order === i + 1);
    return r
      ? { status: r.status, title: (r.title || '').toUpperCase() }
      : { status: 'upcoming', title: '' };
  });
  window.__pcJourneyApply(statuses);
  renderAnnouncement(rows);
}

function renderAnnouncement(rows) {
  let el = document.getElementById('tlAnnounce');
  const text = (rows.find((r) => r.status === 'active') || rows.find((r) => r.announcement) || {})
    .announcement;
  if (!text) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'tlAnnounce';
    el.className = 'tl-announce';
    const tag = document.querySelector('#s6 > .tag');
    (tag ? tag.after(el) : document.querySelector('#s6 .tl')?.before(el));
  }
  el.textContent = text;
}
