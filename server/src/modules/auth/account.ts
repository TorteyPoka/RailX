import { Router } from 'express';
import { z } from 'zod';
import { authenticate, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { User } from '../../models';
import { checkEmailCode, codeSchema, sendEmailCode } from './codes';
import { phoneSchema } from './phone';
import { supabase } from '../../supabase';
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
  res.json(await update(req.user!.id, { 'twoStep.on': true }));
}));

/** Also removes the authenticator, which Supabase would not let someone do who signed in with their backup email. */
router.delete('/two-step', wrap(async (req, res) => {
  const factors = `/admin/users/${req.claims!.sub}/factors`;
  for (const { id } of await supabase<{ id: string }[]>(factors, { method: 'GET', admin: true })) {
    await supabase(`${factors}/${id}`, { method: 'DELETE', admin: true });
  }
  res.json(await update(req.user!.id, { $unset: { twoStep: 1, code: 1 } }));
}));

/** Sends a code to a new backup email, which can replace the authenticator app at sign-in once confirmed. */
router.post('/backup-email', wrap(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().email().max(120) }).parse(req.body);
  const me = await User.findById(req.user!.id).lean();
  if (!me!.twoStep?.on) throw new HttpError(409, 'Turn on 2-step sign-in first');
  if (email === me!.email) throw new HttpError(422, 'Use a different email from the one you sign in with');
  await sendEmailCode(req.user!.id, 'add', email);
  res.status(204).end();
}));

// Changing the backup email signs out the other sessions that came in through the old one.
router.post('/backup-email/verify', wrap(async (req, res) => {
  const email = await checkEmailCode(req.user!.id, 'add', codeSchema.parse(req.body).code);
  res.json(await update(req.user!.id, { 'twoStep.backupEmail': email, 'twoStep.sessions': [req.claims!.session_id] }));
}));

router.delete('/backup-email', wrap(async (req, res) => {
  res.json(await update(req.user!.id, { $unset: { 'twoStep.backupEmail': 1, code: 1 }, 'twoStep.sessions': [req.claims!.session_id] }));
}));

export default router;
