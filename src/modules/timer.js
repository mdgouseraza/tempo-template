// PIXEL CRAFT — live countdown for #s10.
// Server-authoritative: remaining = target_end − (clientNow + offset),
// where offset is learned from the server_now() RPC. Recomputed every tick
// from the absolute timestamp, so refresh/late-join/pause/resume converge.
import { fetchTimer, isLive } from '../lib/api.js';

const tmEl = () => document.getElementById('tm');
let timer = null;
let current = null;

function fmt(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(h)}:${p(m)}:${p(r)}`;
}

function remainingSeconds() {
  if (!current) return null;
  const serverNow = Date.now() + (current.offsetMs || 0);
  if (current.target_end && (current.state === 'running' || current.state === 'paused')) {
    return (new Date(current.target_end).getTime() - serverNow) / 1000;
  }
  if (current.state === 'finished') return 0;
  return null; // idle → keep whatever the page shows
}

function tick() {
  const el = tmEl();
  if (!el || !current) return;
  const rem = remainingSeconds();
  if (rem !== null) el.textContent = fmt(rem);
}

async function refresh() {
  if (!isLive()) return;
  const row = await fetchTimer();
  if (row) {
    current = row;
    tick();
  }
}

export function hydrateTimer() {
  if (!tmEl() || !isLive()) return;
  refresh();
  if (!timer) timer = setInterval(() => { tick(); }, 500);
}

export function onTimerEvent() { refresh(); }
