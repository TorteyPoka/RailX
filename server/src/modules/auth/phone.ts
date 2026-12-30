import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Router, raw } from 'express';
import { z } from 'zod';
import { config } from '../../config';
import { wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { PhoneCheck, User } from '../../models';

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

const smsNumber = normalisePhone(config.smsNumber ?? '');
/** On when a phone with the textbee app can receive texts for RailX. */
export const phoneChecksOn = Boolean(smsNumber && config.textbeeWebhookSecret && config.textbeeWebhookSecret.length >= 20);
if (!phoneChecksOn && (config.smsNumber || config.textbeeWebhookSecret)) {
  console.warn('Phone checks are off: SMS_NUMBER must be a Bangladesh mobile number and TEXTBEE_WEBHOOK_SECRET at least 20 characters.');
}

type Purpose = 'verify' | 'sign-in';
const LIFETIME_MS = 10 * 60_000;

/**
 * Gives the person a text to send to RailX from `phone`. Its arrival proves they hold that number, at no cost to RailX.
 * Asking again soon returns the same text, so one already on its way still counts.
 */
export async function startPhoneCheck(user: string, sessionId: string, purpose: Purpose, phone: string) {
  if (!phoneChecksOn) throw new HttpError(503, 'Phone checks are not set up');
  const key = { user, sessionId, purpose };
  let check = await PhoneCheck.findOne({ ...key, phone, expiresAt: { $gt: new Date(Date.now() + LIFETIME_MS / 2) } }).lean();
  check ??= await PhoneCheck.findOneAndUpdate(
    key,
    { phone, code: String(randomInt(100_000, 1_000_000)), expiresAt: new Date(Date.now() + LIFETIME_MS) },
    { upsert: true, new: true },
  ).lean();
  // The purpose is in the text, so someone tricked into sending it can see what it does.
  return { number: smsNumber!, message: `RailX ${purpose} ${check!.code}`, expiresAt: check!.expiresAt };
}

/** Finishes the check that a received text belongs to. Returns false when it belongs to none. */
export async function receiveText(sender: string, message: string): Promise<boolean> {
  const phone = normalisePhone(sender);
  const code = /(?<!\d)\d{6}(?!\d)/.exec(message)?.[0];
  if (!phone || !code) return false;
  const check = await PhoneCheck.findOneAndDelete({ phone, code, expiresAt: { $gt: new Date() } }).lean();
  if (!check) return false;
  if (check.purpose === 'verify') {
    await User.updateOne({ _id: check.user }, { phone, phoneVerified: true }).catch((e) => {
      if (e.code !== 11000) throw e; // Another account verified this number in the meantime.
    });
  } else {
    await User.updateOne(
      { _id: check.user, phone, 'twoStep.method': 'phone' },
      { $push: { 'twoStep.sessions': { $each: [check.sessionId], $slice: -20 } } },
    );
  }
  return true;
}

/** Checks textbee's `X-Textbee-Signature: t=<seconds>,v1=<hex>` header, at most 5 minutes old. */
export function isFromTextbee(header: string | undefined, body: Buffer, secret: string, now = Date.now()): boolean {
  const parts = new Map((header ?? '').split(',').map((part) => part.trim().split(/=(.*)/s, 2) as [string, string]));
  const time = parts.get('t') ?? '';
  const signature = Buffer.from(parts.get('v1') ?? '', 'hex');
  if (!/^\d+$/.test(time) || Math.abs(now / 1000 - Number(time)) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${time}.`).update(body).digest();
  return signature.length === expected.length && timingSafeEqual(signature, expected);
}

/** textbee calls this for each text the RailX phone receives. The signature covers the raw body, so it is read before JSON parsing. */
export const smsWebhook = Router();
smsWebhook.post('/textbee', raw({ type: () => true, limit: '50kb' }), wrap(async (req, res) => {
  if (!phoneChecksOn) throw new HttpError(503, 'Phone checks are not set up');
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!isFromTextbee(req.get('X-Textbee-Signature'), body, config.textbeeWebhookSecret!)) throw new HttpError(401, 'Invalid signature');
  let event: unknown;
  try { event = JSON.parse(body.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
  const text = z.object({ webhookEvent: z.literal('MESSAGE_RECEIVED'), sender: z.string(), message: z.string() }).safeParse(event);
  // Other texts are fine too: anything but a 2xx makes textbee send them again.
  if (text.success) await receiveText(text.data.sender, text.data.message);
  res.status(204).end();
}));
