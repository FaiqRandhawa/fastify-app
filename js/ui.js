/* Fastify — small UI helpers that return HTML strings. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (n, cls = '') => `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;

function appbar({ title, back, root, bell }) {
  const left = back ? `<button class="iconbtn" data-go="${back}" aria-label="Back">${icon('arrow_back')}</button>` : '';
  const right = bell ? `<button class="iconbtn" data-go="#/notifications" aria-label="Notifications">${icon('bell')}</button>` : '';
  return `<header class="appbar ${root ? 'root' : ''}">${left}<h1>${esc(title)}</h1>${right}</header>`;
}
function nav(active) {
  const items = [['home', 'Home', '#/home', 'home'], ['routes', 'Routes', '#/routes', 'bus'], ['bookings', 'My Bookings', '#/bookings', 'ticket'], ['profile', 'Profile', '#/profile', 'person']];
  return `<nav class="nav" aria-label="Main">${items.map(([k, l, h, i]) =>
    `<button data-go="${h}" class="${k === active ? 'on' : ''}" ${k === active ? 'aria-current="page"' : ''}><span class="pill">${icon(i)}</span>${l}</button>`).join('')}</nav>`;
}
function btn(label, { cls = 'primary', act, go, id, disabled, loading } = {}) {
  const attrs = [act ? `data-act="${act}"` : '', go ? `data-go="${go}"` : '', id ? `id="${id}"` : '', disabled || loading ? 'disabled' : ''].join(' ');
  return `<button class="btn ${cls} ${loading ? 'loading' : ''}" ${attrs}>${loading ? icon('refresh', 'sm spin') + 'Processing…' : esc(label)}</button>`;
}
function field({ id, label, value = '', type = 'text', hint = '', error = '', ph = '', readonly, inputmode, autocomplete }) {
  return `<div class="field"><label for="${id}">${esc(label)}</label>
  <input class="input ${error ? 'err' : ''}" id="${id}" name="${id}" type="${type}" value="${esc(value)}" placeholder="${esc(ph)}" ${readonly ? 'readonly' : ''} ${inputmode ? `inputmode="${inputmode}"` : ''} ${autocomplete ? `autocomplete="${autocomplete}"` : 'autocomplete="off"'} data-in="${id}" data-blur="${id}" ${error ? `aria-invalid="true" aria-describedby="${id}-m"` : ''}>
  <div id="${id}-m">${error ? `<div class="errmsg">${icon('error')}<span>${esc(error)}</span></div>` : hint ? `<div class="hint">${esc(hint)}</div>` : ''}</div></div>`;
}
const chip = (t, cls = '') => `<span class="chip ${cls}">${esc(t)}</span>`;
const detail = (a, b, cls = '') => `<div class="detail ${cls}"><span>${esc(a)}</span><span>${b}</span></div>`;
const banner = (msg, cls = '') => `<div class="banner ${cls}" role="alert">${icon(cls === 'warn' ? 'clock' : 'error')}<span>${esc(msg)}</span></div>`;
const note = msg => `<div class="note">${icon('info')}<span>${esc(msg)}</span></div>`;
function state({ ic = 'ticket', tone = '', title, msg, actions = '' }) {
  return `<div class="state"><div class="circle ${tone}">${icon(ic)}</div><h2>${esc(title)}</h2><p class="muted">${esc(msg)}</p>${actions}</div>`;
}
function loader(msg, n = 2) {
  const sk = Array.from({ length: n }, () => '<div class="skel"><i style="width:60%"></i><i style="width:40%"></i><i style="width:25%"></i></div>').join('');
  return `${sk}<div class="loadmsg"><div class="circle">${icon('refresh', 'spin')}</div><span role="status">${esc(msg)}</span></div>`;
}
function shell({ title, back, root, bell, navKey, body, footer, center }) {
  return `${appbar({ title, back, root, bell })}<main class="body ${center ? 'center' : ''}">${body}</main>${footer ? `<div class="footer">${footer}</div>` : ''}${navKey ? nav(navKey) : ''}`;
}
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = icon('check') + `<span>${esc(msg)}</span>`;
  document.querySelector('.phone').appendChild(t); setTimeout(() => t.remove(), 2600);
}
function dialog({ title, msg, buttons }) {
  const el = document.createElement('div'); el.className = 'scrim';
  el.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2 class="h2">${esc(title)}</h2><p class="muted">${esc(msg)}</p>
  <div class="stack">${buttons.map((b, i) => `<button class="btn ${b.cls || 'primary'}" data-d="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; el.remove(); const f = buttons[+b.dataset.d].run; if (f) f(); });
  document.querySelector('.phone').appendChild(el);
  const first = el.querySelector('button'); if (first) first.focus();
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
