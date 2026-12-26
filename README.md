# RailX (MERN MVP)

Real-time train tracking (driver phone GPS) + verified railway ticket resale.
**MongoDB · Express · React (Vite) · Node — TypeScript, Socket.IO, JWT, Zod.**

```
railx/
├── server/   Express + TypeScript API, Socket.IO, Mongoose models, seed script
├── client/   React + Vite + Leaflet (OpenStreetMap)
└── docs/API.md
```

## Run it

Requires Node 18+ and a MongoDB instance.

**1. Database (placeholder → real connection)**
`server/.env.example` contains a placeholder `MONGODB_URI`. Pick one:
- Local Docker: `docker run -d -p 27017:27017 --name railx-mongo mongo:7` → `mongodb://127.0.0.1:27017/railx`
- MongoDB Atlas: `mongodb+srv://<DB_USERNAME>:<DB_PASSWORD>@<CLUSTER_HOST>/railx?retryWrites=true&w=majority`

**2. Server**
```bash
cd server
cp .env.example .env        # then replace every <PLACEHOLDER>
npm install
npm run seed                # WIPES the database, loads demo users/trains/tickets
npm run dev                 # http://localhost:5000
```

**3. Client**
```bash
cd client
npm install
npm run dev                 # http://localhost:5173 (proxies /api and /socket.io to :5000)
```

**Demo logins** (password: the `SEED_PASSWORD` you set in `server/.env`): `seller@railx.test`, `buyer@railx.test` (both mock-VERIFIED),
`pending@railx.test` (PENDING — cannot trade), `driver@railx.test` (assigned to train 702), `admin@railx.test`.

## Host the demo for free (Render)
`render.yaml` runs the API and the website as one free [Render](https://render.com) service.
1. In MongoDB Atlas, open **Network Access** and allow `0.0.0.0/0`, because free Render services have no fixed address.
2. Open [the Render setup page](https://render.com/deploy?repo=https://github.com/TorteyPoka/RailX) and enter `MONGODB_URI` (with `/railx` after the host) and a `SEED_PASSWORD` of at least 8 characters.

The first start loads the trains and demo accounts without deleting anything. The service sleeps after 15 idle minutes and takes about a minute to wake, so open it shortly before a demo.

## Try the full flow
1. Log in as **driver** → Start tracking (allow location). Use a browser's DevTools → Sensors to fake a position near a station if you're not on a train.
2. In another browser/profile log in as **buyer** → Marketplace → open the Suborno Express listing → buy it (simulated payment).
3. In **My tickets**, press **Track train** on the new ticket → the map updates live. It works until 18 hours after departure.
4. Log in as **seller**: the old ticket shows *Transferred — no longer valid*; the buyer's *My tickets* shows a new ACTIVE ticket.

Phone testing: browsers only allow geolocation on **HTTPS or localhost**. Use a tunnel (e.g. `cloudflared`/`ngrok`) or local HTTPS for a real phone.

New passengers can also register and use **Book** to get a ticket for any intercity train in the timetable.

## Tests & checks
```bash
cd server && npm test && npm run typecheck
cd client && npm run build      # type-checks then bundles
```
Server tests cover eligibility rules, location freshness (LIVE/STALE/UNAVAILABLE), auth gating, and validation, and need no database.

## Train timetable
Schedules for both regions are CSV files in `server/data/timetable`. The [guide there](server/data/timetable/README.md) shows how to load a new one.

## How purchase safety works (no replica set required)
Every state change is an atomic conditional `findOneAndUpdate`:
1. Listing `ACTIVE → PROCESSING` (only one concurrent buyer gets a result; others get 409).
2. Simulated payment (server-side).
3. Seller ticket `LISTED → TRANSFERRED` (only if still theirs).
4. New ticket created for the buyer; listing → `SOLD`.
Any failure triggers compensation (ticket back to `LISTED`, listing back to `ACTIVE`, simulated refund). Listing uses the ticket `ACTIVE → LISTED` lock plus a partial unique index to prevent duplicate listings. A retry of a finished purchase by the same buyer returns the same ticket (idempotent).
For production, wrap steps 3–4 in a MongoDB transaction (requires a replica set; Atlas provides one).

## Known limitations (read before relying on this)
- **Identity verification is MOCK.** It reads a status stored on the user; it is not NID validation. Replace `mockIdentityVerifier` in `server/src/modules/tickets/adapters.ts` with an authorized provider.
- **Fares and seat plans are made up** (`server/src/modules/booking/seats.ts`), because the timetable PDFs have neither.
- **A seat is sold once per train run**, even when two passengers' journeys would not overlap.
- **Payment is SIMULATED.** Replace `simulatedPayment` with a real, authorized gateway.
- **Resale rules are placeholders** (`RESALE_*` env vars): 2h cutoff, price ≤ original, cancelled journeys excluded. Whether resale is legal/permitted must be confirmed with the railway authority.
- **Web GPS cannot run in the background.** The driver must keep the tab open and screen on (Wake Lock is requested where supported). Not a replacement for an on-train GPS device.
- Only users who register publicly become passengers; drivers/admins come from the seed or direct DB edits. Admins verify users, assign drivers and issue tickets on the **Admin** page.
- Starting the server loads every intercity train in the timetable. Only seven stations have (approximate) coordinates, so the map draws a partial route, or none, for most trains.
- Auth token is kept in `localStorage` (MVP trade-off); use httpOnly cookies for production.
