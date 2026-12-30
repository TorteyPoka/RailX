import { z } from 'zod';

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
