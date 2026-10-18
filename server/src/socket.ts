import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { config } from './config';
import { hasValidTicket } from './modules/trains/access';

let io: Server | null = null;

export function initSocket(http: HttpServer): Server {
  io = new Server(http, { cors: { origin: config.clientOrigin } });

  io.use((socket, next) => {
    try {
      const payload = jwt.verify(String(socket.handshake.auth?.token ?? ''), config.jwtSecret) as jwt.JwtPayload;
      socket.data.userId = payload.sub;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('train:join', async (id: unknown) => {
      if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) return;
      if (await hasValidTicket(String(socket.data.userId), id)) socket.join(`train:${id}`);
      else socket.emit('train:access-denied', { trainId: id });
    });
    socket.on('train:leave', (id: unknown) => {
      if (typeof id === 'string') socket.leave(`train:${id}`);
    });
  });
  return io;
}

export function broadcastLocation(trainId: string, payload: unknown): void {
  io?.to(`train:${trainId}`).emit('train:location', { trainId, location: payload });
}
