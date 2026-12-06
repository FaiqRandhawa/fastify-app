// API tests. Run: npm test
process.env.DB_FILE = require('path').join(require('os').tmpdir(), 'fastify-test-' + Date.now() + '.json');
const assert = require('assert'), { build } = require('./app'); const app = build();
const call = (method, url, body, token) => app.inject({ method, url, payload: body, headers: token ? { authorization: 'Bearer ' + token } : {} }).then(r => ({ code: r.statusCode, body: r.json() }));
(async () => {
  let r = await call('POST', '/api/login', { id: '24F-0532', password: 'wrong' }); assert.equal(r.code, 401); console.log('ok  wrong password -> 401');
  r = await call('POST', '/api/login', { id: '24F-0532', password: 'fastify123' }); assert.equal(r.code, 200); const t = r.body.token; console.log('ok  login');
  r = await call('GET', '/api/state'); assert.equal(r.code, 401); console.log('ok  no token -> 401');
  r = await call('GET', '/api/state', null, t); assert.equal(r.body.routes.length, 3); console.log('ok  state has 3 routes');
  r = await call('POST', '/api/bookings', { routeId: 'r1', seat: 3 }, t); assert.equal(r.code, 409); console.log('ok  taken seat -> 409');
  r = await call('POST', '/api/bookings', { routeId: 'r1', seat: 5 }, t); assert.equal(r.code, 201); const ref = r.body.ref; console.log('ok  book seat 5 ->', ref);
  r = await call('POST', '/api/bookings', { routeId: 'r1', seat: 8 }, t); assert.equal(r.code, 409); console.log('ok  second booking on same bus -> 409');
  r = await call('GET', '/api/track/' + ref, null, t); assert.equal(r.code, 200); console.log('ok  track -> eta', r.body.eta);
  r = await call('POST', `/api/bookings/${ref}/cancel`, {}, t); assert.equal(r.code, 200); console.log('ok  cancel');
  r = await call('POST', `/api/bookings/${ref}/cancel`, {}, t); assert.equal(r.code, 409); console.log('ok  cancel twice -> 409');
  r = await call('PUT', '/api/routes/r1', { fare: 120 }, t); assert.equal(r.code, 403); console.log('ok  student cannot edit routes -> 403');
  r = await call('PUT', '/api/profile', { phone: '12', email: 'a@b.c' }, t); assert.equal(r.code, 400); console.log('ok  bad phone -> 400');
  const a = (await call('POST', '/api/login', { id: 'ADMIN-01', password: 'admin12345' })).body.token;
  r = await call('PUT', '/api/routes/r1', { fare: 120, time: '7:45 AM', active: true }, a); assert.equal(r.code, 200); console.log('ok  admin edits route');
  r = await call('PUT', '/api/routes/r1', { fare: 'abc' }, a); assert.equal(r.code, 400); console.log('ok  bad fare -> 400');
  for (let i = 0; i < 3; i++) r = await call('POST', '/api/login', { id: '24F-0549', password: 'x' }); assert.equal(r.code, 429); console.log('ok  3 wrong tries -> locked (429)');
  console.log('\nAll tests passed'); await app.close();
})().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
