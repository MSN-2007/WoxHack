import type { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/types';

export type IO = Server<ClientToServerEvents, ServerToClientEvents>;

let io: IO | null = null;

export function setIO(instance: IO) {
  io = instance;
}

/**
 * Access the Socket.IO server from services. Returns null before startup and in
 * unit tests, so emitting is always optional and never crashes a request.
 */
export function getIO(): IO | null {
  return io;
}
