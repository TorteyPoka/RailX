import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { authenticate, requireNid, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { ResaleListing, SEAT_HOLDING_STATUS, Ticket, Train } from '../../models';
import { runState } from '../trains/progress';
import { bangladeshDate, findRun } from '../trains/timetable';
import { boardingStops, isExpired, newTicketCode } from './rules';

export const resaleRouter = Router();
export const ticketsRouter = Router();
resaleRouter.use(authenticate);
ticketsRouter.use(authenticate);

const oid = (v: string) => {
  if (!Types.ObjectId.isValid(v)) throw new HttpError(400, 'Invalid id');
  return v;
};

const TRAIN_FIELDS = 'name number progress location';
const populateListing = [
  { path: 'seller', select: 'name' },
  { path: 'ticket', populate: { path: 'train', select: TRAIN_FIELDS } },
];

/** `ticket.train` must be populated. */
const runOf = (t: any, now?: Date) => (t.train?.number ? runState(t.train, t.runDate ?? bangladeshDate(t.departureTime), now) : null);

const ticketView = (t: any) => ({
  id: String(t._id), ticketCode: t.ticketCode, from: t.from, to: t.to, departureTime: t.departureTime,
  seat: t.seat, seatClass: t.seatClass, originalPrice: t.originalPrice,
  train: { id: String(t.train._id), name: t.train.name, number: t.train.number },
});

function toCard(l: any, viewerId: string, station?: string) {
  const t = l.ticket;
  const run = runOf(t);
  const boarding = boardingStops(run, t.from, t.to);
  const chosen = station ? boarding.find((s) => s.station === station) : boarding[0];
  return {
    id: String(l._id),
    askingPrice: l.askingPrice,
    status: l.status,
    isMine: String(l.seller._id) === viewerId,
    sellerName: String(l.seller.name).split(' ')[0],
    ticket: ticketView(t),
    boardingStations: boarding.map((s) => s.station),
    boarding: chosen ?? null,
    delayMinutes: run?.delayMinutes ?? null,
    source: run?.source ?? 'TIMETABLE',
  };
}

ticketsRouter.get('/mine', wrap(async (req, res) => {
  const me = req.user!.id;
  const [tickets, listings] = await Promise.all([
    Ticket.find({ owner: me }).sort({ departureTime: -1 }).populate('train', TRAIN_FIELDS).lean(),
    ResaleListing.find({ seller: me, status: 'ACTIVE' }).select('ticket').lean(),
  ]);
  const listingByTicket = new Map(listings.map((l) => [String(l.ticket), String(l._id)]));
  res.json({
    tickets: tickets.map((t: any) => {
      const run = runOf(t);
      const held = (SEAT_HOLDING_STATUS as readonly string[]).includes(t.status);
      const expired = held && isExpired(run, t.to);
      return {
        ...ticketView(t),
        status: expired ? 'EXPIRED' : t.status,
        listingId: listingByTicket.get(String(t._id)) ?? null,
        canResell: !expired && t.status === 'ACTIVE' && boardingStops(run, t.from, t.to).length > 0,
        delayMinutes: run?.delayMinutes ?? null,
        source: run?.source ?? 'TIMETABLE',
        boarding: run?.stops.find((s) => s.station === t.from) ?? null,
        arrival: run?.stops.find((s) => s.station === t.to) ?? null,
      };
    }),
  });
}));

/** A passenger records a ticket they already hold. It is not checked with the railway. */
ticketsRouter.post('/', requireRole('passenger'), requireNid, wrap(async (req, res) => {
  const b = z.object({
    trainId: z.string(),
    from: z.string().min(1),
    to: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date such as 2027-01-15'),
    seatClass: z.string().trim().min(1).max(20),
    seat: z.string().trim().toUpperCase().min(1).max(20),
    price: z.number().positive().max(100_000),
  }).parse(req.body);
  const train = await Train.findById(oid(b.trainId)).select(TRAIN_FIELDS).lean();
  if (!train) throw new HttpError(404, 'Train not found');
  const run = findRun(train.number, b.from, b.to, b.date);
  if (!run) throw new HttpError(422, 'This train does not run between these stations on that date');
  if (isExpired(runState(train as any, run.runDate), b.to)) throw new HttpError(422, 'This journey is already over');

  const seat = { train: train._id, runDate: run.runDate, seat: b.seat };
  const taken = 'That seat on this train is already registered';
  if (await Ticket.exists({ ...seat, status: { $in: SEAT_HOLDING_STATUS } })) throw new HttpError(409, taken);
  try {
    const ticket = await Ticket.create({
      ...seat, ticketCode: newTicketCode(), owner: req.user!.id, from: b.from, to: b.to,
      departureTime: run.departureTime, seatClass: b.seatClass, originalPrice: b.price,
      history: [{ event: 'ADDED', to: req.user!.id }],
    });
    res.status(201).json({ ticket: { id: String(ticket._id) } });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new HttpError(409, taken);
    throw e;
  }
}));

/** Only tickets someone can still board with are listed, optionally at one station. */
resaleRouter.get('/', wrap(async (req, res) => {
  const { page, limit, station } = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    station: z.string().trim().min(1).optional(),
  }).parse(req.query);
  const listings = await ResaleListing.find({ status: 'ACTIVE' }).sort({ createdAt: -1 }).populate(populateListing).lean();
  const cards = listings.filter((l: any) => l.ticket && l.seller).map((l) => toCard(l, req.user!.id, station)).filter((c) => c.boarding);
  res.json({ listings: cards.slice((page - 1) * limit, page * limit), page, limit, total: cards.length });
}));

