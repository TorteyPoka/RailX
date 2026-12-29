import { z } from 'zod';
import { HttpError } from '../../middleware/error';
import { authSettings, phoneEnabled, supabase } from '../../supabase';

const BANGLADESH_MOBILE = /^(?:\+?880|0)(1[3-9]\d{8})$/;

/** `+8801XXXXXXXXX`, or null when it is not a Bangladesh mobile number. */
export function normalisePhone(value: string): string | null {
  const match = BANGLADESH_MOBILE.exec(value.replace(/[\s-]/g, ''));
  return match ? `+880${match[1]}` : null;
}

export const phoneSchema = z.string().transform((value, ctx) => {
  const phone = normalisePhone(value);
  if (!phone) ctx.addIssue({ code: 'custom', message: 'must be a Bangladesh mobile number such as 01712345678' });
  return phone ?? z.NEVER;
});

interface AuthUser { id: string; phone?: string; phone_confirmed_at?: string }
const digits = (phone: string) => phone.replace('+', '');

export async function requirePhoneCodes(): Promise<void> {
  if (!phoneEnabled(await authSettings())) throw new HttpError(503, 'Phone codes are not set up');
}

/** Texts a code to a new number. Returns true when Supabase has already confirmed that number for this person. */
export async function startPhoneChange(authId: string, token: string, phone: string): Promise<boolean> {
  await requirePhoneCodes();
  const current = await supabase<AuthUser>(`/admin/users/${authId}`, { method: 'GET', admin: true });
  if (current.phone === digits(phone) && current.phone_confirmed_at) return true;
  await supabase('/user', { method: 'PUT', token, body: { phone } });
  return false;
}

export async function finishPhoneChange(authId: string, phone: string, code: string): Promise<void> {
  const { user } = await supabase<{ user?: AuthUser }>('/verify', { body: { type: 'phone_change', phone, token: code } });
  if (user?.id !== authId) throw new HttpError(422, 'That code is wrong or has expired');
}

/**
 * Texts a sign-in code to the number RailX has on record.
 * Someone with only the password can change the number held by Supabase, so it is put back first.
 */
export async function sendSignInCode(authId: string, phone: string): Promise<void> {
  await requirePhoneCodes();
  const current = await supabase<AuthUser>(`/admin/users/${authId}`, { method: 'GET', admin: true });
  if (current.phone !== digits(phone)) {
    await supabase(`/admin/users/${authId}`, { method: 'PUT', admin: true, body: { phone, phone_confirm: true } });
  }
  await supabase('/otp', { body: { phone, create_user: false } });
}

export async function checkSignInCode(authId: string, phone: string, code: string): Promise<void> {
  const { user } = await supabase<{ user?: AuthUser }>('/verify', { body: { type: 'sms', phone, token: code } });
  if (user?.id !== authId) throw new HttpError(422, 'That code is wrong or has expired');
}
