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
const REQUIRED = ['JWT_SECRET', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY'];
const missing = REQUIRED.filter((name) => isMissing(process.env[name]));
if (env !== 'test' && missing.length > 0) {
  throw new Error(`Set ${missing.join(', ')} in server/.env, or under Environment on Render (see .env.example)`);
}

export const config = {
  env,
  port: num(process.env.PORT, 5000),
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/railx',
  jwtSecret: process.env.JWT_SECRET ?? 'test-only',
  supabaseUrl: (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, ''),
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '',
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? '',
  smsNumber: isMissing(process.env.SMS_NUMBER) ? undefined : process.env.SMS_NUMBER,
  textbeeWebhookSecret: isMissing(process.env.TEXTBEE_WEBHOOK_SECRET) ? undefined : process.env.TEXTBEE_WEBHOOK_SECRET,
  brevoApiKey: isMissing(process.env.BREVO_API_KEY) ? undefined : process.env.BREVO_API_KEY,
  emailFrom: isMissing(process.env.EMAIL_FROM) ? undefined : process.env.EMAIL_FROM,
  seedPassword: isMissing(process.env.SEED_PASSWORD) ? undefined : process.env.SEED_PASSWORD,
  demoAccounts: process.env.DEMO_ACCOUNTS === 'true',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  staleAfterSeconds: num(process.env.STALE_AFTER_SECONDS, 60),
  nearStationKm: 2,
};
