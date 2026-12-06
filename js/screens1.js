/* Fastify — screens part 1: start-up, login, home, booking flow. */
const cardRoute = r => {
  const left = seatsLeft(r.id);
  return `<button class="card press" data-go="#/seats/${r.id}" style="text-align:left;width:100%">
    <div class="row" style="justify-content:space-between"><h3>${esc(r.from)} → ${esc(r.to)}</h3>${left === 0 ? chip('Full', 'bad') : left <= 4 ? chip(left + ' seats left', 'warn') : chip(left + ' seats left', 'ok')}</div>
    <div class="muted sm">${esc(r.bus)} · Departs ${esc(r.time)} · Arrives ${esc(r.arrive)}</div>
    <div class="row" style="justify-content:space-between;margin-top:8px"><span class="med">Rs ${r.fare}</span><span class="row sm" style="color:var(--primary)">Pick a seat ${icon('chevron', 'sm')}</span></div></button>`;
};

/* S-01 Splash */
def('/splash', {
  init() { setTimeout(() => { if (location.hash === '#/splash') replace(S.user ? (S.user.role === 'admin' ? '#/admin/routes' : '#/home') : S.onboarded ? '#/login' : '#/welcome'); }, 1600); },
  view: () => ({ html: `<div class="splash"><div class="logo">${icon('bus')}</div><h1>Fastify</h1><p>Campus bus booking</p><div class="progress"><i></i></div></div>` }),
});

/* S-02 Onboarding (3 steps) */
const SLIDES = [
  ['bus', 'Book your bus seat', 'Pick a route and choose your own seat in under a minute.'],
  ['pin', 'Track your bus live', 'See where your bus is and when it will reach your stop.'],
  ['bell', 'Get delay alerts', 'We tell you early if your bus is late or a route changes.'],
];
def('/welcome', {
  init(ctx) { ctx.step = 0; },
  view(ctx) {
    const i = ctx.step || 0, s = SLIDES[i], last = i === SLIDES.length - 1;
    return {
      html: `<main class="body center"><div class="state"><div class="hero" style="width:100%"><div class="logo">${icon(s[0])}</div></div><h2 class="h1">${esc(s[1])}</h2><p class="muted">${esc(s[2])}</p>
      <div class="dots" aria-label="Step ${i + 1} of 3">${SLIDES.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div></div></main>
      <div class="footer">${btn(last ? 'Get started' : 'Next', { act: 'next' })}${last ? '' : btn('Skip', { cls: 'text', act: 'skip' })}</div>`,
      acts: { next: () => { if (last) { S.onboarded = true; save(); navigate('#/login'); } else { ctx.step = i + 1; ctx.refresh(); } }, skip: () => { S.onboarded = true; save(); navigate('#/login'); } },
    };
  },
});

