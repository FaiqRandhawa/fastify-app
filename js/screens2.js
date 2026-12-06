/* Fastify — screens part 2: notifications, profile, help, admin, demo settings. */

def('/notifications', {
  auth: 'passenger', data: 'cached', delay: 500,
  loading: () => shell({ title: 'Notifications', back: '#/home', body: loader('Loading notifications…', 2) }),
  view(ctx) {
    const list = S.notifs;
    const ic = t => t === 'delay' ? 'clock' : t === 'booking' ? 'check' : 'bell';
    return {
      html: shell({
        title: 'Notifications', back: '#/home',
        body: S.demo.notifDenied ? banner('Notifications are turned off. Turn them on in your phone settings to get delay alerts.', 'warn') : '' +
          '',
        footer: '',
      }).replace('</main>', (list.length ? list.map(n => `<div class="card notif ${n.type === 'delay' ? 'delay' : ''}"><div class="ic ${n.type === 'booking' ? 'ok' : n.type === 'delay' ? 'warn' : ''}">${icon(ic(n.type))}</div>
        <div class="grow"><div class="med">${esc(n.title)}${n.read ? '' : ' <span class="chip" style="padding:0 8px">New</span>'}</div><div class="muted sm">${esc(n.text)}</div><div class="cap muted">${esc(n.time)}</div></div></div>`).join('') + btn('Mark all as read', { cls: 'secondary', act: 'read' })
        : state({ ic: 'bell', title: 'No notifications yet', msg: 'Delay alerts and booking updates will appear here.' })) + '</main>'),
      acts: { read: async () => { S.notifs.forEach(n => n.read = true); if (LIVE) await api('POST', '/notifications/read'); save(); ctx.refresh(); toast('All notifications marked as read'); } },
    };
  },
});

def('/profile', {
  auth: 'passenger', sync: true,
  init(ctx) { ctx.err = {}; ctx.top = ''; },
  view(ctx) {
    const p = S.profile, e = ctx.err || {};
    return {
      html: shell({
        title: 'Profile', root: true, navKey: 'profile',
        body: `<div class="row"><div class="logo" style="width:56px;height:56px;margin:0;background:var(--primary);color:#fff;flex:none">${icon('person')}</div><div><h3>${esc(S.user.name)}</h3><div class="muted sm">${esc(S.user.id)}</div></div></div>
        ${ctx.top ? banner(ctx.top) : ''}
        ${field({ id: 'phone', label: 'Phone number', value: p.phone, inputmode: 'tel', error: e.phone, hint: 'Example: 0300 1234567' })}
        ${field({ id: 'email', label: 'Email', value: p.email, type: 'email', error: e.email })}
        ${btn('Save changes', { act: 'save' })}
        <div class="stack" style="margin-top:8px">${btn('Help and FAQ', { cls: 'secondary', go: '#/help' })}${btn('Demo settings', { cls: 'text', go: '#/demo' })}${btn('Log out', { cls: 'danger-o', act: 'out' })}</div>`,
      }),
      blurs: {
        phone: t => setErr('phone', /^[0-9 +\-]{10,15}$/.test(t.value.trim()) ? '' : 'Enter a valid phone number, for example 0300 1234567.'),
        email: t => setErr('email', /^\S+@\S+\.\S+$/.test(t.value.trim()) ? '' : 'Enter a valid email, for example name@example.com.'),
      },
      acts: {
        save: async () => {
          const ph = val('phone').trim(), em = val('email').trim(), err = {};
          if (!/^[0-9 +\-]{10,15}$/.test(ph)) err.phone = 'Enter a valid phone number, for example 0300 1234567.';
          if (!/^\S+@\S+\.\S+$/.test(em)) err.email = 'Enter a valid email, for example name@example.com.';
          p.phone = ph; p.email = em;
          if (Object.keys(err).length) { ctx.err = err; ctx.top = ''; ctx.refresh(); return; }
          if (isOffline()) { ctx.err = {}; ctx.top = 'No internet connection. Your changes are not saved.'; ctx.refresh(); return; }
          if (LIVE) { const r = await api('PUT', '/profile', { phone: ph, email: em }); if (!r.ok) { ctx.err = {}; ctx.top = r.error || 'We could not save your changes. Please try again.'; ctx.refresh(); return; } ctx.err = {}; ctx.top = ''; save(); ctx.refresh(); toast('Profile saved'); return; }
          await sleep(500);
          if (consume('serverError')) { ctx.err = {}; ctx.top = 'We could not save your changes. Please try again.'; ctx.refresh(); return; }
          ctx.err = {}; ctx.top = ''; save(); ctx.refresh(); toast('Profile saved');
        },
        out: () => dialog({ title: 'Log out?', msg: 'You will need to log in again to book a seat.', buttons: [{ label: 'Log out', cls: 'danger', run: () => { S.user = null; S.token = null; save(); navigate('#/login'); } }, { label: 'Stay logged in', cls: 'secondary' }] }),
      },
    };
  },
});

