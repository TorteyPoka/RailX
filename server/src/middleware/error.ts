import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export const notFound: RequestHandler = (_req, _res, next) => next(new HttpError(404, 'Route not found'));

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: { message: 'Validation failed', details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
    });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: { message: err.message, code: err.code } });
  if (err?.name === 'CastError') return res.status(400).json({ error: { message: 'Invalid id' } });
  if (err?.code === 11000) return res.status(409).json({ error: { message: 'Duplicate value' } });
  console.error(err);
  return res.status(500).json({ error: { message: 'Internal server error' } });
};
