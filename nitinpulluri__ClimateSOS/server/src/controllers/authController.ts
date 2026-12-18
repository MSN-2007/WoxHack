import type { Request, Response } from 'express';
import * as auth from '../services/authService';
import { currentUser } from '../middleware/auth';
import { send } from '../utils/http';

export const register = async (req: Request, res: Response) => send(res, await auth.register(req.body), 201);
export const login = async (req: Request, res: Response) => send(res, await auth.login(req.body.phone, req.body.password));
export const me = async (req: Request, res: Response) => send(res, await auth.me(currentUser(req).id));
export const updateMe = async (req: Request, res: Response) => send(res, await auth.updateMe(currentUser(req).id, req.body));
