import { AuthClient } from '@supabase/auth-js';
import { apiBase } from './base';

export interface AuthConfig { supabaseUrl: string; supabaseKey: string; google: boolean; phone: boolean; secondEmail: boolean }

/** Set when an email link failed, for example because it expired. Read before the client below clears the address. */
export const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description');

let ready: Promise<{ auth: InstanceType<typeof AuthClient>; config: AuthConfig }> | null = null;

/** The Supabase sign-in client. It keeps the session in this browser and renews it. */
export const supabase = () => (ready ??= (async () => {
  const res = await fetch(`${apiBase}/api/auth/config`).catch(() => null);
  if (!res?.ok) throw new Error('Cannot reach the server. Check your connection.');
  const config = (await res.json()) as AuthConfig;
  const auth = new AuthClient({
    url: `${config.supabaseUrl}/auth/v1`,
    headers: { apikey: config.supabaseKey },
    storageKey: 'railx_session',
    // Lets a link opened on a phone finish a sign-up started on a computer.
    flowType: 'implicit',
  });
  return { auth, config };
})().catch((e) => { ready = null; throw e; }));

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Those sign-in details are not right.',
  email_not_confirmed: 'Confirm your email first. We sent you a link when you signed up.',
  weak_password: 'Choose a stronger password.',
  same_password: 'Choose a password you have not used here before.',
  over_email_send_rate_limit: 'Too many emails sent. Wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
  email_address_not_authorized: 'RailX cannot send email to this address yet.',
  mfa_verification_failed: 'That code is wrong or has expired.',
};

/** Unwraps a Supabase answer, or throws an error whose message can be shown. */
export function check<R extends { data: unknown; error: { message: string; code?: string } | null }>(result: R): Extract<R, { error: null }>['data'] {
  if (result.error) throw Object.assign(new Error(MESSAGES[result.error.code ?? ''] ?? result.error.message), { code: result.error.code });
  return result.data as Extract<R, { error: null }>['data'];
}
