import express from 'express';
import cors from 'cors';
import { config } from './config';
import { errorHandler, notFound } from './middleware/error';
import authRoutes from './modules/auth/routes';
import trainRoutes from './modules/trains/routes';
import adminRoutes from './modules/admin/routes';
import { resaleRouter, ticketsRouter } from './modules/tickets/routes';

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/trains', trainRoutes);
  app.use('/api/resale', resaleRouter);
  app.use('/api/tickets', ticketsRouter);
  app.use('/api/admin', adminRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
