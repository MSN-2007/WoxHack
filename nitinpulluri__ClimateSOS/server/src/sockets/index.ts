import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@shared/types';
import { verifyToken, type AuthUser } from '../middleware/auth';
import { prisma } from '../prisma/client';
import { logger } from '../utils/logger';
import { corsOrigins, isProd } from '../config/env';
import { setIO, type IO } from './io';
import { rooms } from './rooms';
import { loadActiveZones, zonesAt } from '../services/zones';

type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, { user: AuthUser | null }>;

/**
 * Put a socket into the rooms its user should hear:
 *  - admin           → "admin"
 *  - volunteer       → "volunteers" + "volunteer:{profileId}"
 *  - citizen         → "citizen:{profileId}" for every person they manage,
 *                      plus "zone:{id}" for every active zone those people are in
 *  - everyone        → "public" (landing page stats) and "user:{id}"
 */
async function joinRooms(socket: AppSocket) {
  const user = socket.data.user;
  await socket.join(rooms.public);
  if (!user) return;
  await socket.join(rooms.user(user.id));

  if (user.role === 'ADMIN') {
    await socket.join(rooms.admin);
  } else if (user.role === 'VOLUNTEER') {
    const vp = await prisma.volunteerProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
    await socket.join(rooms.volunteers);
    if (vp) await socket.join(rooms.volunteer(vp.id));
  } else {
    const [profiles, zones] = await Promise.all([
      prisma.citizenProfile.findMany({ where: { registeredById: user.id }, select: { id: true, lat: true, lng: true } }),
      loadActiveZones(),
    ]);
    for (const p of profiles) {
      await socket.join(rooms.citizen(p.id));
      for (const z of zonesAt(p.lat, p.lng, zones)) await socket.join(rooms.zone(z.id));
    }
  }
}

export function initSockets(httpServer: HttpServer): IO {
  const io: IO = new Server(httpServer, {
    cors: isProd ? undefined : { origin: corsOrigins, credentials: true },
    pingInterval: 20000,
    pingTimeout: 20000,
  });

  // JWT handshake. Anonymous sockets are allowed but only join the public room.
  io.use((socket: AppSocket, next) => {
    const token = (socket.handshake.auth as { token?: unknown } | undefined)?.token;
    socket.data.user = typeof token === 'string' ? verifyToken(token) : null;
    if (typeof token === 'string' && !socket.data.user) return next(new Error('unauthorized'));
    next();
  });

  io.on('connection', (socket: AppSocket) => {
    joinRooms(socket).catch((err) => logger.warn({ err }, 'Failed to join socket rooms'));
    // Clients ask for this after creating a profile / volunteer profile so they hear its events.
    socket.on('rooms:refresh', () => {
      joinRooms(socket).catch((err) => logger.warn({ err }, 'Failed to refresh socket rooms'));
    });
    logger.debug({ user: socket.data.user?.id ?? 'anonymous' }, 'Socket connected');
  });

  setIO(io);
  return io;
}
