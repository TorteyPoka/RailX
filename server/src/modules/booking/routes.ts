import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { SEAT_HOLDING_STATUS, Ticket, Train } from '../../models';
import { simulatedPayment } from '../tickets/adapters';
import { newTicketCode } from '../tickets/rules';
import { findRun, type Run } from '../trains/timetable';
import { fare, SEAT_CLASS_NAMES, seatsIn } from './seats';

const router = Router();
router.use(authenticate);

const date = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)), 'must be a date such as 2027-01-15');
const journey = z.object({ from: z.string().min(1), to: z.string().min(1), date });
const seatChoice = journey.extend({ trainId: z.string(), seatClass: z.enum(SEAT_CLASS_NAMES) });

const journeyMinutes = (run: Run) => (run.arrivalTime.getTime() - run.departureTime.getTime()) / 60_000;

async function bookableRun(input: z.infer<typeof seatChoice>) {
  const train = await Train.findById(input.trainId).lean();
  if (!train) throw new HttpError(404, 'Train not found');
  const run = findRun(train.number, input.from, input.to, input.date);
  if (!run) throw new HttpError(422, 'This train does not run between these stations on that date');
  if (run.departureTime <= new Date()) throw new HttpError(422, 'This train has already departed');
  return { train, run };
}

router.get('/stations', wrap(async (_req, res) => {
  const stations: string[] = await Train.distinct('stations.name');
  res.json({ stations: stations.sort((a, b) => a.localeCompare(b)) });
}));

router.get('/search', wrap(async (req, res) => {
  const q = journey.parse(req.query);
  const trains = await Train.find({ 'stations.name': { $all: [q.from, q.to] } }).select('name number').lean();
  const now = new Date();
  const found = trains.flatMap((train) => {
    const run = findRun(train.number, q.from, q.to, q.date);
    return run && run.departureTime > now ? [{ train, run }] : [];
  }).sort((a, b) => a.run.departureTime.getTime() - b.run.departureTime.getTime());

  const results = await Promise.all(found.map(async ({ train, run }) => {
    const taken = new Set(await Ticket.distinct('seat', { train: train._id, runDate: run.runDate, status: { $in: SEAT_HOLDING_STATUS } }));
    return {
      trainId: String(train._id), name: train.name, number: train.number,
      departureTime: run.departureTime, arrivalTime: run.arrivalTime,
      classes: SEAT_CLASS_NAMES.map((seatClass) => ({
        seatClass, fare: fare(seatClass, journeyMinutes(run)), seatsLeft: seatsIn(seatClass).filter((seat) => !taken.has(seat)).length,
      })),
    };
  }));
  res.json({ trains: results });
}));

router.get('/seats', wrap(async (req, res) => {
  const q = seatChoice.parse(req.query);
  const { train, run } = await bookableRun(q);
  const taken = new Set(await Ticket.distinct('seat', { train: train._id, runDate: run.runDate, status: { $in: SEAT_HOLDING_STATUS } }));
  res.json({ fare: fare(q.seatClass, journeyMinutes(run)), seats: seatsIn(q.seatClass).map((seat) => ({ seat, taken: taken.has(seat) })) });
}));

router.post('/', requireRole('passenger'), wrap(async (req, res) => {
  const body = seatChoice.extend({ seat: z.string() }).parse(req.body);
  const buyerId = req.user!.id;
  if (!seatsIn(body.seatClass).includes(body.seat)) throw new HttpError(400, 'No such seat in this class');
  const { train, run } = await bookableRun(body);
  const seat = { train: train._id, runDate: run.runDate, seat: body.seat };
  if (await Ticket.exists({ ...seat, status: { $in: SEAT_HOLDING_STATUS } })) throw new HttpError(409, 'That seat has just been taken. Choose another one.');

  const ticketCode = newTicketCode();
  const price = fare(body.seatClass, journeyMinutes(run));
  const pay = await simulatedPayment.charge({ amount: price, buyerId, reference: `booking-${ticketCode}` });
  if (pay.status !== 'PAID') throw new HttpError(402, 'Payment failed');
  try {
    // The unique seat index decides when two people pay for the same seat at once.
    const ticket = await Ticket.create({
      ...seat, ticketCode, owner: buyerId, from: body.from, to: body.to, departureTime: run.departureTime,
      seatClass: body.seatClass, originalPrice: price, history: [{ event: 'BOOKED', to: buyerId, note: `paid ${pay.reference}` }],
    });
    res.status(201).json({ ticket: { id: String(ticket._id), ticketCode } });
  } catch (e) {
    await simulatedPayment.refund(pay.reference);
    if ((e as { code?: number }).code === 11000) throw new HttpError(409, 'That seat has just been taken. Choose another one.');
    throw e;
  }
}));

export default router;
