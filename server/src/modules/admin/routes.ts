import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { ResaleListing, Ticket, Train, User } from '../../models';

const router = Router();
router.use(authenticate, requireRole('admin'));

router.get('/users', wrap(async (_req, res) => {
  const users = await User.find({ role: { $ne: 'admin' } }).sort({ createdAt: -1 }).lean();
  res.json({ users: users.map((u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role })) });
}));

router.get('/trains', wrap(async (_req, res) => {
  const trains = await Train.find().select('name number stations.name assignedDriver').sort({ number: 1 }).lean();
  res.json({
    trains: trains.map((t) => ({
      id: String(t._id), name: t.name, number: t.number,
      from: t.stations[0]?.name, to: t.stations[t.stations.length - 1]?.name,
      masterId: t.assignedDriver ? String(t.assignedDriver) : null,
    })),
  });
}));

/** Makes an account the Train Master of one train. A passenger account becomes a Train Master account. */
router.put('/trains/:id/master', wrap(async (req, res) => {
  const { userId } = z.object({ userId: z.string() }).parse(req.body);
  const user = await User.findOne({ _id: userId, role: { $ne: 'admin' } });
  if (!user) throw new HttpError(404, 'Account not found');
  const train = await Train.findById(req.params.id);
  if (!train) throw new HttpError(404, 'Train not found');

  if (user.role !== 'driver') {
    // A Train Master has no tickets to sell, so take any of theirs off the market.
    await ResaleListing.updateMany({ seller: user._id, status: 'ACTIVE' }, { $set: { status: 'CANCELLED' } });
    await Ticket.updateMany({ owner: user._id, status: 'LISTED' }, { $set: { status: 'ACTIVE' } });
    user.role = 'driver';
    await user.save();
  }
  await Train.updateMany({ assignedDriver: user._id }, { $unset: { assignedDriver: 1 } });
  await Train.updateOne({ _id: train._id }, { assignedDriver: user._id });
  res.json({ id: String(train._id), masterId: String(user._id) });
}));

export default router;
