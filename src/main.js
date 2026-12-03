// PIXEL CRAFT — public site boot.
// Hydrates DOM from Supabase (anon key, RLS-gated), then keeps it live via
// one realtime channel. Every module keeps the static HTML as fallback:
// if Supabase is unreachable or a fetch fails, the approved design stays.
import { isSupabaseConfigured } from './lib/supabase.js';
import { fetchPeople, fetchChampions, subscribeSite } from './lib/api.js';
import { hydratePeople } from './modules/people.js';
import { hydrateJourney } from './modules/journey.js';
import { hydrateProblem } from './modules/problem.js';
import { hydrateTimer, onTimerEvent } from './modules/timer.js';
import { hydrateChampions } from './modules/champions.js';

// Each refresh re-fetches only what its table affects.
const refreshPeople = () => fetchPeople().then(hydratePeople);
const refreshChampions = () => fetchChampions().then(hydrateChampions);

const refreshers = {
  people: refreshPeople,
  event_rounds: hydrateJourney,
  event_timer: onTimerEvent,
  problem_statement_settings: hydrateProblem,
  champion_teams: refreshChampions,
  champion_members: refreshChampions,
  media_assets: () => Promise.all([refreshPeople(), refreshChampions()]),
};

let resyncTimer = null;
function schedule(fn) {
  // Debounce bursts of realtime events into one refetch.
  clearTimeout(resyncTimer);
  resyncTimer = setTimeout(
    () => Promise.resolve().then(fn).catch((e) => console.warn('[pixel-craft] refresh failed:', e)),
    250,
  );
}

function hydrateAll() {
  // Modules fetch their own data; failures inside keep static fallback.
  refreshPeople().catch(() => {});
  hydrateJourney().catch(() => {});
  hydrateProblem().catch(() => {});
  hydrateTimer();
  refreshChampions().catch(() => {});
}

function boot() {
  if (!isSupabaseConfigured()) {
    console.info('[pixel-craft] Supabase not configured — static fallback active');
    return;
  }
  hydrateAll();

  subscribeSite(
    (table) => {
      const fn = refreshers[table];
      if (fn) schedule(fn);
      else schedule(hydrateAll);
    },
    (status) => {
      if (status === 'SUBSCRIBED') console.info('[pixel-craft] realtime subscribed');
    },
  );

  // Catch events missed while the tab was hidden / socket was down.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') schedule(hydrateAll);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
