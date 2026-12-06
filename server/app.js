const Fastify = require('fastify');
const path = require('path'), crypto = require('crypto');
const DB = require('./db');
const SECRET = process.env.SECRET || 'dev-secret-change-me';
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('hex');
const makeToken = u => { const p = `${u.id}.${u.role}.${Date.now() + 12 * 3600e3}`; return p + '.' + sign(p); };
function readToken(t) {
  const parts = (t || '').split('.'); if (parts.length !== 4) return null;
  const p = parts.slice(0, 3).join('.'); const ok = (() => { try { return crypto.timingSafeEqual(Buffer.from(sign(p)), Buffer.from(parts[3])); } catch { return false; } })();
  if (!ok || +parts[2] < Date.now()) return null; return { id: parts[0], role: parts[1] };
}
const fail = (reply, code, msg) => reply.code(code).send({ error: msg });

function build(opts = {}) {
  const app = Fastify({ logger: opts.logger ?? false });
  app.register(require('@fastify/cors'));
  const attempts = new Map(); // id -> {n, until}

  app.decorateRequest('user', null);
  app.addHook('preHandler', async (req, reply) => {
    if (!req.url.startsWith('/api/') || req.url.startsWith('/api/login') || req.url.startsWith('/api/health')) return;
    const u = readToken((req.headers.authorization || '').replace('Bearer ', ''));
    if (!u) return fail(reply, 401, 'Your session has ended. Please log in again.');
    req.user = u;
  });
  const needAdmin = (req, reply) => { if (req.user.role !== 'admin') { fail(reply, 403, 'Only the transport office can do this.'); return false; } return true; };

  const tomorrow = () => DB.day(1);
  const taken = (db, routeId) => { const r = db.routes.find(x => x.id === routeId); const s = new Set(r ? r.base : []); db.bookings.forEach(b => { if (b.routeId === routeId && b.status === 'confirmed' && b.date === tomorrow()) s.add(b.seat); }); return s; };
  const stateFor = u => {
    const db = DB.get(), me = db.users.find(x => x.id === u.id);
    return {
      user: { id: me.id, name: me.name, role: me.role }, profile: { phone: me.phone, email: me.email },
      routes: db.routes.map(r => ({ id: r.id, name: r.from + ' → ' + r.to, from: r.from, to: r.to, time: r.time, arrive: r.arrive, fare: r.fare, active: r.active, bus: r.bus, stops: r.stops, booked: [...taken(db, r.id)] })),
      bookings: db.bookings.filter(b => b.userId === u.id).map(({ userId, ...b }) => b).reverse(),
      notifs: db.notifs.filter(n => n.userId === u.id).reverse(),
    };
  };
  const notify = (db, userId, n) => db.notifs.push({ id: 'n' + Date.now() + Math.random().toString(16).slice(2, 5), userId, read: false, time: 'Just now', ...n });

  app.get('/api/health', async () => ({ ok: true }));

  app.post('/api/login', async (req, reply) => {
    const { id = '', password = '' } = req.body || {}; const key = String(id).trim().toUpperCase();
    if (!key || !password) return fail(reply, 400, 'Enter your roll number and password.');
    const a = attempts.get(key) || { n: 0, until: 0 };
    if (a.until > Date.now()) return fail(reply, 429, 'Too many wrong attempts. Please wait 30 seconds and try again.');
    const u = DB.get().users.find(x => x.id === key);
    if (!u || DB.hash(password, u.salt) !== u.pw) {
      a.n++; if (a.n >= 3) { a.n = 0; a.until = Date.now() + 30000; attempts.set(key, a); return fail(reply, 429, 'Too many wrong attempts. Please wait 30 seconds and try again.'); }
      attempts.set(key, a); const left = 3 - a.n; return fail(reply, 401, `Roll number or password is wrong. ${left} ${left === 1 ? 'attempt' : 'attempts'} left.`);
    }
    attempts.delete(key); return { token: makeToken(u), user: { id: u.id, name: u.name, role: u.role } };
  });

  app.get('/api/state', async req => stateFor(req.user));

  app.post('/api/bookings', async (req, reply) => {
    if (req.user.role !== 'passenger') return fail(reply, 403, 'Only students can book seats.');
    const { routeId, seat } = req.body || {}; const db = DB.get(); const r = db.routes.find(x => x.id === routeId);
    if (!r || !r.active) return fail(reply, 404, 'This route is not available.');
    if (!Number.isInteger(seat) || seat < 1 || seat > 16) return fail(reply, 400, 'Choose a seat from 1 to 16.');
    if (taken(db, routeId).has(seat)) return fail(reply, 409, `Seat ${seat} was just taken. Please pick another seat.`);
    if (db.bookings.some(b => b.userId === req.user.id && b.routeId === routeId && b.date === tomorrow() && b.status === 'confirmed')) return fail(reply, 409, 'You already have a seat on this bus.');
    const ref = 'FST-' + db.nextRef++;
    db.bookings.push({ ref, userId: req.user.id, routeId, date: tomorrow(), seat, status: 'confirmed' });
    notify(db, req.user.id, { type: 'booking', title: `Booking ${ref} confirmed`, text: `Seat ${seat} · ${r.from} → ${r.to}.` });
    DB.save(); return reply.code(201).send({ ref });
  });

  app.post('/api/bookings/:ref/cancel', async (req, reply) => {
    const db = DB.get(), b = db.bookings.find(x => x.ref === req.params.ref && x.userId === req.user.id);
    if (!b) return fail(reply, 404, 'We could not find this booking.');
    if (b.status !== 'confirmed') return fail(reply, 409, 'This booking is already ' + b.status + '.');
    if (req.body && req.body.departed) return fail(reply, 409, 'This bus has already left, so the booking cannot be cancelled now.');
    b.status = 'cancelled'; notify(db, req.user.id, { type: 'booking', title: `Booking ${b.ref} cancelled`, text: `Seat ${b.seat} was released.` });
    DB.save(); return { ok: true };
  });

  app.get('/api/track/:ref', async (req, reply) => {
    const db = DB.get(), b = db.bookings.find(x => x.ref === req.params.ref && x.userId === req.user.id);
    if (!b || b.status !== 'confirmed') return fail(reply, 404, 'We could not find your bus.');
    const minute = Math.floor(Date.now() / 60000); const eta = 12 - (minute % 13); // simulated: counts down 12 → 0, then repeats
    return { eta: Math.max(eta, 0), status: 'On time' };
  });

  app.post('/api/notifications/read', async req => { DB.get().notifs.forEach(n => { if (n.userId === req.user.id) n.read = true; }); DB.save(); return { ok: true }; });

  app.put('/api/profile', async (req, reply) => {
    const { phone = '', email = '' } = req.body || {};
    if (!/^[0-9 +\-]{10,15}$/.test(String(phone).trim())) return fail(reply, 400, 'Enter a valid phone number, for example 0300 1234567.');
    if (!/^\S+@\S+\.\S+$/.test(String(email).trim())) return fail(reply, 400, 'Enter a valid email, for example name@example.com.');
    const u = DB.get().users.find(x => x.id === req.user.id); u.phone = phone.trim(); u.email = email.trim(); DB.save(); return { ok: true };
  });

  app.put('/api/routes/:id', async (req, reply) => {
    if (!needAdmin(req, reply)) return;
    const r = DB.get().routes.find(x => x.id === req.params.id); if (!r) return fail(reply, 404, 'Route not found.');
    const { time, fare, active } = req.body || {};
    if (time !== undefined) { if (!/^(1[0-2]|[1-9]):[0-5]\d (AM|PM)$/i.test(time)) return fail(reply, 400, 'Use a time like 7:30 AM.'); r.time = time.toUpperCase(); }
    if (fare !== undefined) { if (!Number.isInteger(fare) || fare < 1 || fare > 9999) return fail(reply, 400, 'Enter the fare as a whole number, for example 100.'); r.fare = fare; }
    if (active !== undefined) r.active = !!active;
    DB.save(); return { ok: true };
  });

  // The front end is served from the same server, so no CORS or URL setup is needed.
  app.register(require('@fastify/static'), { root: path.join(__dirname, '..'), index: 'index.html', allowedPath: p => !/^\/(server|node_modules|package|README)/.test(p) });
  return app;
}
module.exports = { build };
