import { Request, Response } from 'express';
import { getAuthUid } from '../../middleware/auth';
import * as versesService from './verses.service';
import { ListVersesQuery, VerseInput, VerseUpdate } from './verses.schema';

export async function list(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const query = req.query as unknown as ListVersesQuery;
  const result = await versesService.listVerses(uid, query);
  res.status(200).json(result);
}

export async function getOne(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const verse = await versesService.getVerseById(uid, String(req.params.id));
  res.status(200).json({ item: verse });
}

export async function create(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const verse = await versesService.createVerse(uid, req.body as VerseInput);
  res.status(201).json({ item: verse });
}

export async function bulkImport(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const { verses } = req.body as { verses: VerseInput[] };
  const items = await versesService.importVerses(uid, verses);
  res.status(201).json({ count: items.length, items });
}

export async function update(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  const item = await versesService.updateVerse(uid, String(req.params.id), req.body as VerseUpdate);
  res.status(200).json({ item });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const uid = getAuthUid(req);
  await versesService.deleteVerse(uid, String(req.params.id));
  res.status(200).json({ deleted: true, id: String(req.params.id) });
}
