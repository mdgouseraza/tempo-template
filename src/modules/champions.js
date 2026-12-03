// PIXEL CRAFT — Champions podium hydration (#s11).
// Rebuilds .pod columns from published champion_teams + members.
// Display order: rank_position DESC left→right (rank 1 lands on the tall
// centre column, matching the approved two-podium design).
import { esc } from '../lib/api.js';

export function hydrateChampions(teams) {
  const pod = document.querySelector('#s11 .pod');
  if (!pod || !teams || !teams.length) return; // keep static fallback

  const ordered = [...teams].sort((a, b) => b.rank_position - a.rank_position);
  pod.innerHTML = ordered.map((t) => {
    const members = (t.members || []).map((m) => esc(m.name)).join(' · ');
    const logo = t.image_url
      ? ` style="--pod-img:url('${esc(t.image_url)}')"` : '';
    return `<div class="pod-col${t.image_url ? ' has-logo' : ''}"${logo}>
  <span class="pod-rank">${esc(t.rank_position)}</span>
  <span class="pod-name">${esc((t.name || '').toUpperCase())}</span>
  ${members ? `<span class="pod-members">${members}</span>` : ''}
</div>`;
  }).join('');
  if (window.gsap && window.ScrollTrigger) ScrollTrigger.refresh();
}
