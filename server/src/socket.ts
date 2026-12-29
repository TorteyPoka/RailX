import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { Types } from 'mongoose';
import { config } from './config';
import { signedInUser } from './modules/auth/session';

let io: Server | null = null;

export function initSocket(http: HttpServer): Server {
  io = new Server(http, { cors: { origin: config.clientOrigin } });

  io.use((socket, next) => {
    signedInUser(String(socket.handshake.auth?.token ?? '')).then(() => next(), () => next(new Error('Unauthorized')));
  });

  io.on('connection', (socket) => {
    // Any signed-in user can follow any train.
    socket.on('train:join', (id: unknown) => {
      if (typeof id === 'string' && Types.ObjectId.isValid(id)) socket.join(`train:${id}`);
    });
    socket.on('train:leave', (id: unknown) => {
      if (typeof id === 'string') socket.leave(`train:${id}`);
    });
  });
  return io;
}

/** Tells watchers the train moved. They fetch the new times themselves. */
export function broadcastLocation(trainId: string): void {
  io?.to(`train:${trainId}`).emit('train:location', { trainId });
}
