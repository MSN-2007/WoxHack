import type { Request, Response } from 'express';
import type { z } from 'zod';
import * as shelters from '../services/shelterService';
import * as zones from '../services/zoneService';
import * as alerts from '../services/alertService';
import { getAnalytics } from '../services/analyticsService';
import { getDashboardStats, getPublicStats } from '../services/statsService';
import { listActivity } from '../services/activity';
import { currentUser } from '../middleware/auth';
import { send } from '../utils/http';
import type { activityQuerySchema } from '../validators/schemas';

const id = (req: Request) => req.params.id as string;

/* stats */
export const dashboard = async (_req: Request, res: Response) => send(res, await getDashboardStats());
export const publicStats = async (_req: Request, res: Response) => send(res, await getPublicStats());
export const analytics = async (_req: Request, res: Response) => send(res, await getAnalytics());
export const activity = async (req: Request, res: Response) =>
  send(res, await listActivity(req.query as unknown as z.infer<typeof activityQuerySchema>));

/* shelters */
export const listShelters = async (_req: Request, res: Response) => send(res, await shelters.listShelters());
export const createShelter = async (req: Request, res: Response) => send(res, await shelters.createShelter(req.body, currentUser(req)), 201);
export const updateShelter = async (req: Request, res: Response) => send(res, await shelters.updateShelter(id(req), req.body, currentUser(req)));
export const deleteShelter = async (req: Request, res: Response) => {
  await shelters.deleteShelter(id(req), currentUser(req));
  return send(res, { deleted: true });
};

/* zones */
export const listZones = async (_req: Request, res: Response) => send(res, await zones.listZones());
export const createZone = async (req: Request, res: Response) => send(res, await zones.createZone(req.body, currentUser(req)), 201);
export const updateZone = async (req: Request, res: Response) => send(res, await zones.updateZone(id(req), req.body, currentUser(req)));
export const deleteZone = async (req: Request, res: Response) => {
  await zones.deleteZone(id(req), currentUser(req));
  return send(res, { deleted: true });
};

/* alerts */
export const listAlerts = async (_req: Request, res: Response) => send(res, await alerts.listAlerts());
export const getAlert = async (req: Request, res: Response) => send(res, await alerts.getAlert(id(req)));
export const broadcast = async (req: Request, res: Response) => send(res, await alerts.broadcastAlert(req.body, currentUser(req)), 201);
export const escalateNow = async (req: Request, res: Response) => send(res, await alerts.escalateAlert(id(req), currentUser(req)));
export const updateDeadline = async (req: Request, res: Response) =>
  send(res, await alerts.updateDeadline(id(req), req.body.checkInDeadlineMinutes, currentUser(req)));
export const respondAlert = async (req: Request, res: Response) =>
  send(res, await alerts.respondToAlert(id(req), req.body.citizenProfileId, req.body.response, currentUser(req)));
