import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { Train } from '../../models';
import { broadcastLocation } from '../../socket';
import { describeLocation, locationInput } from './location';
import { currentRun, routeLine, savedProgress, trackTrain } from './progress';

const router = Router();
router.use(authenticate);

const details = (t: any) => ({ id: String(t._id), name: t.name, number: t.number, stations: t.stations ?? [] });

router.get('/', wrap(async (req, res) => {
  const filter = req.user!.role === 'driver' ? { assignedDriver: req.user!.id } : {};
  const trains = await Train.find(filter).select('name number stations').sort({ number: 1 }).lean();
  res.json({ trains: trains.map(details) });
}));

/** Any signed-in user can follow any train. */
router.get('/:id', wrap(async (req, res) => {
  const train = await Train.findById(req.params.id).lean();
  if (!train) throw new HttpError(404, 'Train not found');
  const run = currentRun(train);
  res.json({ train: details(train), location: describeLocation(train), run, route: run ? routeLine(train.number, run.runDate) : [] });
}));

router.post('/:id/location', requireRole('driver'), wrap(async (req, res) => {
  const body = locationInput.parse(req.body);
  const now = new Date();
  const recordedAt = body.timestamp ? new Date(body.timestamp) : now;
  if (recordedAt.getTime() > now.getTime() + 60_000) throw new HttpError(400, 'Timestamp is in the future');

  const own = await Train.findOne({ _id: req.params.id, assignedDriver: req.user!.id }).select('number progress').lean();
  if (!own) {
    const exists = await Train.exists({ _id: req.params.id });
    throw new HttpError(exists ? 403 : 404, exists ? 'You are not assigned to this train' : 'Train not found');
  }
  // A position far from the route is still shown on the map, but does not change the times.
  const progress = trackTrain(own.number!, body, savedProgress(own as any), now);
  const train = await Train.findByIdAndUpdate(
    own._id,
    { $set: { location: { lat: body.lat, lng: body.lng, speed: body.speed, recordedAt, receivedAt: now }, ...(progress ? { progress } : {}) } },
    { new: true },
  ).lean();
  broadcastLocation(String(own._id));
  res.json({ location: describeLocation(train!, now), delayMinutes: progress?.delay ?? null });
}));

export default router;
