import { io, Socket } from 'socket.io-client';
import { getToken } from './api';
import { apiBase } from './base';

let socket: Socket | null = null;
export function getSocket(): Socket {
  if (!socket) socket = io(apiBase || undefined, { auth: (cb) => { getToken().then((token) => cb({ token }), () => cb({})); }, reconnection: true });
  return socket;
}
export function closeSocket() { socket?.disconnect(); socket = null; }
