import type { Request, Response } from 'express';
import type { z } from 'zod';
import * as svc from '../services/requestService';
import { getRequestFor, listRequests } from '../services/requestQueries';
import { currentUser } from '../middleware/auth';
import { send } from '../utils/http';
import type { requestQuerySchema } from '../validators/schemas';

const id = (req: Request) => req.params.id as string;

export const list = async (req: Request, res: Response) =>
  send(res, await listRequests(req.query as unknown as z.infer<typeof requestQuerySchema>));
export const get = async (req: Request, res: Response) => send(res, await getRequestFor(id(req), currentUser(req)));
export const create = async (req: Request, res: Response) =>
  send(
    res,
    await svc.createRequest({ profileId: req.body.citizenProfileId, source: 'ADMIN_ENTERED', actor: currentUser(req), note: req.body.note }),
    201,
  );
export const matches = async (req: Request, res: Response) => send(res, await svc.getMatches(id(req)));
export const assign = async (req: Request, res: Response) => send(res, await svc.assignRequest(id(req), req.body.volunteerId, currentUser(req)));
export const autoAssignCritical = async (req: Request, res: Response) => send(res, await svc.autoAssignAllCritical(currentUser(req)));
export const claim = async (req: Request, res: Response) => send(res, await svc.claimRequest(id(req), currentUser(req)));
export const respond = async (req: Request, res: Response) =>
  send(res, await svc.respondToAssignment(id(req), currentUser(req), req.body.accept, req.body.reason));
export const status = async (req: Request, res: Response) =>
  send(res, await svc.updateStatus(id(req), req.body.status, currentUser(req), { shelterId: req.body.shelterId, note: req.body.note }));
export const note = async (req: Request, res: Response) => send(res, await svc.addNote(id(req), currentUser(req), req.body.message));
