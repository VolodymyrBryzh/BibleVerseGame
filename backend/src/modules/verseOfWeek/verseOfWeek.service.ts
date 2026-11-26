import { db } from '../../config/firebase';
import { AppError } from '../../middleware/errorHandler';

export interface VerseOfWeekRecord {
  verseId: string;
  weekNumber: number;
  isManual: boolean;
  updatedAt?: number;
}

const verseOfWeekDoc = (uid: string) => db.doc(`users/${uid}/metadata/verseOfWeek`);
const verseDoc = (uid: string, verseId: string) => db.doc(`users/${uid}/verses/${verseId}`);

export function getCurrentWeekNumber(now = new Date()): number {
  const start = new Date(now.getFullYear(), 0, 1);
  const diff = now.getTime() - start.getTime();
  return Math.floor(diff / (7 * 24 * 60 * 60 * 1000));
}

export async function getVerseOfWeek(uid: string): Promise<VerseOfWeekRecord | null> {
  const snap = await verseOfWeekDoc(uid).get();
  if (!snap.exists) return null;
  return snap.data() as VerseOfWeekRecord;
}

export async function setManualVerseOfWeek(
  uid: string,
  verseId: string
): Promise<VerseOfWeekRecord> {
  const targetVerse = await verseDoc(uid, verseId).get();
  if (!targetVerse.exists) {
    throw new AppError(404, 'VERSE_NOT_FOUND', 'Cannot set Verse of the Week: verse not found');
  }

  const record: VerseOfWeekRecord = {
    verseId,
    weekNumber: getCurrentWeekNumber(),
    isManual: true,
    updatedAt: Date.now(),
  };

  await verseOfWeekDoc(uid).set(record);
  return record;
}
