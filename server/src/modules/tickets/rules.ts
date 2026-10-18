import { randomBytes } from 'crypto';
import { config } from '../../config';

export const newTicketCode = () => `RX-${randomBytes(5).toString('hex').toUpperCase()}`;

interface TicketLike {
  owner: unknown;
  status: string;
  departureTime: Date;
  originalPrice: number;
  journeyCancelled?: boolean | null;
}
export type Eligibility = { ok: true } | { ok: false; reason: string };

export function checkEligibility(
  ticket: TicketLike,
  userId: string,
  askingPrice?: number,
  now: Date = new Date(),
  rules: typeof config.resale = config.resale,
): Eligibility {
  if (String(ticket.owner) !== userId) return { ok: false, reason: 'You do not own this ticket' };
  if (ticket.status !== 'ACTIVE') return { ok: false, reason: `Ticket is ${ticket.status.toLowerCase()} and cannot be listed` };
  if (ticket.journeyCancelled && !rules.allowCancelledJourney)
    return { ok: false, reason: 'Tickets for cancelled journeys are not eligible for resale (refund rules apply)' };
  const cutoff = ticket.departureTime.getTime() - rules.minHoursBeforeDeparture * 3_600_000;
  if (now.getTime() > cutoff) return { ok: false, reason: `Resale closes ${rules.minHoursBeforeDeparture}h before departure` };
  if (askingPrice !== undefined) {
    const max = ticket.originalPrice * rules.maxPriceRatio;
    if (askingPrice <= 0) return { ok: false, reason: 'Price must be positive' };
    if (askingPrice > max) return { ok: false, reason: `Price cannot exceed ${max} (original price × ${rules.maxPriceRatio})` };
  }
  return { ok: true };
}
