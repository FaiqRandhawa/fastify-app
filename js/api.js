/* Fastify — talks to the back end when it is there. If not (file:// or no server), the app runs on mock data. */
let LIVE = false;
async function probe() {
  if (!/^https?:/.test(location.protocol)) return false;
  try { const r = await fetch('/api/health', { cache: 'no-store' }); LIVE = r.ok && (await r.json()).ok === true; } catch { LIVE = false; }
  return LIVE;
}
async function api(method, url, body) {
  try {
    const r = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    let data = null; try { data = await r.json(); } catch { /* empty body */ }
    if (r.status === 401 && S.user && url !== '/login') { S.user = null; S.token = null; S.flash = (data && data.error) || 'Your session has ended. Please log in again.'; save(); replace('#/login'); }
    return { ok: r.ok, status: r.status, data: data || {}, error: data && data.error };
  } catch (e) { return { ok: false, status: 0, data: {}, error: 'No internet connection. Please check your connection and try again.' }; }
}
async function syncState() {
  const r = await api('GET', '/state'); if (!r.ok) return r;
  Object.assign(S, { routes: r.data.routes, bookings: r.data.bookings, notifs: r.data.notifs, profile: r.data.profile }); save(); return r;
}
