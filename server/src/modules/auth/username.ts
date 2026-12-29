import { randomInt } from 'node:crypto';
import { z } from 'zod';

/** Starts with a letter, so it can never be mistaken for a phone number, and has no @, so never for an email. */
export const usernameSchema = z.string().trim().toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,19}$/, 'must be 3 to 20 letters, numbers or underscores, starting with a letter');

export function suggestUsername(name: string): string {
  const letters = name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 14);
  return `${letters.length >= 2 ? letters : 'user'}${randomInt(1000, 10_000)}`;
}
