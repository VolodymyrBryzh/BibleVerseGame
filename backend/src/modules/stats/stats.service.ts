import { db } from '../../config/firebase';
import { GAME_RULES } from '../../config/game';
import { AppError } from '../../middleware/errorHandler';
import {
  applySuccessfulAttemptToStreak,
  calculateXpReward,
  getDateStringForOffset,
  resolveAttemptSuccess,
  resolveCurrentStreak,
  StatsMetadata,
} from './stats.logic';
import { ListAttemptsQuery, RecordAttemptInput } from './stats.schema';

export interface AttemptRecord {
  id: string;
  verseId: string;
  mode: string;
  translationKey: string;
  success: boolean;
  accuracy: number;
  ts: number;
  duration: number;
}

const statsCollection = (uid: string) => db.collection(`users/${uid}/stats`);
const statsMetaDoc = (uid: string) => db.doc(`users/${uid}/metadata/stats`);

const DEFAULT_METADATA: StatsMetadata = {
  xp: 0,
  streak: 0,
  bestStreak: 0,
  lastActiveDate: '',
  lastFreezeDate: '',
  lastUpdated: 0,
};

const MAX_SUMMARY_ATTEMPTS = 1000;

/**
 * Reads user stats metadata and bounded recent attempts list (up to MAX_SUMMARY_ATTEMPTS).
 */
export async function getStatsSummary(
  uid: string,
  tzOffsetMinutes = 0
): Promise<{
  metadata: StatsMetadata;
  attempts: AttemptRecord[];
}> {
  const [metaSnap, attemptsSnap] = await Promise.all([
    statsMetaDoc(uid).get(),
    statsCollection(uid).orderBy('ts', 'desc').limit(MAX_SUMMARY_ATTEMPTS).get(),
  ]);

  const rawMeta = metaSnap.exists ? (metaSnap.data() as Partial<StatsMetadata>) : {};
  const metadata: StatsMetadata = {
    xp: rawMeta.xp ?? 0,
    streak: rawMeta.streak ?? 0,
    bestStreak: rawMeta.bestStreak ?? 0,
    lastActiveDate: rawMeta.lastActiveDate ?? '',
    lastFreezeDate: rawMeta.lastFreezeDate ?? '',
    lastUpdated: rawMeta.lastUpdated ?? 0,
  };

  const today = getDateStringForOffset(Date.now(), tzOffsetMinutes);
  metadata.streak = resolveCurrentStreak(metadata, today);

  const attempts: AttemptRecord[] = attemptsSnap.docs
    .slice()
    .reverse()
    .map((d) => {
      const data = d.data() as Omit<AttemptRecord, 'id'>;
      return {
        id: d.id,
        verseId: String(data.verseId),
        mode: data.mode,
        translationKey: data.translationKey,
        success: Boolean(data.success),
        accuracy: Number(data.accuracy ?? 0),
        ts: Number(data.ts ?? 0),
        duration: Number(data.duration ?? 0),
      };
    });

  return { metadata, attempts };
}

/**
 * Paginated attempt history endpoint.
 */
export async function listAttempts(
  uid: string,
  query: ListAttemptsQuery
): Promise<{ items: AttemptRecord[]; nextCursor: string | null }> {
  let ref: FirebaseFirestore.Query = statsCollection(uid)
    .orderBy('ts', 'desc')
    .limit(query.limit);

  if (query.cursor) {
    const cursorDoc = await statsCollection(uid).doc(query.cursor).get();
    if (cursorDoc.exists) {
      ref = ref.startAfter(cursorDoc);
    }
  }

  const snapshot = await ref.get();
  const items: AttemptRecord[] = snapshot.docs.map((d) => {
    const data = d.data() as Omit<AttemptRecord, 'id'>;
    return {
      id: d.id,
      verseId: String(data.verseId),
      mode: data.mode,
      translationKey: data.translationKey,
      success: Boolean(data.success),
      accuracy: Number(data.accuracy ?? 0),
      ts: Number(data.ts ?? 0),
      duration: Number(data.duration ?? 0),
    };
  });

  const lastDoc = snapshot.docs[snapshot.docs.length - 1];
  const nextCursor = snapshot.docs.length === query.limit && lastDoc ? lastDoc.id : null;
  return { items, nextCursor };
}

