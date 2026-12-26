import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { ResaleListing, Ticket, User } from '../../models';
import { canTrack } from '../trains/access';
import { estimateArrival } from '../trains/location';
import { mockIdentityVerifier, simulatedPayment } from './adapters';
import { checkEligibility, newTicketCode } from './rules';

export const resaleRouter = Router();
export const ticketsRouter = Router();
resaleRouter.use(authenticate);
ticketsRouter.use(authenticate);

const oid = (v: string) => {
  if (!Types.ObjectId.isValid(v)) throw new HttpError(400, 'Invalid id');
  return v;
};

const populateListing = [
  { path: 'seller', select: 'name' },
  { path: 'ticket', populate: { path: 'train', select: 'name number stations location' } },
];

function toCard(l: any, viewerId: string, arrivalEstimate: ReturnType<typeof estimateArrival> = null) {
  const t = l.ticket;
  return {
    id: String(l._id),
    askingPrice: l.askingPrice,
    status: l.status,
    createdAt: l.createdAt,
    isMine: String(l.seller._id) === viewerId,
    sellerName: String(l.seller.name).split(' ')[0],
    ticket: {
      from: t.from, to: t.to, departureTime: t.departureTime,
      seat: t.seat, seatClass: t.seatClass, originalPrice: t.originalPrice,
    },
    train: { id: String(t.train._id), name: t.train.name, number: t.train.number, stations: t.train.stations ?? [] },
    location: null,
    arrivalEstimate: arrivalEstimate ?? estimateArrival(t.train, t.to, new Date(), t.from, t.departureTime),
  };
}

const ownTicket = (t: any) => ({
  id: String(t._id), ticketCode: t.ticketCode, status: t.status,
  from: t.from, to: t.to, departureTime: t.departureTime, seat: t.seat, seatClass: t.seatClass,
  originalPrice: t.originalPrice,
  train: t.train && t.train.name ? { id: String(t.train._id), name: t.train.name, number: t.train.number } : { id: String(t.train) },
});

const requireVerified = (status: string, who: string) => {
  if (status !== 'VERIFIED') throw new HttpError(403, `${who} identity is ${status.toLowerCase()} (mock verification) — must be VERIFIED`);
};

ticketsRouter.get('/mine', wrap(async (req, res) => {
  const me = req.user!.id;
  const [tickets, listings] = await Promise.all([
    Ticket.find({ owner: me }).sort({ departureTime: 1 }).populate('train', 'name number').lean(),
    ResaleListing.find({ seller: me, status: 'ACTIVE' }).select('ticket').lean(),
  ]);
  const listingByTicket = new Map(listings.map((l) => [String(l.ticket), String(l._id)]));
  res.json({
    tickets: tickets.map((t) => ({
      ...ownTicket(t),
      listingId: listingByTicket.get(String(t._id)) ?? null,
      canTrack: canTrack(t as any),
      eligibility: checkEligibility(t as any, me),
    })),
  });
}));

resaleRouter.get('/', wrap(async (req, res) => {
  const { page, limit, arrivalStation, arriveBy } = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    arrivalStation: z.string().trim().min(1).optional(),
    arriveBy: z.coerce.date().optional(),
  }).parse(req.query);
  if (Boolean(arrivalStation) !== Boolean(arriveBy)) throw new HttpError(400, 'arrivalStation and arriveBy must be provided together');
  // Tickets for trains that have left can no longer be bought.
  const upcoming = await Ticket.distinct('_id', { status: 'LISTED', departureTime: { $gt: new Date() } });
  const filter = { status: 'ACTIVE', ticket: { $in: upcoming } };
  const allItems: any[] | null = arrivalStation
    ? await ResaleListing.find(filter).sort({ createdAt: -1 }).populate(populateListing).lean() as any[]
    : null;
  const matchingItems = allItems?.filter((listing) => {
    const estimate = estimateArrival(listing.ticket.train, arrivalStation!, new Date(), listing.ticket.from, listing.ticket.departureTime);
    return estimate !== null && estimate.etaAt <= arriveBy!.toISOString();
  }) ?? null;
  const total = matchingItems ? matchingItems.length : await ResaleListing.countDocuments(filter);
  const items = (matchingItems ?? await ResaleListing.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(populateListing).lean());
  const pageItems = matchingItems ? matchingItems.slice((page - 1) * limit, page * limit) : items;
  res.json({ listings: pageItems.map((l) => toCard(l, req.user!.id, arrivalStation ? estimateArrival(l.ticket.train, arrivalStation, new Date(), l.ticket.from, l.ticket.departureTime) : null)), page, limit, total });
}));

resaleRouter.get('/:id', wrap(async (req, res) => {
  const l = await ResaleListing.findById(oid(req.params.id)).populate(populateListing).lean();
  if (!l) throw new HttpError(404, 'Listing not found');
  res.json({ listing: toCard(l, req.user!.id) });
}));

