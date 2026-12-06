/* Fastify — mock data and local storage. No back end: everything is saved in the browser (localStorage). */
const KEY = 'fastify.v1';
const USERS = {
  '24F-0532': { name: 'Ahmed', pw: 'fastify123', role: 'passenger' },
  '24F-0549': { name: 'Noor', pw: 'fastify123', role: 'passenger' },
  'ADMIN-01': { name: 'Transport Office', pw: 'admin12345', role: 'admin' },
};
const pad = n => String(n).padStart(2, '0');
const isoDay = off => { const d = new Date(); d.setDate(d.getDate() + off); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDay(iso) {
  if (iso === isoDay(1)) return 'Tomorrow';
  if (iso === isoDay(0)) return 'Today';
  const [y, m, d] = iso.split('-').map(Number); return d + ' ' + MON[m - 1];
}
function fmtLong(iso) { const [y, m, d] = iso.split('-').map(Number); return d + ' ' + MON[m - 1] + ' ' + y; }

function seedRoutes() {
  return [
    { id: 'r1', name: 'Route 01 · City Stop → Campus', from: 'City Stop', to: 'Campus', time: '7:30 AM', fare: 100, active: true, bus: 'Bus 04', arrive: '8:15 AM',
      stops: [['City Stop (pickup)', '7:30 AM', 'pickup'], ['Model Town', '7:40 AM', 'mid'], ['Campus', '8:15 AM', 'dest']], booked: [3, 6, 7, 10, 14] },
    { id: 'r2', name: 'Route 02 · Model Town → Campus', from: 'Model Town', to: 'Campus', time: '8:30 AM', fare: 100, active: true, bus: 'Bus 07', arrive: '9:05 AM',
      stops: [['Model Town (pickup)', '8:30 AM', 'pickup'], ['Gulberg', '8:45 AM', 'mid'], ['Campus', '9:05 AM', 'dest']], booked: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] },
    { id: 'r3', name: 'Route 03 · Campus → City Stop', from: 'Campus', to: 'City Stop', time: '4:30 PM', fare: 100, active: true, bus: 'Bus 02', arrive: '5:30 PM',
      stops: [['Campus (pickup)', '4:30 PM', 'pickup'], ['Model Town', '5:05 PM', 'mid'], ['City Stop', '5:30 PM', 'dest']], booked: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] },
  ];
}
function seedBookings() {
  return [
    { ref: 'FST-1038', routeId: 'r3', date: isoDay(2), seat: 7, status: 'confirmed' },
    { ref: 'FST-1021', routeId: 'r2', date: isoDay(-10), seat: 4, status: 'completed' },
  ];
}
function seedNotifs() {
  return [
    { id: 'n1', type: 'delay', title: 'Bus 04 is running 5 minutes late', text: 'New pickup estimate at City Stop: 7:35 AM.', time: '7:18 AM', read: false },
    { id: 'n2', type: 'booking', title: 'Booking FST-1038 confirmed', text: 'Seat 7 · Route 03 · Campus → City Stop.', time: 'Yesterday', read: false },
    { id: 'n3', type: 'reminder', title: 'Reminder: your bus leaves tomorrow', text: 'Route 01 departs City Stop at 7:30 AM.', time: 'Yesterday', read: false },
  ];
}
function defaults() {
  return {
    user: null, token: null, flash: '', onboarded: false, attemptsLeft: 3,
    profile: { phone: '0300 1234567', email: 'ahmed@example.edu' },
    routes: seedRoutes(), bookings: seedBookings(), notifs: seedNotifs(), nextRef: 1042,
    track: { sim: 438, eta: 12 }, // 438 = 7:18 AM on a simulated clock
    demo: { payFail: false, seatTaken: false, trackFail: false, cancelFail: false, departed: false, serverError: false, offline: false },
  };
}
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || defaults(); } catch (e) { S = defaults(); }
for (const k in defaults()) if (S[k] === undefined) S[k] = defaults()[k];
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked: keep working in memory */ } }
function resetAll() { S = defaults(); save(); }

const getRoute = id => S.routes.find(r => r.id === id);
const getBooking = ref => S.bookings.find(b => b.ref === ref);
function takenSeats(routeId) {
  const r = getRoute(routeId); const set = new Set(r ? r.booked : []);
  S.bookings.forEach(b => { if (b.routeId === routeId && b.status === 'confirmed' && b.date === isoDay(1)) set.add(b.seat); });
  return set;
}
const seatsLeft = id => 16 - takenSeats(id).size;
function simTime(m) { const h = Math.floor(m / 60), mm = m % 60; return ((h + 11) % 12 + 1) + ':' + pad(mm) + ' ' + (h >= 12 ? 'PM' : 'AM'); }
function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
function addNotif(n) { S.notifs.unshift(Object.assign({ id: 'n' + Date.now(), read: false, time: 'Just now' }, n)); }
function consume(flag) { if (S.demo[flag]) { S.demo[flag] = false; save(); return true; } return false; }
const isOffline = () => S.demo.offline || (typeof navigator !== 'undefined' && navigator.onLine === false);