const FAQ = [
  ['How do I book a seat?', 'Open Routes, choose a route, tap a free seat, then confirm. You get a booking reference like FST-1042.'],
  ['How do I cancel a booking?', 'Open My Bookings, tap the trip, then tap Cancel booking. Cancelling is free until 1 hour before departure.'],
  ['Where is my bus?', 'Open your booking and tap Track bus. You can see the bus and how many minutes are left to your stop.'],
  ['What if my bus is late?', 'We send a delay alert. You can also see the new pickup time in Track bus.'],
  ['How do I pay?', 'Pay the fare on the bus or at the transport office. The app does not take payments.'],
  ['I forgot my password', 'Please visit the transport office with your student card to get a new password.'],
];
def('/help', {
  auth: true,
  init(ctx) { ctx.q = ''; ctx.open = -1; },
  view(ctx) {
    const back = S.user.role === 'admin' ? '#/admin/routes' : '#/profile';
    const q = ctx.q.trim().toLowerCase();
    const list = FAQ.map((f, i) => [f, i]).filter(([f]) => !q || (f[0] + f[1]).toLowerCase().includes(q));
    return {
      html: shell({
        title: 'Help and FAQ', back,
        body: `<div class="field"><label for="q">Search help</label><input class="input" id="q" data-in="q" value="${esc(ctx.q)}" placeholder="Type a word, e.g. cancel" autocomplete="off"></div>
        <div id="faq">${faqHtml(list, ctx.open)}</div>`,
      }),
      ins: { q: t => { ctx.q = t.value; const qq = t.value.trim().toLowerCase(); document.getElementById('faq').innerHTML = faqHtml(FAQ.map((f, i) => [f, i]).filter(([f]) => !qq || (f[0] + f[1]).toLowerCase().includes(qq)), ctx.open); } },
      after(root) { root.onclick = e => { const g = e.target.closest('[data-go]'); if (g) return navigate(g.dataset.go); const a = e.target.closest('[data-i]'); if (a) { ctx.open = ctx.open === +a.dataset.i ? -1 : +a.dataset.i; document.getElementById('faq').innerHTML = faqHtml(FAQ.map((f, i) => [f, i]).filter(([f]) => !ctx.q.trim() || (f[0] + f[1]).toLowerCase().includes(ctx.q.trim().toLowerCase())), ctx.open); } }; },
    };
  },
});
function faqHtml(list, open) {
  if (!list.length) return state({ ic: 'info', title: 'No results', msg: 'Try a different word, or visit the transport office for help.' });
  return list.map(([f, i]) => `<div class="card acc" style="margin-bottom:8px"><button data-i="${i}" aria-expanded="${open === i}" style="width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:48px" class="med"><span>${esc(f[0])}</span>${icon(open === i ? 'up' : 'down')}</button>${open === i ? `<p class="muted" style="margin-top:8px">${esc(f[1])}</p>` : ''}</div>`).join('');
}

