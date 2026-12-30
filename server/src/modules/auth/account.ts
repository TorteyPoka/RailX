import { Router } from 'express';
import { z } from 'zod';
import { authenticate, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { User } from '../../models';
import { phoneSchema } from './phone';
import { usernameSchema } from './username';
import { publicUser } from './view';

/** Settings of a fully signed-in user. */
const router = Router();
router.use(authenticate);

const taken = (message: string) => (e: unknown) => {
  if ((e as { code?: number }).code === 11000) throw new HttpError(409, message);
  throw e;
};
const update = async (id: string, change: object) => {
  const user = await User.findByIdAndUpdate(id, change, { new: true }).lean();
  return { user: publicUser(user!) };
};

router.put('/username', wrap(async (req, res) => {
  const { username } = z.object({ username: usernameSchema }).parse(req.body);
  res.json(await update(req.user!.id, { username }).catch(taken('That username is taken')));
}));

router.put('/phone', wrap(async (req, res) => {
  res.json(await update(req.user!.id, z.object({ phone: phoneSchema }).parse(req.body)));
}));

/** Turns 2-step sign-in on. Every session without an authenticator code then has to enter one. */
router.put('/two-step', wrap(async (req, res) => {
  if (req.claims!.aal !== 'aal2') throw new HttpError(403, 'Enter a code from your authenticator app first');
  res.json(await update(req.user!.id, { twoStep: true }));
}));

router.delete('/two-step', wrap(async (req, res) => {
  res.json(await update(req.user!.id, { twoStep: false }));
}));

export default router;
