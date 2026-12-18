import type { ShelterDTO } from '@shared/types';
import { prisma } from '../prisma/client';
import { AppError } from '../utils/errors';
import type { AuthUser } from '../middleware/auth';
import { getIO } from '../sockets/io';
import { toShelterDTO } from './mappers';
import { logActivity } from './activity';
import { scheduleStatsBroadcast } from './statsService';

type ShelterInput = Omit<ShelterDTO, 'id' | 'distanceKm'>;

export async function listShelters(): Promise<ShelterDTO[]> {
  return (await prisma.shelter.findMany({ orderBy: { name: 'asc' } })).map(toShelterDTO);
}

function emit(dto: ShelterDTO) {
  getIO()?.emit('shelter:updated', dto);
  scheduleStatsBroadcast();
}

export async function createShelter(input: ShelterInput, actor: AuthUser) {
  const dto = toShelterDTO(await prisma.shelter.create({ data: input }));
  await logActivity(actor.id, 'shelter.created', 'Shelter', dto.id, { name: dto.name, capacity: dto.capacity });
  emit(dto);
  return dto;
}

export async function updateShelter(id: string, input: ShelterInput, actor: AuthUser) {
  const exists = await prisma.shelter.findUnique({ where: { id } });
  if (!exists) throw AppError.notFound('Shelter');
  const dto = toShelterDTO(await prisma.shelter.update({ where: { id }, data: input }));
  await logActivity(actor.id, 'shelter.updated', 'Shelter', id, { name: dto.name, occupancy: dto.occupancy, capacity: dto.capacity });
  emit(dto);
  return dto;
}

export async function deleteShelter(id: string, actor: AuthUser) {
  const s = await prisma.shelter.findUnique({ where: { id } });
  if (!s) throw AppError.notFound('Shelter');
  await prisma.shelter.delete({ where: { id } });
  await logActivity(actor.id, 'shelter.deleted', 'Shelter', id, { name: s.name });
  getIO()?.emit('shelter:deleted', { id });
  scheduleStatsBroadcast();
}
