import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { Train, User } from '../../models';

const router = Router();
router.use(authenticate, requireRole('admin'));

/** Only Train Master (driver) accounts: they are the only ones a train can be given to. */
router.get('/drivers', wrap(async (_req, res) => {
  const drivers = await User.find({ role: 'driver' }).sort({ createdAt: -1 }).lean();
  res.json({ drivers: drivers.map((u) => ({ id: String(u._id), name: u.name, email: u.email })) });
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

/** Makes a driver the Train Master of one train. */
router.put('/trains/:id/master', wrap(async (req, res) => {
  const { userId } = z.object({ userId: z.string() }).parse(req.body);
  const user = await User.findOne({ _id: userId, role: 'driver' });
  if (!user) throw new HttpError(404, 'Driver not found');
  const train = await Train.findById(req.params.id);
  if (!train) throw new HttpError(404, 'Train not found');
  await Train.updateMany({ assignedDriver: user._id }, { $unset: { assignedDriver: 1 } });
  await Train.updateOne({ _id: train._id }, { assignedDriver: user._id });
  res.json({ id: String(train._id), masterId: String(user._id) });
}));

export default router;
