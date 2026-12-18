/**
 * API routes. Every route declares its role guard and zod validation inline so
 * the access rules are readable in one place.
 */
import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as v from '../validators/schemas';
import * as auth from '../controllers/authController';
import * as profiles from '../controllers/profileController';
import * as requests from '../controllers/requestController';
import * as volunteers from '../controllers/volunteerController';
import * as admin from '../controllers/adminController';
import * as pub from '../services/publicService';
import { send } from '../utils/http';

export const api = Router();

const authLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });

const ADMIN = requireRole('ADMIN');
const CITIZEN = requireRole('CITIZEN');
const VOLUNTEER = requireRole('VOLUNTEER');
const byId = validate({ params: v.idParam });

api.get('/health', (_req, res) => res.json({ ok: true, data: { status: 'up', time: new Date().toISOString() } }));

/* -------- public -------- */
api.get('/public/stats', admin.publicStats);
api.get('/shelters', admin.listShelters);
api.get('/public/live', async (_req, res) => send(res, await pub.liveSituation()));
api.post('/public/sos', authLimiter, validate({ body: v.guestSosSchema }), async (req, res) => send(res, await pub.guestSos(req.body), 201));
api.get('/public/requests/:id', byId, async (req, res) => send(res, await pub.guestStatus(req.params.id as string)));

/* -------- auth -------- */
api.post('/auth/register', authLimiter, validate({ body: v.registerSchema }), auth.register);
api.post('/auth/login', authLimiter, validate({ body: v.loginSchema }), auth.login);
api.get('/auth/me', requireAuth, auth.me);
api.patch('/auth/me', requireAuth, validate({ body: v.updateMeSchema }), auth.updateMe);

/* -------- citizen profiles -------- */
api.get('/profiles', requireAuth, requireRole('ADMIN', 'CITIZEN'), validate({ query: v.profileQuerySchema }), profiles.list);
api.get('/citizen/overview', requireAuth, CITIZEN, profiles.overview);
api.get('/citizen/requests', requireAuth, CITIZEN, profiles.mine);
api.post('/profiles/understand', requireAuth, validate({ body: v.understandNeedsSchema }), profiles.understand);
api.post('/profiles/preview-score', requireAuth, validate({ body: v.profileBaseSchema }), profiles.preview);
api.post('/profiles', requireAuth, CITIZEN, validate({ body: v.profileBaseSchema }), profiles.create);
api.post('/profiles/by-phone', requireAuth, ADMIN, validate({ body: v.adminProfileSchema }), profiles.createByPhone);
api.get('/profiles/:id', requireAuth, requireRole('ADMIN', 'CITIZEN'), byId, profiles.get);
api.put('/profiles/:id', requireAuth, requireRole('ADMIN', 'CITIZEN'), byId, validate({ body: v.profileBaseSchema }), profiles.update);
api.delete('/profiles/:id', requireAuth, requireRole('ADMIN', 'CITIZEN'), byId, profiles.remove);
api.post('/profiles/:id/sos', requireAuth, requireRole('ADMIN', 'CITIZEN'), byId, validate({ body: v.helpSchema }), profiles.sos);
api.post('/profiles/:id/help', requireAuth, requireRole('ADMIN', 'CITIZEN'), byId, validate({ body: v.helpSchema }), profiles.help);

/* -------- help requests -------- */
api.get('/requests', requireAuth, ADMIN, validate({ query: v.requestQuerySchema }), requests.list);
api.post('/requests', requireAuth, ADMIN, validate({ body: v.createRequestSchema }), requests.create);
api.post('/requests/auto-assign-critical', requireAuth, ADMIN, requests.autoAssignCritical);
api.get('/requests/:id', requireAuth, byId, requests.get);
api.get('/requests/:id/matches', requireAuth, ADMIN, byId, requests.matches);
api.post('/requests/:id/assign', requireAuth, ADMIN, byId, validate({ body: v.assignSchema }), requests.assign);
api.post('/requests/:id/claim', requireAuth, VOLUNTEER, byId, requests.claim);
api.post('/requests/:id/respond', requireAuth, VOLUNTEER, byId, validate({ body: v.respondSchema }), requests.respond);
api.post('/requests/:id/status', requireAuth, byId, validate({ body: v.statusSchema }), requests.status);
api.post('/requests/:id/notes', requireAuth, byId, validate({ body: v.noteSchema }), requests.note);

/* -------- volunteers -------- */
api.get('/volunteers', requireAuth, ADMIN, volunteers.list);
api.get('/volunteer/overview', requireAuth, VOLUNTEER, volunteers.overview);
api.put('/volunteer/profile', requireAuth, VOLUNTEER, validate({ body: v.volunteerProfileSchema }), volunteers.upsert);
api.patch('/volunteer/availability', requireAuth, VOLUNTEER, validate({ body: v.availabilitySchema }), volunteers.availability);
api.post('/volunteer/location', requireAuth, VOLUNTEER, validate({ body: v.locationSchema }), volunteers.location);

/* -------- shelters (admin) -------- */
api.post('/shelters', requireAuth, ADMIN, validate({ body: v.shelterSchema }), admin.createShelter);
api.put('/shelters/:id', requireAuth, ADMIN, byId, validate({ body: v.shelterSchema }), admin.updateShelter);
api.delete('/shelters/:id', requireAuth, ADMIN, byId, admin.deleteShelter);

/* -------- hazard zones -------- */
api.get('/zones', requireAuth, admin.listZones);
api.post('/zones', requireAuth, ADMIN, validate({ body: v.zoneSchema }), admin.createZone);
api.patch('/zones/:id', requireAuth, ADMIN, byId, validate({ body: v.zoneUpdateSchema }), admin.updateZone);
api.delete('/zones/:id', requireAuth, ADMIN, byId, admin.deleteZone);

/* -------- alerts -------- */
api.get('/alerts', requireAuth, ADMIN, admin.listAlerts);
api.post('/alerts', requireAuth, ADMIN, validate({ body: v.alertSchema }), admin.broadcast);
api.get('/alerts/:id', requireAuth, ADMIN, byId, admin.getAlert);
api.post('/alerts/:id/escalate', requireAuth, ADMIN, byId, admin.escalateNow);
api.patch(
  '/alerts/:id/deadline',
  requireAuth,
  ADMIN,
  byId,
  validate({ body: z.object({ checkInDeadlineMinutes: z.coerce.number().min(0.5).max(180) }) }),
  admin.updateDeadline,
);
api.post('/alerts/:id/respond', requireAuth, requireRole('CITIZEN', 'ADMIN'), byId, validate({ body: v.alertRespondSchema }), admin.respondAlert);

/* -------- control room -------- */
api.get('/stats', requireAuth, ADMIN, admin.dashboard);
api.get('/analytics', requireAuth, ADMIN, admin.analytics);
api.get('/activity', requireAuth, ADMIN, validate({ query: v.activityQuerySchema }), admin.activity);