/* S-03 Login */
def('/login', {
  init(ctx) { ctx.err = S.flash ? { top: S.flash } : {}; S.flash = ''; ctx.vals = { id: '', pw: '' }; },
  view(ctx) {
    const locked = S.lockUntil && S.lockUntil > Date.now();
    const e = ctx.err || {}, v = ctx.vals;
    return {
      html: `<main class="body" style="justify-content:center"><div class="center-t"><div class="logo" style="margin:0 auto 12px;background:var(--primary);color:#fff">${icon('bus')}</div><h2 class="h1">Welcome back</h2><p class="muted">Log in with your roll number</p></div>
      ${e.top ? banner(e.top) : ''}
      ${field({ id: 'rid', label: 'Roll number', value: v.id, ph: '24F-0532', error: e.id, hint: 'Example: 24F-0532', autocomplete: 'username' })}
      ${field({ id: 'pw', label: 'Password', value: v.pw, type: 'password', error: e.pw, autocomplete: 'current-password' })}
      ${btn('Log in', { act: 'login', disabled: locked })}
      <p class="muted sm center-t">Test login: 24F-0532 / fastify123</p><button class="btn text" data-go="#/demo">Demo settings</button></main>`,
      ins: { rid: t => ctx.vals.id = t.value, pw: t => ctx.vals.pw = t.value },
      acts: {
        login: async () => {
          const id = val('rid').trim().toUpperCase(), pw = val('pw'); ctx.vals = { id: val('rid'), pw }; const err = {};
          if (!id) err.id = 'Enter your roll number.'; else if (!/^\d{2}[A-Z]-\d{4}$/.test(id) && !USERS[id]) err.id = 'Roll number looks like 24F-0532.';
          if (!pw) err.pw = 'Enter your password.';
          if (Object.keys(err).length) { ctx.err = err; ctx.refresh(); return; }
          if (S.lockUntil && S.lockUntil > Date.now()) { ctx.err = { top: 'Too many wrong attempts. Please wait 30 seconds and try again.' }; ctx.refresh(); return; }
          if (isOffline()) { ctx.err = { top: 'No internet connection. Check your connection and try again.' }; ctx.refresh(); return; }
          if (LIVE) {
            const r = await api('POST', '/login', { id, password: pw });
            if (!r.ok) { ctx.err = { top: r.error || 'Something went wrong. Please try again.' }; ctx.refresh(); return; }
            S.user = r.data.user; S.token = r.data.token; save(); await syncState();
            navigate(S.user.role === 'admin' ? '#/admin/routes' : '#/home'); return;
          }
          const u = USERS[id];
          if (!u || u.pw !== pw) {
            S.attemptsLeft--; if (S.attemptsLeft <= 0) { S.lockUntil = Date.now() + 30000; S.attemptsLeft = 3; ctx.err = { top: 'Too many wrong attempts. Please wait 30 seconds and try again.' }; }
            else ctx.err = { top: `Roll number or password is wrong. ${S.attemptsLeft} ${S.attemptsLeft === 1 ? 'attempt' : 'attempts'} left.` };
            save(); ctx.refresh(); return;
          }
          S.attemptsLeft = 3; S.lockUntil = 0; S.user = { id, name: u.name, role: u.role }; save();
          navigate(u.role === 'admin' ? '#/admin/routes' : '#/home');
        },
      },
      after: () => { const i = document.getElementById('pw'); if (i) i.onkeydown = e => { if (e.key === 'Enter') document.querySelector('[data-act=login]').click(); }; },
    };
  },
});

