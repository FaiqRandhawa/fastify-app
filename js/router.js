/* Fastify — tiny hash router with loading, offline and error handling. */
const ROUTES = [];
let CUR = null, TOKEN = 0, HANDLERS = {};
const $ = s => document.querySelector(s);
function def(path, d) {
  const keys = []; const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  ROUTES.push({ re, keys, d });
}
const navigate = h => { if (location.hash === h) render(); else location.hash = h; };
const replace = h => { location.replace(location.pathname + location.search + h); };

function mount(v) {
  const root = $('#screen'); HANDLERS = v;
  root.innerHTML = v.html;
  root.scrollTop = 0;
  const body = root.querySelector('.body'); if (body) body.scrollTop = 0;
  root.onclick = e => {
    const g = e.target.closest('[data-go]'); if (g) { navigate(g.dataset.go); return; }
    const a = e.target.closest('[data-act]'); if (a && HANDLERS.acts && HANDLERS.acts[a.dataset.act]) HANDLERS.acts[a.dataset.act](a, e);
  };
  root.oninput = e => { const t = e.target.closest('[data-in]'); if (t && HANDLERS.ins && HANDLERS.ins[t.dataset.in]) HANDLERS.ins[t.dataset.in](t, e); };
  root.onfocusout = e => { const t = e.target.closest('[data-blur]'); if (t && HANDLERS.blurs && HANDLERS.blurs[t.dataset.blur]) HANDLERS.blurs[t.dataset.blur](t, e); };
  if (v.after) v.after(root);
}
function setErr(id, msg, hint) {
  const input = document.getElementById(id), box = document.getElementById(id + '-m'); if (!input || !box) return;
  input.classList.toggle('err', !!msg);
  if (msg) { input.setAttribute('aria-invalid', 'true'); box.innerHTML = `<div class="errmsg">${icon('error')}<span>${esc(msg)}</span></div>`; }
  else { input.removeAttribute('aria-invalid'); box.innerHTML = hint ? `<div class="hint">${esc(hint)}</div>` : ''; }
}
const val = id => (document.getElementById(id) || {}).value || '';

function noInternet(ctx) {
  return {
    html: `<main class="body center">${state({ ic: 'warn', tone: 'bad', title: 'No internet connection', msg: 'Check your Wi-Fi or mobile data and try again. Your saved bookings are still available.',
      actions: btn('Try again', { act: 'retry' }) + btn('View saved bookings', { cls: 'text', go: '#/bookings' }) })}</main>`,
    acts: { retry: () => { if (isOffline()) ctx.refresh(); else if (ctx.hash.startsWith('#/state/')) history.back(); else ctx.rerender(); } },
  };
}

async function render() {
  const my = ++TOKEN;
  const hash = location.hash || '#/splash';
  const path = hash.slice(1).split('?')[0];
  let m = null;
  for (const r of ROUTES) { const x = r.re.exec(path); if (x) { m = { r, p: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(x[i + 1])])) }; break; } }
  if (!m) { replace('#/home'); return; }
  const d = m.r.d;
  if (d.auth && !S.user) { replace('#/login'); return; }
  if (d.auth === 'admin' && S.user.role !== 'admin') { replace('#/home'); return; }
  if (d.auth === 'passenger' && S.user.role === 'admin') { replace('#/admin/routes'); return; }
  const ctx = { p: m.p, hash, rerender: render, refresh: () => paint(), go: navigate };
  CUR = { d, ctx };
  if (d.init) d.init(ctx);
  async function paint() {
    if (my !== TOKEN) return;
    const v = await d.view(ctx); if (my !== TOKEN) return; mount(v);
  }
  ctx.refresh = paint;
  if (d.data && d.data !== 'cached' && isOffline()) { mount(noInternet(ctx)); return; }
  if (d.loading) {
    mount({ html: d.loading(ctx) });
    await sleep(d.delay || 700); if (my !== TOKEN) return;
    if (d.data && d.err && (consume('serverError') || (d.flag && consume(d.flag)))) {
      const e = d.err(ctx);
      mount({ html: `${e.bar || ''}<main class="body center">${state({ ic: 'error', tone: 'bad', title: e.title, msg: e.msg, actions: btn(e.btn || 'Try again', { act: 'retry' }) })}</main>${e.nav ? nav(e.nav) : ''}`, acts: { retry: () => ctx.rerender() } });
      return;
    }
  }
  if (LIVE && S.user && (d.data || d.sync)) {
    const sr = await syncState(); if (my !== TOKEN) return;
    if (!sr.ok && sr.status !== 401 && d.data) {
      if (sr.status === 0) { mount(noInternet(ctx)); return; }
      if (d.err) { const e = d.err(ctx); mount({ html: `${e.bar || ''}<main class="body center">${state({ ic: 'error', tone: 'bad', title: e.title, msg: e.msg, actions: btn('Try again', { act: 'retry' }) })}</main>${e.nav ? nav(e.nav) : ''}`, acts: { retry: () => ctx.rerender() } }); return; }
    }
    if (!sr.ok && sr.status === 401) return;
  }
  await paint();
}
window.addEventListener('hashchange', render);
window.addEventListener('online', () => { if (CUR && CUR.d.data && CUR.ctx) render(); });
window.addEventListener('offline', () => { if (CUR && CUR.d.data) render(); });
