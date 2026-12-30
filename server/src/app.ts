import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { config } from './config';
import { errorHandler, notFound } from './middleware/error';
import authRoutes from './modules/auth/routes';
import accountRoutes from './modules/auth/account';
import { smsWebhook } from './modules/auth/phone';
import trainRoutes from './modules/trains/routes';
import adminRoutes from './modules/admin/routes';
import { resaleRouter, ticketsRouter } from './modules/tickets/routes';

const CLIENT_DIR = path.resolve(__dirname, '../../client/dist');

export function createApp() {
  const app = express();
  app.use(cors({ origin: config.clientOrigin }));
  app.use('/api/sms', smsWebhook);
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/account', accountRoutes);
  app.use('/api/trains', trainRoutes);
  app.use('/api/resale', resaleRouter);
  app.use('/api/tickets', ticketsRouter);
  app.use('/api/admin', adminRoutes);

  // When the website has been built, serve it from here too. Page addresses all load index.html.
  if (existsSync(CLIENT_DIR)) {
    app.use(express.static(CLIENT_DIR));
    app.get(/^\/(?!api(\/|$)|assets\/)/, (_req, res) => res.sendFile(path.join(CLIENT_DIR, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