/**
 * Atomically records a game attempt, derives `success` and XP authoritatively
 * from `mode` + `accuracy`, enforces idempotency when `idempotencyKey` is provided,
 * and updates streak metadata.
 */
export async function recordAttempt(
  uid: string,
  input: RecordAttemptInput
): Promise<{
  attempt: AttemptRecord;
  xpEarned: number;
  metadata: StatsMetadata;
}> {
  const now = Date.now();
  const today = getDateStringForOffset(now, input.tzOffsetMinutes ?? 0);
  const authoritativeSuccess = resolveAttemptSuccess(input.mode, input.accuracy);
  const xpEarned = calculateXpReward(input.mode, authoritativeSuccess, input.accuracy);

  const attemptRef = input.idempotencyKey
    ? statsCollection(uid).doc(`idem_${input.idempotencyKey}`)
    : statsCollection(uid).doc();
  const metaRef = statsMetaDoc(uid);

  const attemptPayload: Omit<AttemptRecord, 'id'> = {
    verseId: input.verseId,
    mode: input.mode,
    translationKey: input.translationKey,
    success: authoritativeSuccess,
    accuracy: input.accuracy,
    ts: now,
    duration: input.duration,
  };

  const txResult = await db.runTransaction(async (tx) => {
    const [metaSnap, existingAttemptSnap] = await Promise.all([
      tx.get(metaRef),
      tx.get(attemptRef),
    ]);

    const current = metaSnap.exists
      ? { ...DEFAULT_METADATA, ...(metaSnap.data() as Partial<StatsMetadata>) }
      : { ...DEFAULT_METADATA };

    if (existingAttemptSnap.exists) {
      const existingData = existingAttemptSnap.data() as Omit<AttemptRecord, 'id'>;
      return {
        attempt: {
          id: existingAttemptSnap.id,
          verseId: String(existingData.verseId),
          mode: existingData.mode,
          translationKey: existingData.translationKey,
          success: Boolean(existingData.success),
          accuracy: Number(existingData.accuracy ?? 0),
          ts: Number(existingData.ts ?? now),
          duration: Number(existingData.duration ?? 0),
        },
        xpEarned: 0,
        metadata: {
          ...current,
          streak: resolveCurrentStreak(current, today),
        },
      };
    }

    const nextStreakState = authoritativeSuccess
      ? applySuccessfulAttemptToStreak(current, today)
      : {
          streak: resolveCurrentStreak(current, today),
          bestStreak: current.bestStreak,
          lastActiveDate: current.lastActiveDate,
          lastFreezeDate: current.lastFreezeDate,
        };

    const nextMeta: StatsMetadata = {
      ...nextStreakState,
      xp: current.xp + xpEarned,
      lastUpdated: now,
    };

    tx.set(attemptRef, attemptPayload);
    tx.set(metaRef, nextMeta, { merge: true });
    return {
      attempt: { id: attemptRef.id, ...attemptPayload },
      xpEarned,
      metadata: nextMeta,
    };
  });

  return txResult;
}

/**
 * Atomically deducts HINT_COST XP for a hint, failing with 409 if insufficient XP.
 */
export async function deductHintXp(uid: string): Promise<{ xp: number; deducted: number }> {
  const metaRef = statsMetaDoc(uid);
  const cost = GAME_RULES.HINT_COST;

  const remainingXp = await db.runTransaction(async (tx) => {
    const metaSnap = await tx.get(metaRef);
    const currentXp = metaSnap.exists ? Number(metaSnap.data()?.xp ?? 0) : 0;

    if (currentXp < cost) {
      throw new AppError(409, 'INSUFFICIENT_XP', 'Not enough XP to use a hint', {
        required: cost,
        available: currentXp,
      });
    }

    const nextXp = currentXp - cost;
    tx.set(metaRef, { xp: nextXp, lastUpdated: Date.now() }, { merge: true });
    return nextXp;
  });

  return { xp: remainingXp, deducted: cost };
}
