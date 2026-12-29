import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../../config';
import { authenticate, requireRole, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { User } from '../../models';
import { readGoogleCredential } from './google';
import { confirmWithAuthority, nidHash, nidSchema, NID_METHOD } from './nid';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(100),
  // A driver can do nothing with a train until the admin assigns one. Admins cannot sign up.
  role: z.enum(['passenger', 'driver']).default('passenger'),
});
const googleSchema = z.object({
  credential: z.string().min(1).max(5000),
  role: z.enum(['passenger', 'driver']).optional(),
  password: z.string().max(100).optional(),
});
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });

const sign = (id: string) => jwt.sign({}, config.jwtSecret, { subject: id, expiresIn: config.jwtExpiresIn } as jwt.SignOptions);

const publicUser = (u: { _id: unknown; name: string; email: string; role: string; nid?: { last4?: string | null; method?: string | null } | null }) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  nidLast4: u.nid?.method === NID_METHOD ? u.nid.last4 ?? null : null,
});

router.post('/register', wrap(async (req, res) => {
  const body = registerSchema.parse(req.body);
  if (await User.exists({ email: body.email.toLowerCase() })) throw new HttpError(409, 'Email already registered');
  const user = await User.create({ ...body, passwordHash: await bcrypt.hash(body.password, 12) });
  res.status(201).json({ token: sign(String(user._id)), user: publicUser(user) });
}));

router.post('/login', wrap(async (req, res) => {
  const body = loginSchema.parse(req.body);
  const user = await User.findOne({ email: body.email.toLowerCase() }).select('+passwordHash');
  const ok = user?.passwordHash ? await bcrypt.compare(body.password, user.passwordHash) : false;
  if (!user || !ok) throw new HttpError(401, 'Invalid email or password');
  res.json({ token: sign(String(user._id)), user: publicUser(user) });
}));

/** The browser needs the client ID to show the Google button. It is not a secret. */
router.get('/config', (_req, res) => res.json({ googleClientId: config.googleClientId ?? null }));

router.post('/google', wrap(async (req, res) => {
  const body = googleSchema.parse(req.body);
  const { googleId, email, name } = await readGoogleCredential(body.credential);

  let user = await User.findOne({ googleId });
  if (!user) {
    const existing = await User.findOne({ email }).select('+passwordHash');
    if (existing) {
      // Emails are not checked at registration, so whoever made this account must prove it is theirs before it is joined to Google.
      if (!existing.passwordHash) throw new HttpError(409, 'This email is already used by another Google account');
      if (!body.password) throw new HttpError(409, 'This email already has a RailX password. Enter it once to connect Google.', 'PASSWORD_REQUIRED');
      if (!(await bcrypt.compare(body.password, existing.passwordHash))) throw new HttpError(401, 'That password is not right');
      existing.googleId = googleId;
      user = await existing.save();
    } else {
      if (!body.role) throw new HttpError(409, 'Choose how you will use RailX', 'ROLE_REQUIRED');
      user = await User.create({ name, email, googleId, role: body.role });
    }
  }
  res.json({ token: sign(String(user._id)), user: publicUser(user) });
}));

router.post('/nid', authenticate, requireRole('passenger'), wrap(async (req, res) => {
  const body = nidSchema.parse(req.body);
  if (req.user!.nidVerified) throw new HttpError(409, 'Your NID is already verified');
  const hash = nidHash(body.nid);
  const taken = 'This NID is already used by another account';
  if (await User.exists({ 'nid.hash': hash, _id: { $ne: req.user!.id } })) throw new HttpError(409, taken);
  if (!(await confirmWithAuthority(body))) throw new HttpError(422, 'This NID and date of birth could not be confirmed');
  try {
    const user = await User.findByIdAndUpdate(
      req.user!.id,
      { nid: { hash, last4: body.nid.slice(-4), method: NID_METHOD, verifiedAt: new Date() } },
      { new: true },
    );
    res.json({ user: publicUser(user!) });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) throw new HttpError(409, taken);
    throw e;
  }
}));

router.get('/me', authenticate, wrap(async (req, res) => {
  const user = await User.findById(req.user!.id);
  if (!user) throw new HttpError(401, 'Account no longer exists');
  res.json({ user: publicUser(user) });
}));

export default router;
