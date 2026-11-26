import { Request, Response } from 'express';
import { getAuthUid } from '../../middleware/auth';
import * as notificationsService from './notifications.service';
import { SubscribeNotificationsInput } from './notifications.schema';

export async function status(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const result = await notificationsService.getStatus(uid);
  res.status(200).json(result);
}

export async function subscribe(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const result = await notificationsService.subscribe(
    uid,
    req.body as SubscribeNotificationsInput
  );
  res.status(200).json(result);
}

export async function unsubscribe(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const result = await notificationsService.unsubscribe(uid);
  res.status(200).json(result);
}
