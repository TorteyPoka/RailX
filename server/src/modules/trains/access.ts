import { Ticket } from '../../models';

export async function hasValidTicket(userId: string, trainId: string): Promise<boolean> {
  const ticket = await Ticket.exists({
    owner: userId,
    train: trainId,
    status: 'ACTIVE',
    journeyCancelled: { $ne: true },
    departureTime: { $gt: new Date() },
  });
  return Boolean(ticket);
}