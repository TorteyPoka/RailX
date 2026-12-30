# RailX (MERN MVP)

Live train tracking from the Train Master's phone, delay-aware arrival times, and ticket resale.
**MongoDB · Express · React (Vite) · Node — TypeScript, Socket.IO, Supabase Auth, Zod.**

```
railx/
├── server/   Express + TypeScript API, Socket.IO, Mongoose models, seed script
├── client/   React + Vite + Leaflet (OpenStreetMap)
└── docs/API.md
```

## Run it

Requires Node 22+ and a MongoDB instance.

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

**Demo logins** (password: the `SEED_PASSWORD` you set in `server/.env`): `seller@railx.test`, `buyer@railx.test` (passengers), `driver@railx.test` (Train Master of train 702), `admin@railx.test`.

## Host the demo for free (Render)
`render.yaml` runs the API and the website as one free [Render](https://render.com) service.
1. In MongoDB Atlas, open **Network Access** and allow `0.0.0.0/0`, because free Render services have no fixed address.
2. Open [the Render setup page](https://render.com/deploy?repo=https://github.com/TorteyPoka/RailX) and enter `MONGODB_URI` (with `/railx` after the host), a `SEED_PASSWORD` of at least 8 characters, and the Supabase values from [below](#set-up-accounts-supabase).

The first start loads the trains and demo accounts without deleting anything. The service sleeps after 15 idle minutes and takes about a minute to wake, so open it shortly before a demo.

## Set up accounts (Supabase)
Supabase handles emails, passwords, Google and authenticator codes. RailX keeps names, usernames, phone numbers, roles and tickets in MongoDB.
1. Create a free [Supabase](https://supabase.com/dashboard/new) project for RailX alone.
2. **Authentication > URL Configuration:** set **Site URL** to your site's address, and add it with `/**` at the end to **Redirect URLs**. For local work also add `http://localhost:5173/**`.
3. **Authentication > Sign In / Providers > Email:** keep **Confirm email** on. The server refuses to start without it.
4. **Authentication > Emails > SMTP Settings:** add an email sender. Supabase's own only reaches your project's team. [Brevo](https://www.brevo.com/free-smtp-server/) is free for 300 emails a day (`smtp-relay.brevo.com`, port 587).
5. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` in `server/.env`, or under **Environment** on Render.

Optional, and hidden in the app until set up:
- **Google:** in [Google Cloud Console](https://console.cloud.google.com/auth/clients) create a **Web application** client with the callback URL shown on Supabase's Google provider page. Paste its ID and secret there. Publish the app under **Audience**, or only listed test users can sign in.
- **Phone checks:** the person texts a code that RailX shows to an Android phone of yours, and [textbee](https://textbee.dev) passes the text on. Leave Supabase's own **Phone** provider off.
  1. Install the textbee app on the phone, sign in, and turn on **Receive SMS**. Keep the phone charged and online.
  2. In the textbee dashboard, create a webhook for received messages with the URL `https://<your site>/api/sms/textbee` and a signing secret of at least 20 random characters.
  3. Set `SMS_NUMBER` (the phone's number) and `TEXTBEE_WEBHOOK_SECRET` (the same secret).

  textbee's free plan covers 50 texts a day and 300 a month, and every text the phone receives passes through textbee, so a spare SIM is best. Use a phone on Android 16 or older: [Android 17](https://developer.android.com/about/versions/17/behavior-changes-17) can hold back texts with codes for three hours, once textbee's app targets it.
- **Codes to a second email:** set `BREVO_API_KEY` and `EMAIL_FROM`. These go through Brevo's web API, because free Render services cannot use SMTP.

A free Supabase project can be [paused after a week of low use](https://supabase.com/docs/guides/platform/free-project-pausing), and nobody can sign in until you resume it.

## How accounts work
- **Sign up:** email and password (or Google), then the link in the email, then name, contact number, NID and date of birth. RailX makes a username, which the person can change.
- **Sign in:** with the email, the username, or the phone number once it is verified.
- **2-step sign-in** is optional: an authenticator app, a text sent from the verified phone, or a code to a second email. The server checks it for every session. A text's sender can be faked, so the authenticator app is the strongest of the three. Someone who loses their second step needs you to remove `twoStep` from their user in MongoDB, and any authenticator in Supabase.
- **Accounts from before Supabase:** their owner signs up again with the same email and keeps their tickets and role.

**The NID confirmation is simulated**, because the Election Commission only confirms NIDs for organisations it has an agreement with. Really checked: 10, 13 or 17 digits, a valid date of birth, and one account per NID. The place to connect the real check is `confirmWithAuthority` in `server/src/modules/auth/nid.ts`. A number ending in `0000` is refused, to show a failed check. Only the last 4 digits and a keyed hash (made with `JWT_SECRET`) are saved.

## Who does what
- **Train Master:** keeps the Location page open on board. That phone's position is the train's position.
- **Passenger:** tracks any train, adds a ticket they hold to see its times, and resells it for no more than they paid.
- **Admin** (behind the scenes): assigns a Train Master to each train.

## Try the full flow
1. Log in as `admin@railx.test` to assign another Train Master, or use `driver@railx.test`, who already has train 702.
2. As the Train Master, press **Start tracking**. Off the train, fake a position in the browser's DevTools → Sensors.
3. As `buyer@railx.test`, choose the train under **Trains** to see the map, delay and expected times.
4. Still as the buyer, buy the listing under **Resale** (simulated payment). Or add your own ticket under **My tickets**.

Phone testing: browsers only allow geolocation on **HTTPS or localhost**.

## How times and tickets work
- A position near the route sets how late the train is, and that delay is added to every later station.
- If the position goes stale, the last delay is carried forward. With no position at all, the timetable is used.
- A resale ticket is shown only while the train has not left at least one station where its buyer could board.
- A ticket expires when the train reaches the ticket's final station.

## Tests & checks
```bash
cd server && npm test && npm run typecheck
cd client && npm run build      # type-checks then bundles
```
Server tests cover delay and ticket rules, location freshness (LIVE/STALE/UNAVAILABLE), auth gating, and validation, and need no database.

## Train timetable
Schedules for both regions are CSV files in `server/data/timetable`. The [guide there](server/data/timetable/README.md) shows how to load a new one.

## How purchase safety works (no replica set required)
Every state change is an atomic conditional `findOneAndUpdate`:
1. Listing `ACTIVE → PROCESSING` (only one concurrent buyer gets a result; others get 409).
2. Simulated payment.
3. Seller ticket `LISTED → TRANSFERRED` (only if still theirs).
4. New ticket created for the buyer; listing → `SOLD`.
Any failure triggers compensation (ticket back to `LISTED`, listing back to `ACTIVE`). A retry of a finished purchase by the same buyer returns the same ticket.
For production, wrap steps 3–4 in a MongoDB transaction.

## Known limitations (read before relying on this)
- **Tickets are not checked with the railway**, and NID confirmation is simulated. A seat on one run can be registered only once.
- **Payment is simulated.** No money moves.
- **Web GPS cannot run in the background.** The Train Master must keep the page open and the screen on.
- Station positions come from OpenStreetMap data and are missing for 33 of 231 stations. A train with no position near its route is timed from the timetable.
- Whether resale is permitted must be confirmed with the railway authority.
- The session is kept in `localStorage`; use httpOnly cookies for production.