/* Home */
def('/home', {
  auth: 'passenger', sync: true,
  view() {
    const next = S.bookings.filter(b => b.status === 'confirmed').sort((a, b) => a.date.localeCompare(b.date))[0];
    const unread = S.notifs.filter(n => !n.read).length;
    const r = next && getRoute(next.routeId);
    return {
      html: shell({
        title: 'Fastify', root: true, bell: true, navKey: 'home',
        body: `<div><h2 class="h1">${greeting()}, ${esc(S.user.name)}</h2><p class="muted">${unread ? `You have ${unread} new notification${unread > 1 ? 's' : ''}.` : 'Where are you going today?'}</p></div>
        ${next && r ? `<div class="card" style="border-color:var(--primary)"><div class="row" style="justify-content:space-between"><span class="cap muted">YOUR NEXT TRIP</span>${chip('Confirmed', 'ok')}</div>
          <h3>${esc(r.from)} → ${esc(r.to)}</h3><div class="muted sm">${fmtDay(next.date)} · ${esc(r.time)} · Seat ${next.seat}</div>
          <div class="row" style="margin-top:8px"><button class="btn secondary" style="height:40px" data-go="#/booking/${next.ref}">View ticket</button><button class="btn primary" style="height:40px" data-go="#/track/${next.ref}">Track bus</button></div></div>`
          : `<div class="card"><h3>No trips booked</h3><p class="muted sm">Book a seat for tomorrow's bus.</p></div>`}
        ${btn('Book a seat', { go: '#/routes' })}
        <div class="row"><button class="card press grow" data-go="#/bookings" style="text-align:center">${icon('ticket')}<div class="sm med">My bookings</div></button><button class="card press grow" data-go="#/help" style="text-align:center">${icon('info')}<div class="sm med">Help</div></button></div>`,
      }),
    };
  },
});

/* Routes list (loading → list / empty / error) */
def('/routes', {
  auth: 'passenger', data: true, delay: 900,
  loading: () => shell({ title: 'Routes', root: true, navKey: 'routes', body: loader('Loading routes…', 3) }),
  err: () => ({ bar: appbar({ title: 'Routes', root: true }), title: 'Could not load routes', msg: 'Something went wrong on our side. Please try again.', nav: 'routes' }),
  view(ctx) {
    const list = S.routes.filter(r => r.active);
    return {
      html: shell({
        title: 'Routes', root: true, navKey: 'routes',
        body: list.length ? `<p class="muted">Bus for tomorrow, ${fmtLong(isoDay(1))}</p>${list.map(cardRoute).join('')}`
          : state({ ic: 'bus', title: 'No routes available', msg: 'There are no active routes right now. Please check again later.', actions: btn('Refresh', { act: 'r' }) }),
      }),
      acts: { r: () => ctx.rerender() },
    };
  },
});

/* Seat selection */
def('/seats/:id', {
  auth: 'passenger', data: true, delay: 700,
  init(ctx) { ctx.sel = null; ctx.msg = ''; },
  loading: () => shell({ title: 'Choose a seat', back: '#/routes', body: loader('Loading seats…', 1) }),
  err: () => ({ bar: appbar({ title: 'Choose a seat', back: '#/routes' }), title: 'Could not load seats', msg: 'Something went wrong on our side. Please try again.' }),
  view(ctx) {
    const r = getRoute(ctx.p.id); if (!r) return { html: shell({ title: 'Choose a seat', back: '#/routes', body: state({ ic: 'error', tone: 'bad', title: 'Route not found', msg: 'This route is no longer available.', actions: btn('Back to routes', { go: '#/routes' }) }) }) };
    if (S.demo.seatTaken && ctx.sel == null) { /* handled at confirm */ }
    const taken = takenSeats(r.id); const rows = [];
    for (let row = 0; row < 4; row++) {
      const cell = n => { const t = taken.has(n), m = ctx.sel === n; return `<button class="seat ${t ? 'booked' : ''} ${m ? 'mine' : ''}" data-seat="${n}" ${t ? 'disabled' : ''} aria-label="Seat ${n}${t ? ', booked' : m ? ', selected' : ''}">${m ? icon('check') : ''}${n}</button>`; };
      const b = row * 4; rows.push(cell(b + 1) + cell(b + 2) + `<span class="aisle">${'ABCD'[row]}</span>` + cell(b + 3) + cell(b + 4));
    }
    const left = 16 - taken.size;
    return {
      html: shell({
        title: 'Choose a seat', back: '#/routes',
        body: `<div><h3>${esc(r.from)} → ${esc(r.to)}</h3><p class="muted sm">${fmtDay(isoDay(1))} · ${esc(r.time)} · ${left} seats left</p></div>
        ${ctx.msg ? banner(ctx.msg) : ''}
        <div class="legend"><span><i class="a"></i>Free</span><span><i class="b"></i>Booked</span><span><i class="y"></i>Yours</span></div>
        <div class="bus"><div class="top"><span>Front</span><span>Driver</span></div><div class="seats">${rows.join('')}</div></div>
        <div class="selbar"><span>${ctx.sel ? 'Seat ' + ctx.sel : 'No seat chosen'}</span><span>Rs ${r.fare}</span></div>`,
        footer: btn('Continue', { act: 'go', disabled: !ctx.sel }),
      }),
      acts: { go: () => navigate(`#/confirm/${r.id}/${ctx.sel}`) },
      after(root) { root.querySelectorAll('[data-seat]').forEach(b => b.onclick = () => { ctx.sel = +b.dataset.seat; ctx.msg = ''; ctx.refresh(); }); },
    };
  },
});

/* Confirm and pay */
def('/confirm/:id/:seat', {
  auth: 'passenger',
  init(ctx) { ctx.busy = false; ctx.err = ''; },
  view(ctx) {
    const r = getRoute(ctx.p.id), seat = +ctx.p.seat; if (!r) { replace('#/routes'); return { html: '' }; }
    return {
      html: shell({
        title: 'Confirm booking', back: `#/seats/${r.id}`,
        body: `${ctx.err ? banner(ctx.err) : ''}<div class="card"><h3>Trip details</h3>
        ${detail('Route', esc(r.from) + ' → ' + esc(r.to))}${detail('Date', fmtLong(isoDay(1)))}${detail('Departs', esc(r.time))}${detail('Bus', esc(r.bus))}${detail('Seat', String(seat))}${detail('Total fare', 'Rs ' + r.fare, 'sum')}</div>
        ${note('Pay the fare on the bus or at the transport office. Free cancellation until 1 hour before departure.')}`,
        footer: btn('Confirm booking', { act: 'pay', loading: ctx.busy }) + btn('Change seat', { cls: 'text', go: `#/seats/${r.id}`, disabled: ctx.busy }),
      }),
      acts: {
        async pay() {
          if (ctx.busy) return; const r_ = r;
          if (isOffline()) { ctx.err = 'No internet connection. Your seat is not booked yet. Try again when you are back online.'; ctx.refresh(); return; }
          ctx.busy = true; ctx.err = ''; ctx.refresh(); await sleep(1400);
          if (consume('seatTaken') || (!LIVE && takenSeats(r.id).has(seat))) { r.booked.push(seat); save(); ctx.busy = false; navigate(`#/seats/${r.id}`); setTimeout(() => toast('Seat ' + seat + ' was just taken. Please pick another seat.'), 300); return; }
          if (consume('payFail')) { ctx.busy = false; ctx.err = 'We could not complete your booking. You have not been charged. Please try again.'; ctx.refresh(); return; }
          if (LIVE) {
            const r = await api('POST', '/bookings', { routeId: r_.id, seat });
            ctx.busy = false;
            if (r.status === 409 && /taken/.test(r.error || '')) { await syncState(); navigate(`#/seats/${r_.id}`); setTimeout(() => toast(r.error), 300); return; }
            if (!r.ok) { ctx.err = r.error || 'We could not complete your booking. Please try again.'; ctx.refresh(); return; }
            await syncState(); navigate('#/done/' + r.data.ref); return;
          }
          const ref = 'FST-' + S.nextRef++;
          S.bookings.unshift({ ref, routeId: r.id, date: isoDay(1), seat, status: 'confirmed' });
          addNotif({ type: 'booking', title: `Booking ${ref} confirmed`, text: `Seat ${seat} · ${r.name.split(' · ')[0]} · ${r.from} → ${r.to}.` });
          save(); navigate('#/done/' + ref);
        },
      },
    };
  },
});

/* Booking success */
def('/done/:ref', {
  auth: 'passenger', sync: true,
  view(ctx) {
    const b = getBooking(ctx.p.ref), r = b && getRoute(b.routeId); if (!b) { replace('#/bookings'); return { html: '' }; }
    return {
      html: `<main class="body center"><div class="state"><div class="circle" style="background:var(--success-tint);color:var(--success)">${icon('check')}</div>
      <h2 class="h1">Booking confirmed</h2><p class="muted">Your seat is saved. Show this reference to the driver.</p>
      <div class="card" style="width:100%;text-align:left"><div class="mono bigtime center-t" style="color:var(--primary)">${b.ref}</div>${detail('Route', esc(r.from) + ' → ' + esc(r.to))}${detail('When', fmtDay(b.date) + ', ' + esc(r.time))}${detail('Seat', String(b.seat))}</div></div></main>
      <div class="footer">${btn('View my bookings', { go: '#/bookings' })}${btn('Back to home', { cls: 'text', go: '#/home' })}</div>`,
    };
  },
});

/* My bookings */
def('/bookings', {
  auth: 'passenger', data: 'cached', delay: 500,
  init(ctx) { ctx.tab = 'up'; },
  loading: () => shell({ title: 'My bookings', root: true, navKey: 'bookings', body: loader('Loading your bookings…', 2) }),
  view(ctx) {
    const up = S.bookings.filter(b => b.status === 'confirmed'), past = S.bookings.filter(b => b.status !== 'confirmed');
    const list = ctx.tab === 'up' ? up : past;
    const card = b => { const r = getRoute(b.routeId); return `<button class="card press" data-go="#/booking/${b.ref}" style="text-align:left;width:100%"><div class="row" style="justify-content:space-between"><h3>${esc(r.from)} → ${esc(r.to)}</h3>${b.status === 'confirmed' ? chip('Confirmed', 'ok') : b.status === 'cancelled' ? chip('Cancelled', 'bad') : chip('Completed')}</div><div class="muted sm">${fmtDay(b.date)} · ${esc(r.time)} · Seat ${b.seat}</div><div class="cap muted mono">${b.ref}</div></button>`; };
    return {
      html: shell({
        title: 'My bookings', root: true, navKey: 'bookings',
        body: `<div class="seg"><button data-tab="up" class="${ctx.tab === 'up' ? 'on' : ''}">Upcoming (${up.length})</button><button data-tab="past" class="${ctx.tab === 'past' ? 'on' : ''}">Past (${past.length})</button></div>
        ${list.length ? list.map(card).join('') : state({ ic: 'ticket', title: ctx.tab === 'up' ? 'No upcoming trips' : 'No past trips', msg: ctx.tab === 'up' ? 'When you book a seat, it will show up here.' : 'Completed and cancelled trips will show up here.', actions: ctx.tab === 'up' ? btn('Book a seat', { go: '#/routes' }) : '' })}`,
      }),
      after(root) { root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { ctx.tab = b.dataset.tab; ctx.refresh(); }); },
    };
  },
});

/* Booking detail + cancel */
def('/booking/:ref', {
  auth: 'passenger', sync: true,
  init(ctx) { ctx.err = ''; ctx.busy = false; },
  view(ctx) {
    const b = getBooking(ctx.p.ref), r = b && getRoute(b.routeId);
    if (!b) return { html: shell({ title: 'Booking', back: '#/bookings', body: state({ ic: 'error', tone: 'bad', title: 'Booking not found', msg: 'We could not find this booking.', actions: btn('My bookings', { go: '#/bookings' }) }) }) };
    const live = b.status === 'confirmed';
    return {
      html: shell({
        title: 'Booking details', back: '#/bookings',
        body: `${ctx.err ? banner(ctx.err) : ''}<div class="card"><div class="row" style="justify-content:space-between"><span class="mono med">${b.ref}</span>${b.status === 'confirmed' ? chip('Confirmed', 'ok') : b.status === 'cancelled' ? chip('Cancelled', 'bad') : chip('Completed')}</div>
        ${detail('Route', esc(r.from) + ' → ' + esc(r.to))}${detail('Date', fmtLong(b.date))}${detail('Departs', esc(r.time))}${detail('Bus', esc(r.bus))}${detail('Seat', String(b.seat))}${detail('Fare', 'Rs ' + r.fare, 'sum')}</div>
        ${live ? note('You can cancel for free until 1 hour before departure.') : ''}`,
        footer: live ? btn('Track bus', { go: '#/track/' + b.ref }) + btn('Cancel booking', { cls: 'danger-o', act: 'cancel', loading: ctx.busy }) : btn('Book again', { go: '#/routes' }),
      }),
      acts: {
        cancel() {
          dialog({
            title: 'Cancel this booking?', msg: `Seat ${b.seat} on ${r.from} → ${r.to} will be given to another student.`,
            buttons: [
              { label: 'Yes, cancel booking', cls: 'danger', run: async () => {
                if (isOffline()) { ctx.err = 'No internet connection. Your booking is not cancelled yet.'; ctx.refresh(); return; }
                ctx.busy = true; ctx.refresh(); await sleep(1200); ctx.busy = false;
                if (consume('departed')) { ctx.err = 'This bus has already left, so the booking cannot be cancelled now.'; ctx.refresh(); return; }
                if (consume('cancelFail')) { ctx.err = 'We could not cancel your booking. Nothing has changed. Please try again.'; ctx.refresh(); return; }
                if (LIVE) { const rr = await api('POST', `/bookings/${b.ref}/cancel`, {}); if (!rr.ok) { ctx.err = rr.error || 'We could not cancel your booking. Nothing has changed. Please try again.'; ctx.refresh(); return; } await syncState(); navigate('#/bookings'); setTimeout(() => toast('Booking ' + b.ref + ' cancelled'), 300); return; }
                b.status = 'cancelled'; addNotif({ type: 'booking', title: `Booking ${b.ref} cancelled`, text: `Seat ${b.seat} was released.` }); save();
                navigate('#/bookings'); setTimeout(() => toast('Booking ' + b.ref + ' cancelled'), 300);
              } },
              { label: 'Keep booking', cls: 'secondary' },
            ],
          });
        },
      },
    };
  },
});

/* Live tracking */
let trackTimer = null;
def('/track/:ref', {
  auth: 'passenger', data: true, delay: 900, flag: 'trackFail',
  init(ctx) { clearInterval(trackTimer); trackTimer = null; },
  loading: () => shell({ title: 'Track bus', back: '#/home', body: loader('Finding your bus…', 1) }),
  err: () => ({ bar: appbar({ title: 'Track bus', back: '#/home' }), title: 'Could not find your bus', msg: 'Live location is not available right now. Please try again.' }),
  view(ctx) {
    const b = getBooking(ctx.p.ref), r = b && getRoute(b.routeId);
    if (!b) return { html: shell({ title: 'Track bus', back: '#/home', body: state({ ic: 'error', tone: 'bad', title: 'Booking not found', msg: 'We could not find this booking.', actions: btn('Back to home', { go: '#/home' }) }) }) };
    const draw = () => {
      const eta = Math.max(0, S.track.eta), pct = Math.min(95, Math.max(10, 100 - eta * 6));
      return `<div class="map" aria-label="Map showing the bus on its way">
        <div class="road" style="left:0;right:0;top:96px;height:8px"></div><div class="road" style="left:60px;width:8px;top:0;bottom:0"></div>
        <span class="tag" style="left:12px;top:16px">Model Town</span><span class="tag" style="right:12px;bottom:16px">${esc(b.routeId === 'r3' ? r.to : r.from)}</span>
        <span class="pin" style="right:48px;top:78px;color:var(--error)">${icon('pin')}</span>
        <span class="busdot" id="busdot" style="left:${pct}%;top:80px;transform:translateX(-50%)">${icon('bus')}</span></div>
        <div><div class="cap muted">ARRIVES AT YOUR STOP IN</div><div class="bigtime" id="eta">${eta === 0 ? 'Now' : eta + ' min'}</div><div class="muted sm">Pickup time: ${simTime(S.track.sim + eta)}</div></div>`;
    };
    return {
      html: shell({
        title: 'Track bus', back: '#/home',
        body: `<div class="row" style="justify-content:space-between"><h3>${esc(r.bus)} · ${esc(r.from)} → ${esc(r.to)}</h3>${chip('On time', 'ok')}</div>
        ${isOffline() ? banner('Live location paused. No internet connection.', 'warn') : ''}<div id="live">${draw()}</div>
        <div class="card">${r.stops.map(s => `<div class="row" style="padding:4px 0">${icon(s[2] === 'pickup' ? 'pin' : 'clock', 'sm')}<span class="grow">${esc(s[0])}</span><span class="muted sm">${esc(s[1])}</span></div>`).join('')}</div>
        <p class="muted sm">This is a simulated bus for the demo. The time comes from the server and updates every few seconds.</p>`,
      }),
      after() {
        trackTimer = setInterval(() => {
          const live = document.getElementById('live'); if (!live) { clearInterval(trackTimer); return; }
          if (LIVE) { api('GET', '/track/' + b.ref).then(t => { if (t.ok) { S.track.eta = t.data.eta; save(); const l = document.getElementById('live'); if (l) l.innerHTML = draw(); } }); return; }
          if (S.track.eta > 0) { S.track.eta--; S.track.sim++; } else { S.track.eta = 12; S.track.sim = 438; } save();
          live.innerHTML = draw();
        }, 3000);
      },
    };
  },
});
