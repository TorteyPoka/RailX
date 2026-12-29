import type { Request, RequestHandler } from 'express';
import { HttpError } from './error';
import { Role } from '../models';
import { signedInUser } from '../modules/auth/session';
import type { Claims } from '../supabase';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; name: string; role: Role };
      claims?: Claims;
    }
  }
}

export const wrap =
  (fn: (...args: Parameters<RequestHandler>) => Promise<unknown>): RequestHandler =>
  (req, res, next) =>
    fn(req, res, next).catch(next);

export function bearer(req: Request): string {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Authentication required');
  return header.slice(7);
}

export const authenticate: RequestHandler = wrap(async (req, _res, next) => {
  const { user, claims } = await signedInUser(bearer(req));
  req.user = { id: String(user._id), name: user.name, role: user.role as Role };
  req.claims = claims;
  next();
});

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) =>
    req.user && roles.includes(req.user.role) ? next() : next(new HttpError(403, 'Insufficient permissions'));
