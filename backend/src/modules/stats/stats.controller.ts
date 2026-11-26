import { Request, Response } from 'express';
import { getAuthUid } from '../../middleware/auth';
import * as statsService from './stats.service';
import { ListAttemptsQuery, RecordAttemptInput } from './stats.schema';

export async function summary(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const data = await statsService.getStatsSummary(uid);
  res.status(200).json(data);
}

export async function listAttempts(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const query = req.query as unknown as ListAttemptsQuery;
  const result = await statsService.listAttempts(uid, query);
  res.status(200).json(result);
}

export async function record(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const result = await statsService.recordAttempt(uid, req.body as RecordAttemptInput);
  res.status(201).json(result);
}

export async function deductHint(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const result = await statsService.deductHintXp(uid);
  res.status(200).json(result);
}
