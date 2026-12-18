import type { Request, Response } from 'express';
import * as profiles from '../services/profileService';
import { myRequests } from '../services/requestQueries';
import { createRequest } from '../services/requestService';
import { currentUser } from '../middleware/auth';
import { send } from '../utils/http';
import { understandNeeds } from '../services/needsService';
import type { z } from 'zod';
import type { adminProfileSchema, profileQuerySchema } from '../validators/schemas';

export const list = async (req: Request, res: Response) => {
  const user = currentUser(req);
  if (user.role === 'ADMIN') return send(res, await profiles.listProfiles(req.query as z.infer<typeof profileQuerySchema>));
  return send(res, await profiles.myProfiles(user.id));
};
export const overview = async (req: Request, res: Response) => send(res, await profiles.citizenOverview(currentUser(req).id));
export const get = async (req: Request, res: Response) => send(res, await profiles.getProfile(req.params.id as string, currentUser(req)));
export const create = async (req: Request, res: Response) => send(res, await profiles.createProfile(req.body, currentUser(req)), 201);
export const update = async (req: Request, res: Response) =>
  send(res, await profiles.updateProfile(req.params.id as string, req.body, currentUser(req)));
export const remove = async (req: Request, res: Response) => {
  await profiles.deleteProfile(req.params.id as string, currentUser(req));
  return send(res, { deleted: true });
};
export const preview = async (req: Request, res: Response) => send(res, await profiles.previewScore(req.body));
export const sos = async (req: Request, res: Response) =>
  send(res, await profiles.requestHelp(req.params.id as string, currentUser(req), 'SOS', req.body?.note), 201);
export const help = async (req: Request, res: Response) =>
  send(res, await profiles.requestHelp(req.params.id as string, currentUser(req), 'SELF', req.body?.note), 201);
export const mine = async (req: Request, res: Response) => send(res, await myRequests(currentUser(req).id));

/** Control room "Register by phone call": the profile is owned by the admin account that took the call. */
export const createByPhone = async (req: Request, res: Response) => {
  const user = currentUser(req);
  const body = req.body as z.infer<typeof adminProfileSchema>;
  const profile = await profiles.createProfile(body.profile, user);
  const request = body.createRequest
    ? (await createRequest({ profileId: profile.id, source: 'ADMIN_ENTERED', actor: user, note: 'Registered by phone call' })).request
    : null;
  return send(res, { profile, request }, 201);
};

export const understand = async (req: Request, res: Response) => send(res, await understandNeeds((req.body as { text: string }).text));
