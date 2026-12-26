import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { Ticket, Train, User, VERIFICATION } from '../../models';
import { newTicketCode } from '../tickets/rules';
import { bangladeshDate, findRun, runningServices } from '../trains/timetable';

const router = Router();
router.use(authenticate, requireRole('admin'));

router.get('/users', wrap(async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).lean();
  res.json({ users: users.map((u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role, verificationStatus: u.verificationStatus })) });
}));

router.get('/trains', wrap(async (_req, res) => {
  const trains = await Train.find().select('-location').sort({ number: 1 }).lean();
  const services = runningServices();
  res.json({
    trains: trains.map((t) => {
      const service = services.get(t.number);
      const departures = new Map(service?.stops.map((stop) => [stop.station, stop.departure]));
      return {
        id: String(t._id), name: t.name, number: t.number,
        driverId: t.assignedDriver ? String(t.assignedDriver) : null,
        offDays: service?.offDays ?? [],
        stops: t.stations.map((s) => ({ name: s.name, departure: departures.get(s.name) ?? null })),
      };
    }),
  });
}));

router.patch('/users/:id/verification', wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(VERIFICATION) }).parse(req.body);
  const user = await User.findByIdAndUpdate(req.params.id, { verificationStatus: status }, { new: true });
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ id: String(user._id), verificationStatus: user.verificationStatus });
}));

router.patch('/trains/:id/driver', wrap(async (req, res) => {
  const { driverId } = z.object({ driverId: z.string() }).parse(req.body);
  const driver = await User.findOne({ _id: driverId, role: 'driver' });
  if (!driver) throw new HttpError(404, 'Driver not found');
  const train = await Train.findByIdAndUpdate(req.params.id, { assignedDriver: driver._id }, { new: true });
  if (!train) throw new HttpError(404, 'Train not found');
  res.json({ id: String(train._id), assignedDriver: String(driver._id) });
}));

router.post('/tickets', wrap(async (req, res) => {
  const b = z.object({
    ownerId: z.string(), trainId: z.string(), from: z.string(), to: z.string(),
    departureTime: z.string().datetime(), seat: z.string().trim().min(1), seatClass: z.string().trim().min(1),
    originalPrice: z.number().positive(), journeyCancelled: z.boolean().optional(),
  }).parse(req.body);
  const [owner, train] = await Promise.all([User.findOne({ _id: b.ownerId, role: 'passenger' }).lean(), Train.findById(b.trainId).lean()]);
  if (!owner) throw new HttpError(404, 'Passenger not found');
  if (!train) throw new HttpError(404, 'Train not found');
  const stops = train.stations.map((s) => s.name);
  if (!stops.includes(b.from) || stops.indexOf(b.to) <= stops.indexOf(b.from)) throw new HttpError(400, 'The train does not run between these stations in this direction');
  const departureTime = new Date(b.departureTime);
  const date = bangladeshDate(departureTime);
  const runDate = findRun(train.number, b.from, b.to, date)?.runDate ?? date;
  const t = await Ticket.create({
    ticketCode: newTicketCode(), owner: b.ownerId, train: b.trainId, from: b.from, to: b.to,
    departureTime, runDate, seat: b.seat, seatClass: b.seatClass,
    originalPrice: b.originalPrice, journeyCancelled: b.journeyCancelled ?? false,
    history: [{ event: 'ISSUED_DEMO', to: b.ownerId }],
  });
  res.status(201).json({ id: String(t._id), ticketCode: t.ticketCode });
}));

export default router;
