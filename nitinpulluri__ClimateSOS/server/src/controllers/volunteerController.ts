import type { Request, Response } from 'express';
import * as svc from '../services/volunteerService';
import { currentUser } from '../middleware/auth';
import { send } from '../utils/http';

export const list = async (_req: Request, res: Response) => send(res, await svc.listVolunteers());
export const overview = async (req: Request, res: Response) => send(res, await svc.volunteerOverview(currentUser(req)));
export const upsert = async (req: Request, res: Response) => send(res, await svc.upsertMyProfile(currentUser(req), req.body));
export const availability = async (req: Request, res: Response) =>
  send(res, await svc.setAvailability(currentUser(req), req.body.available));
export const location = async (req: Request, res: Response) =>
  send(res, await svc.updateLocation(currentUser(req), req.body.lat, req.body.lng));
