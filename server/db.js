// Tiny JSON-file database. Fine for a course project (one server, few users).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = process.env.DB_FILE || path.join(__dirname, 'data.json');
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
function user(id, name, pw, role) { const salt = crypto.randomBytes(8).toString('hex'); return { id, name, role, salt, pw: hash(pw, salt), phone: '0300 1234567', email: name.toLowerCase() + '@example.edu' }; }
const day = off => { const d = new Date(); d.setDate(d.getDate() + off); return d.toISOString().slice(0, 10); };
function seed() {
  return {
    nextRef: 1042,
    users: [user('24F-0532', 'Ahmed', 'fastify123', 'passenger'), user('24F-0549', 'Noor', 'fastify123', 'passenger'), user('ADMIN-01', 'Transport Office', 'admin12345', 'admin')],
    routes: [
      { id: 'r1', from: 'City Stop', to: 'Campus', time: '7:30 AM', arrive: '8:15 AM', fare: 100, active: true, bus: 'Bus 04', base: [3, 6, 7, 10, 14], stops: [['City Stop (pickup)', '7:30 AM', 'pickup'], ['Model Town', '7:40 AM', 'mid'], ['Campus', '8:15 AM', 'dest']] },
      { id: 'r2', from: 'Model Town', to: 'Campus', time: '8:30 AM', arrive: '9:05 AM', fare: 100, active: true, bus: 'Bus 07', base: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], stops: [['Model Town (pickup)', '8:30 AM', 'pickup'], ['Gulberg', '8:45 AM', 'mid'], ['Campus', '9:05 AM', 'dest']] },
      { id: 'r3', from: 'Campus', to: 'City Stop', time: '4:30 PM', arrive: '5:30 PM', fare: 100, active: true, bus: 'Bus 02', base: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], stops: [['Campus (pickup)', '4:30 PM', 'pickup'], ['Model Town', '5:05 PM', 'mid'], ['City Stop', '5:30 PM', 'dest']] },
    ],
    bookings: [
      { ref: 'FST-1038', userId: '24F-0532', routeId: 'r3', date: day(2), seat: 7, status: 'confirmed' },
      { ref: 'FST-1021', userId: '24F-0532', routeId: 'r2', date: day(-10), seat: 4, status: 'completed' },
    ],
    notifs: [
      { id: 'n1', userId: '24F-0532', type: 'delay', title: 'Bus 04 is running 5 minutes late', text: 'New pickup estimate at City Stop: 7:35 AM.', time: '7:18 AM', read: false },
      { id: 'n2', userId: '24F-0532', type: 'booking', title: 'Booking FST-1038 confirmed', text: 'Seat 7 · Route 03 · Campus → City Stop.', time: 'Yesterday', read: false },
    ],
  };
}
let db;
function load() { try { db = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { db = seed(); save(); } return db; }
function save() { try { fs.writeFileSync(FILE, JSON.stringify(db, null, 2)); } catch (e) { console.error('Could not save database:', e.message); } }
const get = () => db || load();
function reset() { db = seed(); save(); }
module.exports = { get, save, reset, hash, day };
