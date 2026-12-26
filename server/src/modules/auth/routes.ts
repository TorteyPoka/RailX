import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../../config';
import { authenticate, wrap } from '../../middleware/auth';
import { HttpError } from '../../middleware/error';
import { User } from '../../models';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(100),
  // A driver can do nothing with a train until the admin assigns one. Admins cannot sign up.
  role: z.enum(['passenger', 'driver']).default('passenger'),
});
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });

const sign = (id: string) => jwt.sign({}, config.jwtSecret, { subject: id, expiresIn: config.jwtExpiresIn } as jwt.SignOptions);

const publicUser = (u: { _id: unknown; name: string; email: string; role: string }) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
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
  const ok = user ? await bcrypt.compare(body.password, user.passwordHash) : false;
  if (!user || !ok) throw new HttpError(401, 'Invalid email or password');
  res.json({ token: sign(String(user._id)), user: publicUser(user) });
}));

router.get('/me', authenticate, wrap(async (req, res) => {
  const user = await User.findById(req.user!.id);
  if (!user) throw new HttpError(401, 'Account no longer exists');
  res.json({ user: publicUser(user) });
}));

export default router;
