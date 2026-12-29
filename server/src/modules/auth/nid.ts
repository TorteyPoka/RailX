import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config';
import { bangladeshDate } from '../trains/timetable';

/** Smart cards have 10 digits and older cards 13. A 17-digit number is the 13-digit one after the birth year. */
export const nidFields = {
  nid: z.string().transform((v) => v.replace(/[\s-]/g, '')).pipe(z.string().regex(/^(\d{10}|\d{13}|\d{17})$/, 'must have 10, 13 or 17 digits')),
  dateOfBirth: z.string().date('must be a real date')
    .refine((d) => d >= '1900-01-01' && d < bangladeshDate(new Date()), 'must be in the past'),
};

export function matchesBirthYear(b: { nid: string; dateOfBirth: string }, ctx: z.RefinementCtx): void {
  if (b.nid.length === 17 && !b.nid.startsWith(b.dateOfBirth.slice(0, 4))) {
    ctx.addIssue({ code: 'custom', path: ['nid'], message: 'must start with your birth year when it has 17 digits' });
  }
}

/** Stored instead of the number. It stops one NID being used on two accounts. */
export const nidHash = (nid: string) =>
  createHmac('sha256', config.jwtSecret).update(`nid:${nid.length === 17 ? nid.slice(4) : nid}`).digest('hex');

/**
 * MOCK. Only the Election Commission can confirm an NID, and only for organisations it has an agreement with.
 * To go live, replace this body with that call and change NID_METHOD, which is saved with each account,
 * so accounts that only passed the mock can be found and asked again.
 * Numbers ending in 0000 are refused, to show what a failed check looks like.
 */
export const NID_METHOD = 'MOCK';
export async function confirmWithAuthority({ nid }: { nid: string; dateOfBirth: string }): Promise<boolean> {
  return !nid.endsWith('0000');
}
