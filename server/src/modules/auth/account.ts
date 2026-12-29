import { Router } from 'express';
import { z } from 'zod';
import { authenticate, bearer, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { User } from '../../models';
import { checkEmailCode, sendEmailCode } from './codes';
import { finishPhoneChange, phoneSchema, startPhoneChange } from './phone';
import { codeSchema } from './routes';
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

const verified = (id: string, phone: string) =>
  update(id, { phone, phoneVerified: true }).catch(taken('This number is already used by another account'));

/** Answers with the user when the number needs no code, because Supabase has confirmed it before. */
router.post('/phone', wrap(async (req, res) => {
  const { phone } = z.object({ phone: phoneSchema }).parse(req.body);
  if (await User.exists({ phone, phoneVerified: true, _id: { $ne: req.user!.id } })) throw new HttpError(409, 'This number is already used by another account');
  if (await startPhoneChange(req.claims!.sub, bearer(req), phone)) return res.json(await verified(req.user!.id, phone));
  res.status(204).end();
}));

router.post('/phone/verify', wrap(async (req, res) => {
  const { phone, code } = codeSchema.extend({ phone: phoneSchema }).parse(req.body);
  await finishPhoneChange(req.claims!.sub, phone, code);
  res.json(await verified(req.user!.id, phone));
}));

/** Turns 2-step sign-in on. Only the session that does so stays signed in without a code. */
const turnOn = (id: string, sessionId: string, method: 'totp' | 'phone' | 'email', email?: string) =>
  update(id, { twoStep: { method, email, sessions: [sessionId] } });

router.put('/two-step', wrap(async (req, res) => {
  const { method } = z.object({ method: z.enum(['totp', 'phone']) }).parse(req.body);
  if (method === 'totp' && req.claims!.aal !== 'aal2') throw new HttpError(403, 'Enter a code from your authenticator app first');
  if (method === 'phone' && !(await User.exists({ _id: req.user!.id, phoneVerified: true }))) throw new HttpError(422, 'Verify your phone number first');
  res.json(await turnOn(req.user!.id, req.claims!.session_id, method));
}));

router.post('/two-step/email', wrap(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().toLowerCase().email().max(120) }).parse(req.body);
  const me = await User.findById(req.user!.id).lean();
  if (email === me!.email) throw new HttpError(422, 'Use a different email from the one you sign in with');
  await sendEmailCode(req.user!.id, 'enable', email);
  res.status(204).end();
}));

router.post('/two-step/email/verify', wrap(async (req, res) => {
  const { code } = codeSchema.parse(req.body);
  const email = await checkEmailCode(req.user!.id, 'enable', code);
  res.json(await turnOn(req.user!.id, req.claims!.session_id, 'email', email));
}));

router.delete('/two-step', wrap(async (req, res) => {
  res.json(await update(req.user!.id, { $unset: { twoStep: 1 } }));
}));

export default router;
