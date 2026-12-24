import { config } from '../../config';
import { Ticket } from '../../models';

interface TrackableTicket {
  status: string;
  departureTime: Date;
  journeyCancelled?: boolean | null;
}

const earliestDeparture = (now: Date) => new Date(now.getTime() - config.trackingHoursAfterDeparture * 3_600_000);

/** A ticket gives access to its train's location before departure and for the length of the journey. */
export function canTrack(ticket: TrackableTicket, now: Date = new Date()): boolean {
  return ticket.status === 'ACTIVE' && !ticket.journeyCancelled && ticket.departureTime > earliestDeparture(now);
}

/** The same rule as canTrack, as a database filter. */
const trackableFilter = () => ({
  status: 'ACTIVE' as const,
  journeyCancelled: { $ne: true },
  departureTime: { $gt: earliestDeparture(new Date()) },
});

export async function hasValidTicket(userId: string, trainId: string): Promise<boolean> {
  return Boolean(await Ticket.exists({ owner: userId, train: trainId, ...trackableFilter() }));
}

export async function validTicketOwners(trainId: string): Promise<Set<string>> {
  const owners = await Ticket.distinct('owner', { train: trainId, ...trackableFilter() });
  return new Set(owners.map(String));
}