resaleRouter.post('/', requireRole('passenger'), wrap(async (req, res) => {
  const body = z.object({ ticketId: z.string(), askingPrice: z.number().positive() }).parse(req.body);
  const me = req.user!.id;
  requireVerified(await mockIdentityVerifier.getStatus(req.user!), 'Seller');

  const ticket = await Ticket.findById(oid(body.ticketId)).lean();
  if (!ticket) throw new HttpError(404, 'Ticket not found');
  const elig = checkEligibility(ticket as any, me, body.askingPrice);
  if (!elig.ok) throw new HttpError(422, elig.reason);

  const locked = await Ticket.findOneAndUpdate(
    { _id: ticket._id, owner: me, status: 'ACTIVE' },
    { $set: { status: 'LISTED' }, $push: { history: { event: 'LISTED', from: me, note: `asking ${body.askingPrice}` } } },
  );
  if (!locked) throw new HttpError(409, 'Ticket is already listed or no longer available');
  try {
    const listing = await ResaleListing.create({ ticket: ticket._id, seller: me, askingPrice: body.askingPrice });
    res.status(201).json({ listing: { id: String(listing._id), status: listing.status, askingPrice: listing.askingPrice } });
  } catch (e) {
    await Ticket.updateOne({ _id: ticket._id, status: 'LISTED' }, { $set: { status: 'ACTIVE' } });
    throw e;
  }
}));

resaleRouter.delete('/:id', requireRole('passenger'), wrap(async (req, res) => {
  const listing = await ResaleListing.findOneAndUpdate(
    { _id: oid(req.params.id), seller: req.user!.id, status: 'ACTIVE' },
    { $set: { status: 'CANCELLED' } },
  );
  if (!listing) throw new HttpError(404, 'No active listing of yours with that id (it may be sold or processing)');
  await Ticket.updateOne(
    { _id: listing.ticket, owner: req.user!.id, status: 'LISTED' },
    { $set: { status: 'ACTIVE' }, $push: { history: { event: 'WITHDRAWN', from: req.user!.id } } },
  );
  res.status(204).end();
}));

resaleRouter.post('/:id/purchase', requireRole('passenger'), wrap(async (req, res) => {
  const buyerId = req.user!.id;
  const id = oid(req.params.id);
  requireVerified(await mockIdentityVerifier.getStatus(req.user!), 'Buyer');

  const existing = await ResaleListing.findById(id).lean();
  if (!existing) throw new HttpError(404, 'Listing not found');

  if (existing.status === 'SOLD' && String(existing.buyer) === buyerId) {
    const mine = await Ticket.findOne({ previousTicket: existing.ticket, owner: buyerId }).populate('train', 'name number').lean();
    if (mine) return res.status(200).json({ ticket: ownTicket(mine), replay: true });
  }
  if (String(existing.seller) === buyerId) throw new HttpError(400, 'You cannot buy your own listing');

  const seller = await User.findById(existing.seller).lean();
  if (!seller) throw new HttpError(409, 'Seller no longer exists');
  requireVerified(await mockIdentityVerifier.getStatus(seller as any), 'Seller');

  const oldTicket = await Ticket.findById(existing.ticket).lean();
  if (!oldTicket || oldTicket.departureTime.getTime() <= Date.now()) throw new HttpError(409, 'Train has already departed');

  const claimed = await ResaleListing.findOneAndUpdate(
    { _id: id, status: 'ACTIVE' },
    { $set: { status: 'PROCESSING', buyer: buyerId } },
    { new: true },
  );
  if (!claimed) throw new HttpError(409, 'Listing is no longer available');

  let transferred = false;
  let reference = '';
  try {
    const pay = await simulatedPayment.charge({ amount: claimed.askingPrice, buyerId, reference: `listing-${id}` });
    reference = pay.reference;
    if (pay.status !== 'PAID') throw new HttpError(402, 'Payment failed');

    const old = await Ticket.findOneAndUpdate(
      { _id: claimed.ticket, owner: claimed.seller, status: 'LISTED' },
      { $set: { status: 'TRANSFERRED' }, $push: { history: { event: 'TRANSFERRED_OUT', from: claimed.seller, to: buyerId } } },
      { new: true },
    ).lean();
    if (!old) throw new HttpError(409, 'Ticket is no longer transferable');
    transferred = true;

    const fresh = await Ticket.create({
      ticketCode: newTicketCode(), owner: buyerId, train: old.train, from: old.from, to: old.to,
      departureTime: old.departureTime, runDate: old.runDate, seat: old.seat, seatClass: old.seatClass, originalPrice: old.originalPrice,
      status: 'ACTIVE', previousTicket: old._id,
      history: [{ event: 'TRANSFERRED_IN', from: claimed.seller, to: buyerId }],
    });
    await ResaleListing.updateOne({ _id: id }, { $set: { status: 'SOLD', payment: { reference, status: 'PAID' } } });
    const populated = await Ticket.findById(fresh._id).populate('train', 'name number').lean();
    return res.status(201).json({ ticket: ownTicket(populated) });
  } catch (e) {
    if (transferred) await Ticket.updateOne({ _id: claimed.ticket, status: 'TRANSFERRED' }, { $set: { status: 'LISTED' } });
    if (reference) await simulatedPayment.refund(reference);
    await ResaleListing.updateOne({ _id: id, status: 'PROCESSING' }, { $set: { status: 'ACTIVE' }, $unset: { buyer: 1 } });
    throw e;
  }
}));
