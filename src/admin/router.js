// Hash router + app shell (sidebar, topbar, logout).
import { supabase } from '../lib/supabase.js';
import { el } from './ui.js';
import { renderDashboard } from './modules/dashboard.js';
import { renderMedia } from './modules/media.js';
import { renderPeople } from './modules/people.js';
import { renderJourney } from './modules/journey.js';
import { renderProblem } from './modules/problem.js';
import { renderTimer } from './modules/timer.js';
import { renderChampions } from './modules/champions.js';

const ROUTES = {
  '': { title: 'Dashboard', render: renderDashboard },
  'media': { title: 'Media Manager', render: renderMedia },
  'people': { title: 'People Manager', render: renderPeople },
  'journey': { title: 'Event Journey', render: renderJourney },
  'problem': { title: 'Problem Statement', render: renderProblem },
  'timer': { title: 'Timer Control', render: renderTimer },
  'champions': { title: 'Champions', render: renderChampions },
};

const NAV = [
  ['', '◈', 'Dashboard'],
  ['media', '▣', 'Media'],
  ['people', '☺', 'People'],
  ['journey', '➤', 'Journey'],
  ['problem', '?', 'Problem'],
  ['timer', '◷', 'Timer'],
  ['champions', '♛', 'Champions'],
];

export function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [page, ...rest] = hash.split('?');
  const key = rest.length ? page : (page || '');
  const r = ROUTES[key] || ROUTES[''];
  const params = new URLSearchParams(rest.join('?'));

  const root = document.getElementById('root');
  root.innerHTML = '';

  const navBtns = NAV.map(([k, ico, label]) =>
    el('button', {
      class: `nav-btn${(key === k || (!key && k === '')) ? ' active' : ''}`,
      onclick: () => { location.hash = '#' + k; },
    },
      el('span', { class: 'ico' }, ico), label)
  );

  const shell = el('div', { id: 'app' },
    el('aside', { class: 'sidebar' },
      el('div', { class: 'brand' }, 'PIXEL ', el('span', {}, 'CRAFT')),
      ...navBtns,
      el('div', { class: 'sidebar-foot' }, 'Admin console v2.0')
    ),
    el('main', { class: 'main' },
      el('div', { class: 'topbar' },
        el('div', {},
          el('h1', {}, r.title),
          el('div', { class: 'sub' }, 'Pixel Craft event management')
        ),
        el('div', { class: 'btn-row' },
          el('a', { class: 'btn ghost', href: '/', target: '_blank', rel: 'noopener' }, 'View site ↗'),
          el('button', { class: 'btn', onclick: logout }, 'Sign out')
        )
      ),
      el('div', { id: 'page' })
    )
  );
  root.appendChild(shell);
  r.render(document.getElementById('page'), params);
}

async function logout() {
  await supabase.auth.signOut();
  location.href = '/admin/';
}
