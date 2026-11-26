import { Request, Response } from 'express';
import { getAuthUid } from '../../middleware/auth';
import * as verseOfWeekService from './verseOfWeek.service';
import { SetVerseOfWeekInput } from './verseOfWeek.schema';

export async function get(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const item = await verseOfWeekService.getVerseOfWeek(uid);
  res.status(200).json({ item });
}

export async function setManual(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const { verseId } = req.body as SetVerseOfWeekInput;
  const item = await verseOfWeekService.setManualVerseOfWeek(uid, verseId);
  res.status(200).json({ item });
}
