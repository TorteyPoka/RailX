import { createPublicKey, KeyObject } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config';
import { HttpError } from './middleware/error';

const AUTH_URL = `${config.supabaseUrl}/auth/v1`;

/** The parts of a Supabase access token that RailX uses. */
export interface Claims {
  sub: string;
  email?: string;
  session_id: string;
  aal?: string;
  amr?: { method: string }[];
}

const MESSAGES: Record<string, string> = {
  otp_expired: 'That code is wrong or has expired',
  phone_exists: 'This number is already used by another account',
  over_sms_send_rate_limit: 'Too many codes sent. Wait a minute and try again.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
  email_exists: 'This email already has an account',
  sms_send_failed: 'The code could not be sent to this number',
  invalid_credentials: 'Those sign-in details are not right',
  email_not_confirmed: 'Confirm your email first. Check your inbox for the link.',
};

/** Calls Supabase Auth, as the user when given their `token`, or as the administrator when `admin` is set. */
export async function supabase<T>(path: string, opts: { method?: string; body?: unknown; token?: string; admin?: boolean } = {}): Promise<T> {
  const res = await fetch(`${AUTH_URL}${path}`, {
    method: opts.method ?? 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: opts.admin ? config.supabaseSecretKey : config.supabasePublishableKey,
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => { throw new HttpError(502, 'The sign-in service cannot be reached. Try again soon.'); });
  const data = (await res.json().catch(() => ({}))) as any;
  if (res.ok) return data as T;
  const code: string = data.error_code ?? data.code ?? '';
  if (!MESSAGES[code]) console.error(`Supabase ${path.split('?')[0]} failed:`, res.status, code, data.msg ?? data.message);
  throw new HttpError(res.status >= 500 || res.status === 401 ? 502 : res.status, MESSAGES[code] ?? 'The sign-in service refused this request', code || undefined);
}

let keys = new Map<string, KeyObject>();
let keysLoadedAt = 0;

async function signingKey(kid: string): Promise<KeyObject | undefined> {
  // An unknown key may be a new one, but made-up tokens must not cause a request each.
  if (!keys.has(kid) && Date.now() - keysLoadedAt > 30_000) {
    keysLoadedAt = Date.now();
    try {
      const set = await supabase<{ keys: (JsonWebKey & { kid: string })[] }>('/.well-known/jwks.json', { method: 'GET' });
      keys = new Map(set.keys.map((k) => [k.kid, createPublicKey({ key: k as any, format: 'jwk' })]));
    } catch (e) {
      keysLoadedAt = 0;
      throw e;
    }
  }
  return keys.get(kid);
}

export async function verifyAccessToken(token: string): Promise<Claims> {
  const invalid = new HttpError(401, 'Invalid or expired token');
  const kid = jwt.decode(token, { complete: true })?.header.kid;
  const key = kid ? await signingKey(kid) : undefined;
  if (!key) throw invalid;
  try {
    return jwt.verify(token, key, { algorithms: ['ES256', 'RS256'], issuer: AUTH_URL, audience: 'authenticated' }) as unknown as Claims;
  } catch {
    throw invalid;
  }
}

interface Settings { external: { google: boolean; phone: boolean }; mailer_autoconfirm: boolean; phone_autoconfirm: boolean }
let settings: { at: number; value: Settings } | null = null;

/** What is switched on in the Supabase dashboard. */
export async function authSettings(): Promise<Settings> {
  if (!settings || Date.now() - settings.at > 60_000) {
    settings = { at: Date.now(), value: await supabase<Settings>('/settings', { method: 'GET' }) };
  }
  return settings.value;
}

/** Without phone confirmation Supabase would accept any number unchecked, so phone features stay off. */
export const phoneEnabled = (s: Settings) => s.external.phone && !s.phone_autoconfirm;
