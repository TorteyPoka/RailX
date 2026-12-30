import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config';
import { bearer, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { User } from '../../models';
import { authSettings, Claims, supabase, verifyAccessToken } from '../../supabase';
import { checkEmailCode, codeSchema, emailCodesOn, sendEmailCode } from './codes';
import { confirmWithAuthority, nidFields, nidHash, matchesBirthYear, NID_METHOD } from './nid';
import { phoneSchema } from './phone';
import { hasFirstStep, needsSecondStep } from './session';
import { publicUser } from './view';
import { suggestUsername } from './username';

const router = Router();

const isDuplicate = (e: unknown, field: string) =>
  (e as { code?: number }).code === 11000 && Object.keys((e as { keyPattern?: object }).keyPattern ?? {}).includes(field);

/** What the browser needs to reach Supabase. The publishable key is not a secret. */
router.get('/config', wrap(async (_req, res) => {
  const settings = await authSettings();
  res.json({
    supabaseUrl: config.supabaseUrl,
    supabaseKey: config.supabasePublishableKey,
    google: settings.external.google,
    backupEmail: emailCodesOn,
  });
}));

const WINDOW_MS = 15 * 60_000;
const failures = new Map<string, { count: number; until: number }>();
function countAttempt(key: string): void {
  const now = Date.now();
  if (failures.size > 10_000) for (const [k, f] of failures) if (f.until < now) failures.delete(k);
  const entry = failures.get(key);
  if (!entry || entry.until < now) failures.set(key, { count: 1, until: now + WINDOW_MS });
  else if (++entry.count > 10) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes, or reset your password.');
}

/** Signs in with a username. The browser signs in with an email directly at Supabase. */
router.post('/login', wrap(async (req, res) => {
  const body = z.object({ identifier: z.string().trim().min(1).max(60), password: z.string().min(1).max(100) }).parse(req.body);
  const username = body.identifier.toLowerCase();
  countAttempt(username);
  const user = await User.findOne({ username }).lean();
  // An unknown name goes through the same request, so the answer and its timing do not reveal who has an account.
  const session = await supabase<{ access_token: string; refresh_token: string }>('/token?grant_type=password', {
    body: { email: user?.authId ? user.email : 'nobody@railx.invalid', password: body.password },
  });
  failures.delete(username);
  res.json({ access_token: session.access_token, refresh_token: session.refresh_token });
}));

const mask = (email: string) => email.replace(/^(.).*@/, '$1•••@');

/** Who this session belongs to, or the step that is still missing. */
router.get('/me', wrap(async (req, res) => {
  const claims = await verifyAccessToken(bearer(req));
  const user = await User.findOne({ authId: claims.sub }).lean();
  if (!user) return res.json({ step: 'profile' });
  if (needsSecondStep(user, claims)) {
    const backup = emailCodesOn && user.twoStep!.backupEmail;
    return res.json({ step: 'two-step', backupEmail: backup ? mask(backup) : null });
  }
  if (claims.email && claims.email !== user.email) await User.updateOne({ _id: user._id }, { email: claims.email });
  res.json({ step: null, user: publicUser({ ...user, email: claims.email ?? user.email }) });
}));

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: phoneSchema,
  // A driver can do nothing with a train until the admin assigns one. Admins cannot sign up.
  role: z.enum(['passenger', 'driver']).default('passenger'),
  ...nidFields,
});

/** The last step of signing up. Supabase has already confirmed the email, or Google has. */
router.post('/profile', wrap(async (req, res) => {
  const claims = await verifyAccessToken(bearer(req));
  if (!claims.email) throw new HttpError(422, 'Sign up with an email address first');
  const body = profileSchema.superRefine(matchesBirthYear).parse(req.body);
  if (await User.exists({ authId: claims.sub })) throw new HttpError(409, 'Your account is already complete');

  // An account from before Supabase keeps its tickets and role once its owner has proved the email is theirs.
  const existing = await User.findOne({ email: claims.email });
  if (existing?.authId) throw new HttpError(409, 'This email belongs to another account');
  const hash = nidHash(body.nid);
  const taken = 'This NID is already used by another account';
  if (await User.exists({ 'nid.hash': hash, ...(existing ? { _id: { $ne: existing._id } } : {}) })) throw new HttpError(409, taken);
  if (!(await confirmWithAuthority(body))) throw new HttpError(422, 'This NID and date of birth could not be confirmed');

  const user = existing ?? new User({ email: claims.email, role: body.role });
  user.set({
    authId: claims.sub, name: body.name, phone: body.phone,
    nid: { hash, last4: body.nid.slice(-4), method: NID_METHOD, verifiedAt: new Date() },
  });
  for (let attempt = 1; ; attempt++) {
    user.username = suggestUsername(body.name);
    try {
      await user.save();
      break;
    } catch (e) {
      if (isDuplicate(e, 'nid.hash')) throw new HttpError(409, taken);
      if (!isDuplicate(e, 'username') || attempt === 5) throw e;
    }
  }
  res.status(201).json({ user: publicUser(user) });
}));

/** The account of a session that has passed the first step and wants to use its backup email for the second. */
async function usingBackup(claims: Claims) {
  const user = await User.findOne({ authId: claims.sub }).lean();
  if (!user?.twoStep?.on || !user.twoStep.backupEmail) throw new HttpError(409, 'This account has no backup email');
  if (!hasFirstStep(claims)) throw new HttpError(403, 'Log out, then sign in with your password or Google first');
  return { id: String(user._id), email: user.twoStep.backupEmail };
}

router.post('/backup-code', wrap(async (req, res) => {
  const { id, email } = await usingBackup(await verifyAccessToken(bearer(req)));
  await sendEmailCode(id, 'sign-in', email);
  res.status(204).end();
}));

router.post('/backup-code/verify', wrap(async (req, res) => {
  const claims = await verifyAccessToken(bearer(req));
  const { id } = await usingBackup(claims);
  const email = await checkEmailCode(id, 'sign-in', codeSchema.parse(req.body).code);
  // The filter refuses a code sent to an address that is no longer the backup.
  const passed = await User.updateOne(
    { _id: id, 'twoStep.on': true, 'twoStep.backupEmail': email },
    { $push: { 'twoStep.sessions': { $each: [claims.session_id], $slice: -20 } } },
  );
  if (!passed.matchedCount) throw new HttpError(422, 'That code is wrong or has expired');
  res.status(204).end();
}));

export default router;
