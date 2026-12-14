import { Router, Request, Response } from 'express';
import { getAuthUid } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import * as versesService from '../verses/verses.service';
import * as statsService from '../stats/stats.service';
import * as verseOfWeekService from '../verseOfWeek/verseOfWeek.service';
import * as notificationsService from '../notifications/notifications.service';

export const syncRouter = Router();

/**
 * Single-round-trip bootstrap endpoint that fetches all user data in parallel.
 */
syncRouter.get(
  '/bootstrap',
  asyncHandler(async (req: Request, res: Response) => {
    const uid = getAuthUid(req);

    const [versesResult, statsResult, verseOfWeek, notifications] = await Promise.all([
      versesService.listVerses(uid, { limit: 200 }),
      statsService.getStatsSummary(uid),
      verseOfWeekService.getVerseOfWeek(uid),
      notificationsService.getStatus(uid),
    ]);

    res.status(200).json({
      verses: versesResult.items,
      versesNextCursor: versesResult.nextCursor,
      stats: statsResult,
      verseOfWeek,
      notifications,
    });
  })
);
