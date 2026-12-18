import bcrypt from 'bcryptjs';
import type { AuthResponse, Language, Role, UserDTO } from '@shared/types';
import { prisma } from '../prisma/client';
import { AppError } from '../utils/errors';
import { signToken } from '../middleware/auth';
import { toUserDTO } from './mappers';
import { logActivity } from './activity';

export async function register(input: {
  name: string;
  phone: string;
  password: string;
  role: Extract<Role, 'CITIZEN' | 'VOLUNTEER'>;
  preferredLanguage: Language;
}): Promise<AuthResponse> {
  const exists = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (exists) throw AppError.conflict('This phone number is already registered. Try signing in.');
  const user = await prisma.user.create({
    data: {
      name: input.name,
      phone: input.phone,
      role: input.role,
      preferredLanguage: input.preferredLanguage,
      passwordHash: await bcrypt.hash(input.password, 10),
    },
    include: { volunteerProfile: true },
  });
  await logActivity(user.id, 'user.registered', 'User', user.id, { role: user.role });
  return { token: signToken({ id: user.id, role: input.role, name: user.name }), user: toUserDTO(user) };
}

export async function login(phone: string, password: string): Promise<AuthResponse> {
  const user = await prisma.user.findUnique({ where: { phone }, include: { volunteerProfile: true } });
  // Same message for unknown phone and wrong password, so accounts can't be enumerated.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'That phone number and password do not match.');
  }
  await logActivity(user.id, 'user.login', 'User', user.id);
  return { token: signToken({ id: user.id, role: user.role as Role, name: user.name }), user: toUserDTO(user) };
}

export async function me(userId: string): Promise<UserDTO> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { volunteerProfile: true } });
  if (!user) throw AppError.unauthorized();
  return toUserDTO(user);
}

export async function updateMe(userId: string, data: { name?: string; preferredLanguage?: Language }): Promise<UserDTO> {
  const user = await prisma.user.update({ where: { id: userId }, data, include: { volunteerProfile: true } });
  return toUserDTO(user);
}
