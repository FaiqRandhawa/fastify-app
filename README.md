# Fastify — Campus Bus Booking (CS3014 Phase 4)

A working app: a **Fastify (Node.js) back end** with a JSON-file database, plus the plain HTML/CSS/JS front end built from our Figma design. The same server serves the app and the API.

If you just open `index.html` as a file (no server), the app still works in **mock mode** with fake data saved in the browser.

## Run it (with the back end)
```
npm install
npm start
```
Then open http://localhost:3000 . Run the API tests with `npm test`.

## Test logins
| Who | Roll number | Password |
|---|---|---|
| Student | 24F-0532 | fastify123 |
| Student | 24F-0549 | fastify123 |
| Admin | ADMIN-01 | admin12345 |

3 wrong passwords lock that login for 30 seconds.

## Back end
Files: `server/app.js` (API), `server/db.js` (JSON file database, passwords hashed with scrypt), `server/server.js` (start), `server/test.js` (15 API tests).

| Method and path | What it does |
|---|---|
| POST /api/login | Log in, returns a signed token (12 hours) |
| GET /api/state | Routes with taken seats, my bookings, my notifications, my profile |
| POST /api/bookings | Book a seat (409 if the seat is taken or you already have this bus) |
| POST /api/bookings/:ref/cancel | Cancel my booking |
| GET /api/track/:ref | Simulated bus time (minutes to your stop) |
| POST /api/notifications/read | Mark all read |
| PUT /api/profile | Save phone and email (validated) |
| PUT /api/routes/:id | Admin only: time, fare, on/off |
| GET /api/health | Health check |

Everything except login and health needs the `Authorization: Bearer <token>` header. An old or bad token gives 401 and the app shows "Your session has ended".

## Three core tasks
1. **Book a seat:** Home → Book a seat → pick a route → pick a seat → Confirm booking.
2. **Cancel a booking:** My Bookings → tap a trip → Cancel booking → Yes, cancel booking.
3. **Track the bus:** Home → Track bus. The bus is simulated; the minutes count down.

## Showing error and empty states (for the demo video)
Profile → Demo settings (also on the login screen): next booking fails, seat already taken, cancel fails, bus already left, tracking fails, server error, no internet, notifications off, all routes off (empty state). Real errors also work: log in with a wrong password, book a seat someone else took, use an old session.

## What works and what does not
Works: login with attempts and lock, session expiry, routes (loading, empty, error), seat map shared between users, booking, cancel, bookings list, simulated tracking, notifications, profile save, help/FAQ, admin edit and turn routes on/off, no-internet screen.

Not built: real payments, real GPS, push notifications, forgot-password, user sign-up, a real database server (data is in `server/data.json`), tests for the front end.

## Differences from the Figma design
- Log out button added to Profile.
- "Seats left" numbers come from the data, so they can differ from the numbers typed in Figma.
- Admin can only turn routes on/off and edit time and fare.

## Deploy (free) on Render
1. Push this folder to a GitHub repo (`node_modules` and `data.json` are ignored).
2. On render.com: New → Web Service → connect the repo. Render reads `render.yaml` (build `npm install`, start `npm start`).
3. Open the link Render gives you. The first open after sleep takes about 30 seconds.

Note: on the free plan the file database is reset when the server restarts, so bookings go back to the sample data. That is fine for a demo.

## Team (CS3014 Applied Human Computer Science, Section 5-A)
| Roll number | Name | What they built |
|---|---|---|
| 24F-0532 | Muhammad Zaeem | Booking flow (routes, seat selection, confirm, success) and the Fastify API for bookings |
| 24F-0549 | Ahmad Abeer | Cancel booking, live tracking, notifications, and testing of error and empty states |
| 24F-0637 | Faiq Randhawa | Login, profile, help, admin screens, deployment and the GitHub repository |

All three members worked on the Figma design, the report and the demo video.

Figma design (view-only): https://www.figma.com/design/KHxUpBDW61l9Jf5GOUCRmz
Demo video: ADD LINK
Live app: ADD LINK

## Credits / licences
Inter font (SIL OFL), Material icons (Apache 2.0), Fastify (MIT). Add your names and who built what here.