/* Admin */
const adminShell = (title, body, footer, back) => `${appbar({ title, back, root: !back })}<main class="body">${body}</main>${footer ? `<div class="footer">${footer}</div>` : ''}${back ? '' : `<nav class="nav"><button class="on"><span class="pill">${icon('bus')}</span>Routes</button><button data-go="#/help"><span class="pill">${icon('info')}</span>Help</button><button data-act="out"><span class="pill">${icon('lock')}</span>Log out</button></nav>`}`;
def('/admin/routes', {
  auth: 'admin', data: true, delay: 600,
  loading: () => adminShell('Manage routes', loader('Loading routes…', 3)),
  view(ctx) {
    return {
      html: adminShell('Manage routes', `<p class="muted">Turn a route off to hide it from students.</p>` + S.routes.map(r => `<div class="card"><div class="row" style="justify-content:space-between"><h3>${esc(r.from)} → ${esc(r.to)}</h3>${r.active ? chip('Active', 'ok') : chip('Off', 'bad')}</div>
        <div class="muted sm">${esc(r.time)} · Rs ${r.fare} · ${seatsLeft(r.id)} seats left</div>
        <div class="row" style="margin-top:8px"><button class="btn secondary" style="height:40px" data-go="#/admin/edit/${r.id}">Edit</button><button class="btn ${r.active ? 'danger-o' : 'primary'}" style="height:40px" data-act="tog" data-id="${r.id}">${r.active ? 'Turn off' : 'Turn on'}</button></div></div>`).join('')),
      acts: {
        tog: async a => { const r = getRoute(a.dataset.id); const nv = !r.active; if (LIVE) { const x = await api('PUT', '/routes/' + r.id, { active: nv }); if (!x.ok) { toast(x.error || 'Could not change the route.'); return; } } r.active = nv; save(); ctx.refresh(); toast(r.active ? 'Route is on' : 'Route is off'); },
        out: () => { S.user = null; S.token = null; save(); navigate('#/login'); },
      },
    };
  },
});
def('/admin/edit/:id', {
  auth: 'admin',
  init(ctx) { ctx.err = {}; },
  view(ctx) {
    const r = getRoute(ctx.p.id), e = ctx.err;
    return {
      html: adminShell('Edit route', `<h3>${esc(r.from)} → ${esc(r.to)}</h3>
        ${field({ id: 'time', label: 'Departure time', value: r.time, error: e.time, hint: 'Example: 7:30 AM' })}
        ${field({ id: 'fare', label: 'Fare (Rs)', value: String(r.fare), inputmode: 'numeric', error: e.fare, hint: 'Whole number, for example 100' })}`,
        btn('Save route', { act: 'save' }), '#/admin/routes'),
      acts: {
        async save() {
          const t = val('time').trim(), f = val('fare').trim(), err = {};
          if (!/^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/i.test(t)) err.time = 'Use a time like 7:30 AM.';
          if (!/^\d{1,4}$/.test(f) || +f < 1) err.fare = 'Enter the fare as a whole number, for example 100.';
          if (Object.keys(err).length) { ctx.err = err; r.time = t || r.time; ctx.refresh(); return; }
          if (LIVE) { const x = await api('PUT', '/routes/' + r.id, { time: t, fare: +f }); if (!x.ok) { ctx.err = { time: x.error }; ctx.refresh(); return; } }
          r.time = t.toUpperCase(); r.fare = +f; save(); navigate('#/admin/routes'); setTimeout(() => toast('Route saved'), 300);
        },
      },
    };
  },
});

/* Demo settings (for the demo video) */
def('/demo', {
  view(ctx) {
    const items = [['payFail', 'Next booking fails'], ['seatTaken', 'Next seat is already taken'], ['cancelFail', 'Next cancel fails'], ['departed', 'Bus has already left (cancel)'], ['trackFail', 'Next bus tracking fails'], ['serverError', 'Next screen shows a server error'], ['offline', 'Pretend there is no internet'], ['notifDenied', 'Notifications turned off']];
    return {
      html: `${appbar({ title: 'Demo settings', back: S.user ? (S.user.role === 'admin' ? '#/admin/routes' : '#/profile') : '#/login' })}<main class="body">
        <p class="muted sm">For testing only. Turn a switch on to see an error or empty state. One-time switches turn themselves off after use.</p>
        ${items.map(([k, l]) => `<label class="card row" style="cursor:pointer"><span class="grow med">${l}</span><input type="checkbox" data-k="${k}" ${S.demo[k] ? 'checked' : ''} style="width:24px;height:24px"></label>`).join('')}
        ${btn('Turn all routes off (empty state)', { cls: 'secondary', act: 'empty' })}${btn('Turn all routes on', { cls: 'secondary', act: 'full' })}
        ${btn('Reset all demo data', { cls: 'danger-o', act: 'reset' })}</main>`,
      acts: {
        empty: () => { S.routes.forEach(r => r.active = false); save(); toast('All routes are off'); },
        full: () => { S.routes.forEach(r => r.active = true); save(); toast('All routes are on'); },
        reset: () => dialog({ title: 'Reset all data?', msg: 'Bookings, notifications and settings go back to the start.', buttons: [{ label: 'Reset', cls: 'danger', run: () => { resetAll(); navigate('#/login'); } }, { label: 'Cancel', cls: 'secondary' }] }),
      },
      after(root) { root.querySelectorAll('[data-k]').forEach(c => c.onchange = () => { S.demo[c.dataset.k] = c.checked; save(); }); },
    };
  },
});
