// Dashboard overview — live counts + timer/journey/problem status.
import { el, loading, errBox, pill, fmtDate } from '../ui.js';

export async function renderDashboard(root) {
  loading(root);
  const { supabase } = await import('../../lib/supabase.js');

  const [people, media, rounds, teams, timer, ps] = await Promise.all([
    supabase.from('people').select('id', { count: 'exact', head: true }),
    supabase.from('media_assets').select('id', { count: 'exact', head: true }),
    supabase.from('event_rounds').select('*').order('sort_order'),
    supabase.from('champion_teams').select('id', { count: 'exact', head: true }),
    supabase.from('event_timer').select('*').eq('id', 1).single(),
    supabase.from('problem_statement_settings').select('*').eq('id', 1).single(),
  ]);

  const errs = [people, media, rounds, teams, timer, ps].filter(r => r.error);
  if (errs.length) { errBox(root, 'Could not load dashboard data: ' + errs[0].error.message, () => renderDashboard(root)); return; }

  const activeRound = (rounds.data || []).find(r => r.status === 'active');
  const t = timer.data;

  root.innerHTML = '';
  root.appendChild(el('div', { class: 'grid cols-4' },
    stat(people.count ?? 0, 'People records'),
    stat(media.count ?? 0, 'Media assets'),
    stat((rounds.data || []).length, 'Journey stages'),
    stat(teams.count ?? 0, 'Champion teams')
  ));

  root.appendChild(el('div', { class: 'grid cols-2', style: 'margin-top:1rem' },
    el('div', { class: 'card' },
      el('h2', {}, 'Event timer'),
      t ? el('dl', { class: 'kv' },
        el('dt', {}, 'State'), el('dd', {}, pill(t.state, t.state)),
        el('dt', {}, 'Target end'), el('dd', {}, fmtDate(t.target_end)),
        el('dt', {}, 'Duration'), el('dd', {}, t.duration_seconds ? t.duration_seconds + ' s' : '—')
      ) : el('p', { class: 'muted' }, 'Timer record missing — run seed.sql'),
      el('div', { style: 'margin-top:.8rem' }, el('a', { class: 'btn sm', href: '#/timer' }, 'Manage timer →'))
    ),
    el('div', { class: 'card' },
      el('h2', {}, 'Event journey'),
      activeRound
        ? el('p', {}, 'Active stage: ', pill(activeRound.title, 'active'), ' ', el('span', { class: 'muted' }, `(${activeRound.slug})`))
        : el('p', { class: 'muted' }, 'No stage currently active.'),
      el('div', { style: 'margin-top:.8rem' }, el('a', { class: 'btn sm', href: '#/journey' }, 'Manage journey →'))
    ),
    el('div', { class: 'card' },
      el('h2', {}, 'Problem statement'),
      ps.data ? el('dl', { class: 'kv' },
        el('dt', {}, 'Permission'), el('dd', {}, pill(ps.data.is_unlocked ? 'Unlocked' : 'Locked', ps.data.is_unlocked ? 'unlocked' : 'locked')),
        el('dt', {}, 'Published'), el('dd', {}, pill(ps.data.is_published ? 'Yes' : 'No', ps.data.is_published ? 'pub' : 'draft'))
      ) : null,
      el('div', { style: 'margin-top:.8rem' }, el('a', { class: 'btn sm', href: '#/problem' }, 'Manage problem →'))
    ),
    el('div', { class: 'card' },
      el('h2', {}, 'Quick actions'),
      el('div', { class: 'btn-row' },
        el('a', { class: 'btn sm', href: '#/media' }, '+ Upload media'),
        el('a', { class: 'btn sm', href: '#/people' }, '+ Add person'),
        el('a', { class: 'btn sm', href: '#/champions' }, '+ Add team')
      )
    )
  ));
}

function stat(n, label) {
  return el('div', { class: 'stat' },
    el('div', { class: 'num' }, String(n)),
    el('div', { class: 'lbl' }, label));
}