resaleRouter.get('/:id', wrap(async (req, res) => {
  const l = await ResaleListing.findById(oid(req.params.id)).populate(populateListing).lean();
  if (!l) throw new HttpError(404, 'Listing not found');
  res.json({ listing: toCard(l, req.user!.id) });
}));

resaleRouter.post('/', requireRole('passenger'), requireNid, wrap(async (req, res) => {
  const body = z.object({ ticketId: z.string(), askingPrice: z.number().positive() }).parse(req.body);
  const me = req.user!.id;
  const ticket: any = await Ticket.findOne({ _id: oid(body.ticketId), owner: me }).populate('train', TRAIN_FIELDS).lean();
  if (!ticket) throw new HttpError(404, 'Ticket not found');
  if (ticket.status !== 'ACTIVE') throw new HttpError(409, 'Ticket is already listed or no longer yours to sell');
  if (!boardingStops(runOf(ticket), ticket.from, ticket.to).length) throw new HttpError(422, 'The train has passed every station where this ticket could be used');
  if (body.askingPrice > ticket.originalPrice) throw new HttpError(422, `Price cannot be more than the ${ticket.originalPrice} you paid`);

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

resaleRouter.post('/:id/purchase', requireRole('passenger'), requireNid, wrap(async (req, res) => {
  const buyerId = req.user!.id;
  const id = oid(req.params.id);
  const existing = await ResaleListing.findById(id).lean();
  if (!existing) throw new HttpError(404, 'Listing not found');

  if (existing.status === 'SOLD' && String(existing.buyer) === buyerId) {
    const mine = await Ticket.findOne({ previousTicket: existing.ticket, owner: buyerId }).populate('train', TRAIN_FIELDS).lean();
    if (mine) return res.status(200).json({ ticket: ticketView(mine), replay: true });
  }
  if (String(existing.seller) === buyerId) throw new HttpError(400, 'You cannot buy your own listing');

  const { station } = z.object({ station: z.string().optional() }).parse(req.body ?? {});
  const oldTicket: any = await Ticket.findById(existing.ticket).populate('train', TRAIN_FIELDS).lean();
  const boarding = oldTicket ? boardingStops(runOf(oldTicket), oldTicket.from, oldTicket.to) : [];
  if (!boarding.length || (station && !boarding.some((s) => s.station === station))) {
    throw new HttpError(409, 'The train has already left that station');
  }

  const claimed = await ResaleListing.findOneAndUpdate(
    { _id: id, status: 'ACTIVE' },
    { $set: { status: 'PROCESSING', buyer: buyerId } },
    { new: true },
  );
  if (!claimed) throw new HttpError(409, 'Listing is no longer available');

  let transferred = false;
  try {
    // Payment is simulated.
    const reference = `SIM-listing-${id}`;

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
    const populated = await Ticket.findById(fresh._id).populate('train', TRAIN_FIELDS).lean();
    return res.status(201).json({ ticket: ticketView(populated) });
  } catch (e) {
    if (transferred) await Ticket.updateOne({ _id: claimed.ticket, status: 'TRANSFERRED' }, { $set: { status: 'LISTED' } });
    await ResaleListing.updateOne({ _id: id, status: 'PROCESSING' }, { $set: { status: 'ACTIVE' }, $unset: { buyer: 1 } });
    throw e;
  }
}));
