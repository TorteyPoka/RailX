import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { config } from './config';
import { hasValidTicket, validTicketOwners } from './modules/trains/access';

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

/** Tickets can be sold or run out while a passenger is watching, so access is checked again on every update. */
export async function broadcastLocation(trainId: string, payload: unknown): Promise<void> {
  const room = `train:${trainId}`;
  const watching = io?.sockets.adapter.rooms.get(room);
  if (!io || !watching?.size) return;
  const owners = await validTicketOwners(trainId);
  for (const id of [...watching]) {
    const socket = io.sockets.sockets.get(id);
    if (!socket) continue;
    if (owners.has(String(socket.data.userId))) {
      socket.emit('train:location', { trainId, location: payload });
    } else {
      socket.leave(room);
      socket.emit('train:access-denied', { trainId });
    }
  }
}
