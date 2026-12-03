// Shared admin UI helpers — DOM builders, toasts, modals, confirm.

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(c));
  }
  return node;
}

export function toast(msg, type = 'info', ms = 3800) {
  const zone = document.getElementById('toasts');
  const t = el('div', { class: `toast ${type}` }, msg);
  zone.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, ms);
}

export function openModal(contentNode, { wide = false } = {}) {
  const bg = el('div', { class: 'modal-bg' });
  const modal = el('div', { class: `modal${wide ? ' wide' : ''}` }, contentNode);
  bg.appendChild(modal);
  const close = () => bg.remove();
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) close(); });
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
  });
  bg._close = close;
  document.body.appendChild(bg);
  return bg;
}

export function confirmDialog(message, { danger = true, confirmLabel = 'Delete' } = {}) {
  return new Promise((resolve) => {
    const done = (v) => { bg.remove(); resolve(v); };
    const bg = openModal(el('div', {},
      el('h3', {}, 'Please confirm'),
      el('p', { class: 'muted' }, message),
      el('div', { class: 'foot' },
        el('button', { class: 'btn ghost', onclick: () => done(false) }, 'Cancel'),
        el('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => done(true) }, confirmLabel)
      )
    ));
    bg.addEventListener('mousedown', (e) => { if (e.target === bg) done(false); });
  });
}

export function field(labelText, inputNode, hint) {
  return el('div', {},
    el('label', {}, labelText),
    inputNode,
    hint ? el('div', { class: 'faint', style: 'font-size:.72rem;margin-top:.3rem' }, hint) : null
  );
}

export function textInput(value = '', attrs = {}) {
  return el('input', { type: 'text', value, ...attrs });
}

export function numInput(value = '', attrs = {}) {
  return el('input', { type: 'number', value, ...attrs });
}

export function textArea(value = '', attrs = {}) {
  const t = el('textarea', {}, value);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'style') t.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') t.addEventListener(k.slice(2), v);
    else t.setAttribute(k, v);
  }
  return t;
}

export function selectInput(options, value) {
  const s = el('select', {});
  for (const [v, label] of options) {
    const o = el('option', { value: v }, label);
    if (v === value) o.selected = true;
    s.appendChild(o);
  }
  return s;
}

export function pill(text, cls = '') {
  return el('span', { class: `pill ${cls}` }, text);
}

export function pubPill(isPublished) {
  return pill(isPublished ? 'Published' : 'Draft', isPublished ? 'pub' : 'draft');
}

export function loading(node) {
  node.innerHTML = '';
  node.appendChild(el('div', { class: 'empty', style: 'padding:2rem' },
    el('span', { class: 'spinner' }), ' Loading…'));
}

export function errBox(node, msg, retry) {
  node.innerHTML = '';
  node.appendChild(el('div', { class: 'notice err' },
    msg,
    retry ? el('div', { style: 'margin-top:.5rem' }, el('button', { class: 'btn sm', onclick: retry }, 'Retry')) : null));
}

export function fmtBytes(n) {
  if (!n && n !== 0) return '—';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}

export function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
