import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config';
import { HttpError } from '../../middleware/error';
import { User } from '../../models';

type Purpose = 'add' | 'sign-in';
export const emailCodesOn = Boolean(config.brevoApiKey && config.emailFrom);
const digest = (userId: string, code: string) => createHmac('sha256', config.jwtSecret).update(`code:${userId}:${code}`).digest();

/** Supabase only emails an account's own address, so codes for a backup email go out through Brevo. */
async function sendEmail(to: string, code: string): Promise<void> {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': config.brevoApiKey! },
    body: JSON.stringify({
      sender: { name: 'RailX', email: config.emailFrom },
      to: [{ email: to }],
      subject: 'Your RailX code',
      textContent: `Your RailX code is ${code}. It works for 10 minutes. If you did not ask for it, ignore this email.`,
    }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (res?.ok) return;
  console.error('Brevo refused an email:', res?.status, await res?.text().catch(() => ''));
  throw new HttpError(502, 'The code could not be sent');
}

export async function sendEmailCode(userId: string, purpose: Purpose, email: string): Promise<void> {
  if (!emailCodesOn) throw new HttpError(503, 'Email codes are not set up');
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  const now = Date.now();
  const saved = await User.updateOne(
    { _id: userId, $or: [{ 'code.sentAt': null }, { 'code.sentAt': { $lt: new Date(now - 60_000) } }] },
    { code: { hash: digest(userId, code).toString('hex'), purpose, email, tries: 0, sentAt: new Date(now), expiresAt: new Date(now + 600_000) } },
  );
  if (!saved.matchedCount) throw new HttpError(429, 'Wait a minute before asking for another code');
  try {
    await sendEmail(email, code);
  } catch (e) {
    await User.updateOne({ _id: userId }, { $unset: { code: 1 } });
    throw e;
  }
}

export const codeSchema = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'must have 6 digits') });

/** Uses up the code and returns the address it was sent to. */
export async function checkEmailCode(userId: string, purpose: Purpose, code: string): Promise<string> {
  const wrong = new HttpError(422, 'That code is wrong or has expired');
  const user = await User.findOneAndUpdate(
    { _id: userId, 'code.purpose': purpose, 'code.expiresAt': { $gt: new Date() }, 'code.tries': { $lt: 5 } },
    { $inc: { 'code.tries': 1 } },
  ).select('+code').lean();
  if (!user?.code?.hash || !timingSafeEqual(Buffer.from(user.code.hash, 'hex'), digest(userId, code))) throw wrong;
  const used = await User.updateOne({ _id: userId, 'code.hash': user.code.hash }, { $unset: { code: 1 } });
  if (!used.modifiedCount) throw wrong;
  return user.code.email!;
}
