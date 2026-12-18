import { prisma } from '../prisma/client';
import { getIO } from '../sockets/io';
import { rooms } from '../sockets/rooms';
import { toActivityDTO } from './mappers';
import { logger } from '../utils/logger';

/**
 * Write an entry to the audit trail and push it to the control room's live feed.
 * Never throws: auditing must not break the action being audited.
 */
export async function logActivity(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>,
): Promise<void> {
  try {
    const row = await prisma.activityLog.create({
      data: { actorId, action, entityType, entityId, details: details ? JSON.stringify(details) : null },
      include: { actor: true },
    });
    getIO()?.to(rooms.admin).emit('activity:new', toActivityDTO(row));
  } catch (err) {
    logger.warn({ err, action }, 'Failed to write activity log');
  }
}

export async function listActivity(q: { page: number; pageSize: number; entityType?: string; search?: string }) {
  const where = {
    ...(q.entityType ? { entityType: q.entityType } : {}),
    ...(q.search ? { OR: [{ action: { contains: q.search } }, { details: { contains: q.search } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      include: { actor: true },
      orderBy: { createdAt: 'desc' },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
    prisma.activityLog.count({ where }),
  ]);
  return { items: rows.map(toActivityDTO), total, page: q.page, pageSize: q.pageSize };
}
