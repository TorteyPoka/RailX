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
`pending@railx.test` (PENDING — cannot trade), `driver@railx.test` (assigned to train 701), `admin@railx.test`.

## Try the full flow
1. Log in as **driver** → Start tracking (allow location). Use a browser's DevTools → Sensors to fake a position near a station if you're not on a train.
2. In another browser/profile log in as **buyer** → Marketplace → open the Suborno Express listing → buy it (simulated payment).
3. In **My tickets**, press **Track train** on the new ticket → the map updates live. It works until 18 hours after departure.
4. Log in as **seller**: the old ticket shows *Transferred — no longer valid*; the buyer's *My tickets* shows a new ACTIVE ticket.

Phone testing: browsers only allow geolocation on **HTTPS or localhost**. Use a tunnel (e.g. `cloudflared`/`ngrok`) or local HTTPS for a real phone.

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
- **Payment is SIMULATED.** Replace `simulatedPayment` with a real, authorized gateway.
- **Resale rules are placeholders** (`RESALE_*` env vars): 2h cutoff, price ≤ original, cancelled journeys excluded. Whether resale is legal/permitted must be confirmed with the railway authority.
- **Web GPS cannot run in the background.** The driver must keep the tab open and screen on (Wake Lock is requested where supported). Not a replacement for an on-train GPS device.
- Only users who register publicly become passengers; drivers/admins come from the seed or direct DB edits. Admin operations are API-only (see docs/API.md).
- Demo station coordinates are approximate.
- Auth token is kept in `localStorage` (MVP trade-off); use httpOnly cookies for production.
- Not yet verified here against a live MongoDB: the transfer/concurrency flow and the browser UI were type-checked and built, but not exercised end-to-end. Run the "Try the full flow" steps above.
