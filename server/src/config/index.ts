import 'dotenv/config';
import dns from 'node:dns';

const dnsServers = (process.env.MONGODB_DNS_SERVERS ?? '1.1.1.1,8.8.8.8')
  .split(',')
  .map((server) => server.trim())
  .filter(Boolean);

if (dnsServers.length > 0) {
  dns.setServers(dnsServers);
}

const num = (v: string | undefined, d: number) => (v === undefined || v === '' ? d : Number(v));

// Unset values and the <PLACEHOLDER>s from .env.example both count as missing.
const isMissing = (v: string | undefined) => !v || /^<.*>$/.test(v);

const env = process.env.NODE_ENV ?? 'development';
if (env !== 'test' && isMissing(process.env.JWT_SECRET)) {
  throw new Error('JWT_SECRET must be set in server/.env (see .env.example)');
}

export const config = {
  env,
  port: num(process.env.PORT, 5000),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/railx',
  jwtSecret: process.env.JWT_SECRET ?? 'test-only',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  seedPassword: isMissing(process.env.SEED_PASSWORD) ? undefined : process.env.SEED_PASSWORD,
  demoAccounts: process.env.DEMO_ACCOUNTS === 'true',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  staleAfterSeconds: num(process.env.STALE_AFTER_SECONDS, 60),
  nearStationKm: 2,
  // Longest intercity run in the 2026 timetable is about 12h; the rest allows for delays.
  trackingHoursAfterDeparture: 18,
  resale: {
    minHoursBeforeDeparture: num(process.env.RESALE_MIN_HOURS_BEFORE_DEPARTURE, 2),
    maxPriceRatio: num(process.env.RESALE_MAX_PRICE_RATIO, 1),
    allowCancelledJourney: process.env.RESALE_ALLOW_CANCELLED_JOURNEY === 'true',
  },
};
