// PIXEL CRAFT — People hydration: HOD lead card, faculty/student card grids,
// volunteer marquee tiles. Updates DOM in place; static HTML is the fallback.
import { esc, br } from '../lib/api.js';

const CARD_SKINS = ['card--rengoku', 'card--madara', 'card--obito'];

function cardHTML(p, i, kind) {
  const isFaculty = kind === 'faculty';
  const badge = esc(p.role_label || (isFaculty ? 'Faculty Coordinator' : 'Student Coordinator'));
  const sub = p.subtitle || p.detail;
  const dept = isFaculty ? (p.detail || '') : '';
  const chips = [p.subtitle, isFaculty ? 'FACULTY' : 'STUDENT'].filter(Boolean);
  return `<div class="card ${CARD_SKINS[i % CARD_SKINS.length]}" data-h data-person-id="${esc(p.id)}">
  <div class="card-img-wrap">
    ${p.image_url
      ? `<img src="${esc(p.image_url)}" alt="${esc(p.image_alt || p.name)}" class="card-img card-img--photo" loading="lazy">`
      : ''}
  </div>
  <div class="card-overlay">
    <span class="card-badge">${badge}</span>
    <h3 class="card-title">${esc((p.name || '').toUpperCase())}</h3>
    ${sub ? `<p class="card-sub">${br(sub)}</p>` : ''}
    ${dept ? `<p class="card-dept">${br(dept)}</p>` : ''}
    <div class="card-meta">${chips.map((c) => `<span class="card-chip">${esc(c)}</span>`).join('')}</div>
  </div>
</div>`;
}

// Rebuild a .cards grid keeping the decorative centre card in the middle.
function renderGrid(sectionSel, people, kind) {
  const cardsEl = document.querySelector(`${sectionSel} .cards`);
  if (!cardsEl) return;
  const center = cardsEl.querySelector('.card--center');
  const n = people.length;
  const mid = Math.ceil(n / 2);
  const left = people.slice(0, mid);
  const right = people.slice(mid);
  let html = left.map((p, i) => cardHTML(p, i, kind)).join('');
  html += center ? center.outerHTML : '';
  html += right.map((p, i) => cardHTML(p, mid + i, kind)).join('');
  cardsEl.innerHTML = html;
}

function renderHod(hod) {
  const img = document.querySelector('#s4 .lead-img');
  const name = document.querySelector('#s4 .hod-name');
  const role = document.querySelector('#s4 .hod-role');
  const univ = document.querySelector('#s4 .hod-univ');
  if (img && hod.image_url) { img.src = hod.image_url; img.alt = hod.image_alt || hod.name; }
  if (name) name.textContent = (hod.name || '').toUpperCase();
  if (role) role.textContent = hod.role_label || '';
  if (univ) univ.textContent = hod.subtitle || hod.detail || '';
}

const VOLUNTEER_BG = [
  'assets/backgrounds/madara-susanoo.png',
  'assets/backgrounds/obito-bloodmoon.png',
  'assets/backgrounds/rengoku-flame.png',
];
const VOLUNTEER_FILTERS = ['', 'hue-rotate(90deg) contrast(1.2)', 'saturate(1.5)', 'contrast(1.3) brightness(1.1)'];

function tileHTML(p, i) {
  const num = String(i + 1).padStart(2, '0');
  const bg = p && p.image_url ? p.image_url : VOLUNTEER_BG[i % VOLUNTEER_BG.length];
  const filter = VOLUNTEER_FILTERS[i % VOLUNTEER_FILTERS.length];
  const title = p ? (p.name || `VOLUNTEER ${num}`) : `VOLUNTEER ${num}`;
  const desc = p
    ? (p.detail || p.role_label || 'Volunteer profile — name and role to be announced.')
    : 'Volunteer profile — name and role to be announced.';
  return `<div class="tile" data-vol="${i}">
  <img src="${esc(bg)}" class="tile-bg" alt="" decoding="async"${filter ? ` style="filter:${filter}"` : ''} onerror="this.style.display='none'">
  <div class="tile-content"><p class="tile-tag">${num} &bull; Volunteer</p><h4 class="tile-title">${esc(title)}</h4><p class="tile-desc">${esc(desc)}</p></div>
</div>`;
}

// Rebuilds the base tile set to exactly the published volunteer count, then
// asks the marquee script to regenerate clones + loop tween. Works for any N.
function renderVolunteers(volunteers) {
  const section = document.getElementById('s5');
  const track = section && section.querySelector('.track');
  if (!track) return;
  let empty = section.querySelector('.vol-empty');
  if (!volunteers.length) {
    track.style.display = 'none';
    if (!empty) {
      empty = document.createElement('div');
      empty.className = 'vol-empty';
      empty.style.cssText = 'text-align:center;color:var(--ink-dim);padding:5rem 1rem;font-size:.95rem;letter-spacing:.06em;';
      empty.textContent = 'No volunteer profiles published yet.';
      section.appendChild(empty);
    }
    return;
  }
  if (empty) empty.remove();
  track.style.display = '';
  track.innerHTML = volunteers.map((p, i) => tileHTML(p, i)).join('');
  if (window.__pcMarqueeRebuild) window.__pcMarqueeRebuild();
}

export function hydratePeople(people) {
  if (!people) return; // fetch failed — keep static fallback
  const byCat = (c) => people.filter((p) => p.category === c).sort((a, b) => a.sort_order - b.sort_order);
  const hod = byCat('hod')[0];
  if (hod) renderHod(hod);
  const faculty = byCat('faculty');
  const students = byCat('student');
  const volunteers = byCat('volunteer');
  // Empty category → centre card only; deleted records disappear cleanly.
  renderGrid('#s3a', faculty, 'faculty');
  renderGrid('#s3b', students, 'student');
  renderVolunteers(volunteers);
  if (window.gsap && window.ScrollTrigger) ScrollTrigger.refresh();
}
