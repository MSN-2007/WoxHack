import type { Prisma } from '@prisma/client';
import { RESOLVED_STATUSES, type HelpRequestDTO, type Paginated } from '@shared/types';
import { prisma } from '../prisma/client';
import type { z } from 'zod';
import type { requestQuerySchema } from '../validators/schemas';
import type { AuthUser } from '../middleware/auth';
import { AppError } from '../utils/errors';
import { loadActiveZones } from './zones';
import { toRequestDTO, type RequestWithRelations } from './mappers';
import { loadRequest, requestInclude } from './requestService';

type RequestQuery = z.infer<typeof requestQuerySchema>;

/** Filterable, sortable, paginated list for the control room. */
export async function listRequests(q: RequestQuery): Promise<Paginated<HelpRequestDTO>> {
  const resolved = [...RESOLVED_STATUSES];
  const where: Prisma.HelpRequestWhereInput = {
    ...(q.priority ? { priorityLevel: q.priority } : {}),
    ...(q.source ? { source: q.source } : {}),
    ...(q.zoneId ? { hazardZoneId: q.zoneId } : {}),
    ...(q.status === 'ACTIVE'
      ? { status: { notIn: resolved } }
      : q.status === 'RESOLVED'
        ? { status: { in: resolved } }
        : q.status
          ? { status: q.status }
          : {}),
    ...(q.search
      ? {
          OR: [
            { citizenProfile: { fullName: { contains: q.search } } },
            { citizenProfile: { locality: { contains: q.search } } },
            { citizenProfile: { address: { contains: q.search } } },
            { assignedVolunteer: { user: { name: { contains: q.search } } } },
          ],
        }
      : {}),
  };
  const orderBy: Prisma.HelpRequestOrderByWithRelationInput[] = [{ [q.sort]: q.order }, { createdAt: 'asc' }];
  const [rows, total, zones] = await Promise.all([
    prisma.helpRequest.findMany({ where, include: requestInclude(), orderBy, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.helpRequest.count({ where }),
    loadActiveZones(),
  ]);
  return { items: rows.map((r) => toRequestDTO(r as RequestWithRelations, zones)), total, page: q.page, pageSize: q.pageSize };
}

/** One request, with access rules: admin sees all, volunteers see open or their own, citizens see their own. */
export async function getRequestFor(id: string, actor: AuthUser): Promise<HelpRequestDTO> {
  const dto = await loadRequest(id);
  if (actor.role === 'ADMIN') return dto;
  if (actor.role === 'CITIZEN' && dto.profile.registeredById === actor.id) return dto;
  if (actor.role === 'VOLUNTEER') {
    const v = await prisma.volunteerProfile.findUnique({ where: { userId: actor.id }, select: { id: true } });
    if (dto.status === 'PENDING' || (v && v.id === dto.assignedVolunteerId)) return dto;
  }
  throw AppError.forbidden();
}

export async function myRequests(userId: string): Promise<HelpRequestDTO[]> {
  const [rows, zones] = await Promise.all([
    prisma.helpRequest.findMany({
      where: { citizenProfile: { registeredById: userId } },
      include: requestInclude(true),
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    loadActiveZones(),
  ]);
  return rows.map((r) => toRequestDTO(r as RequestWithRelations, zones));
}
