import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { HttpError } from './error';
import { Role, User, VerificationStatus } from '../models';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; name: string; role: Role; verificationStatus: VerificationStatus };
    }
  }
}

export const wrap =
  (fn: (...args: Parameters<RequestHandler>) => Promise<unknown>): RequestHandler =>
  (req, res, next) =>
    fn(req, res, next).catch(next);

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new HttpError(401, 'Authentication required');
    let sub: string;
    try {
      sub = (jwt.verify(header.slice(7), config.jwtSecret) as jwt.JwtPayload).sub as string;
    } catch {
      throw new HttpError(401, 'Invalid or expired token');
    }
    const user = await User.findById(sub).lean();
    if (!user) throw new HttpError(401, 'Account no longer exists');
    req.user = { id: String(user._id), name: user.name, role: user.role as Role, verificationStatus: user.verificationStatus as VerificationStatus };
    next();
  } catch (e) {
    next(e);
  }
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) =>
    req.user && roles.includes(req.user.role) ? next() : next(new HttpError(403, 'Insufficient permissions'));
