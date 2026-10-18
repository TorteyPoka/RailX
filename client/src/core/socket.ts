import { io, Socket } from 'socket.io-client';
import { apiBase, getToken } from './api';

let socket: Socket | null = null;
export function getSocket(): Socket {
  if (!socket) socket = io(apiBase || undefined, { auth: (cb) => cb({ token: getToken() }), reconnection: true });
  return socket;
}
export function closeSocket() { socket?.disconnect(); socket = null; }
