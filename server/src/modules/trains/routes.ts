import { Router } from 'express';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { Train } from '../../models';
import { broadcastLocation } from '../../socket';
import { hasValidTicket } from './access';
import { describeLocation, locationInput } from './location';

const router = Router();
router.use(authenticate);

const details = (t: any) => ({
  id: String(t._id),
  name: t.name,
  number: t.number,
  stations: t.stations ?? [],
});
const summary = (t: any) => ({ ...details(t), location: describeLocation(t) });

router.get('/', wrap(async (req, res) => {
  const isDriver = req.user!.role === 'driver';
  const trains = await Train.find(isDriver ? { assignedDriver: req.user!.id } : {}).select('-assignedDriver').lean();
  // Only a driver's own trains include a position here; ticket holders use /:id/location.
  res.json({ trains: trains.map(isDriver ? summary : details) });
}));

router.get('/:id/location', wrap(async (req, res) => {
  const train = await Train.findById(req.params.id).lean();
  if (!train) throw new HttpError(404, 'Train not found');
  if (!(await hasValidTicket(req.user!.id, req.params.id))) throw new HttpError(403, 'A valid ticket for this train is required');
  res.json({ train: summary(train) });
}));

router.post('/:id/location', requireRole('driver'), wrap(async (req, res) => {
  const body = locationInput.parse(req.body);
  const now = new Date();
  let recordedAt: Date | undefined;
  if (body.timestamp) {
    recordedAt = new Date(body.timestamp);
    if (recordedAt.getTime() > now.getTime() + 60_000) throw new HttpError(400, 'Timestamp is in the future');
  }
  const train = await Train.findOneAndUpdate(
    { _id: req.params.id, assignedDriver: req.user!.id },
    { $set: { location: { lat: body.lat, lng: body.lng, speed: body.speed, recordedAt: recordedAt ?? now, receivedAt: now } } },
    { new: true },
  ).lean();
  if (!train) {
    const exists = await Train.exists({ _id: req.params.id });
    throw new HttpError(exists ? 403 : 404, exists ? 'You are not assigned to this train' : 'Train not found');
  }
  const location = describeLocation(train, now);
  // The position is already saved, so a failed broadcast must not make the driver's phone retry.
  await broadcastLocation(String(train._id), location).catch((e) => console.error('Location broadcast failed:', e));
  res.json({ location });
}));

export default router;
