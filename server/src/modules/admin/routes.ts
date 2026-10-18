import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { Ticket, Train, User, VERIFICATION } from '../../models';
import { newTicketCode } from '../tickets/rules';

const router = Router();
router.use(authenticate, requireRole('admin'));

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
    departureTime: z.string().datetime(), seat: z.string(), seatClass: z.string(),
    originalPrice: z.number().positive(), journeyCancelled: z.boolean().optional(),
  }).parse(req.body);
  const t = await Ticket.create({
    ticketCode: newTicketCode(), owner: b.ownerId, train: b.trainId, from: b.from, to: b.to,
    departureTime: new Date(b.departureTime), seat: b.seat, seatClass: b.seatClass,
    originalPrice: b.originalPrice, journeyCancelled: b.journeyCancelled ?? false,
    history: [{ event: 'ISSUED_DEMO', to: b.ownerId }],
  });
  res.status(201).json({ id: String(t._id), ticketCode: t.ticketCode });
}));

export default router;
