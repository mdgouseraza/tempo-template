// PIXEL CRAFT — Problem Statement lock/unlock.
// Locked (default): content is NEVER fetched — public_problem_content()
// returns NULL anyway; we also keep the drag UI disabled and cleared.
// Unlocked: fetch via the security-definer RPC only, then populate panels.
// Fails closed: any error → locked state.
import { fetchProblemSettings, fetchProblemContent, esc } from '../lib/api.js';

const FALLBACK = {
  pBadge: '— Problem Statement —',
  pTitle: 'EVENT PROBLEM STATEMENT',
  pBody: '[Problem statement description — to be supplied by the organisers.]',
  pDetails: [],
  pExtra: '',
  gBadge: '— Guidance —',
  gTitle: 'GUIDANCE',
  gBody: '[Guidance content — to be supplied by the organisers.]',
  gSteps: [],
};

function setHeading(heading) {
  const h2 = document.querySelector('#s9b h2.d');
  if (!h2 || !heading) return;
  // Preserve the two-tone design: last word stays bloodmoon-red.
  const words = heading.trim().split(/\s+/);
  if (words.length > 1) {
    const last = words.pop();
    h2.innerHTML = esc(words.join(' ')).replace(/\n/g, '<br>') +
      '<br><span style="color:var(--bloodmoon-red)">' + esc(last) + '</span>';
  } else {
    h2.textContent = heading;
  }
}

function setIntro(text) {
  const p = document.querySelector('#s9b h2.d + p');
  if (p && text) p.textContent = text;
}

function lockUI(locked) {
  if (window.__pcProblemLock) window.__pcProblemLock(locked);
}

function renderFallback() {
  if (window.__pcProblemRender) window.__pcProblemRender({ ...FALLBACK });
}

export async function hydrateProblem() {
  const settings = await fetchProblemSettings();
  // Unpublished row → RLS hides it → settings null → locked fallback.
  if (!settings || !settings.is_published || !settings.is_unlocked) {
    renderFallback();
    lockUI(true);
    return;
  }
  setHeading(settings.heading);
  setIntro(settings.introduction);

  const content = await fetchProblemContent();
  if (!content) {
    // Unlocked flag seen but content read failed → fail closed.
    renderFallback();
    lockUI(true);
    return;
  }
  if (window.__pcProblemRender) {
    window.__pcProblemRender({
      ...FALLBACK,
      pTitle: 'EVENT PROBLEM STATEMENT',
      pBody: content.content || FALLBACK.pBody,
      gBody: content.guidance || FALLBACK.gBody,
    });
  }
  lockUI(false);
}
