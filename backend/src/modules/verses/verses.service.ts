import { admin, db } from '../../config/firebase';
import { AppError } from '../../middleware/errorHandler';
import { ListVersesQuery, VerseInput, VerseUpdate } from './verses.schema';

export interface VerseRecord extends VerseInput {
  id: string;
  createdAt: number;
  updatedAt: number;
}

export interface RawVerseSnapshot {
  id: string;
  data: Record<string, unknown>;
  createTimeMs?: number;
  updateTimeMs?: number;
  ref?: FirebaseFirestore.DocumentReference;
}

const versesCollection = (uid: string) => db.collection(`users/${uid}/verses`);
const FIRESTORE_BATCH_LIMIT = 500;

function isValidTimestamp(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

/**
 * Maps a raw document snapshot to a VerseRecord and identifies whether legacy
 * `createdAt` / `updatedAt` fields are missing and need a Firestore backfill.
 */
export function normalizeVerseSnapshot(
  snap: RawVerseSnapshot,
  fallbackNowMs = Date.now()
): {
  record: VerseRecord;
  needsBackfill: boolean;
  backfillPayload: { createdAt: number; updatedAt: number };
} {
  const data = snap.data;
  const hasCreatedAt = isValidTimestamp(data.createdAt);
  const hasUpdatedAt = isValidTimestamp(data.updatedAt);

  const createdAt = hasCreatedAt
    ? (data.createdAt as number)
    : isValidTimestamp(snap.createTimeMs)
      ? snap.createTimeMs
      : fallbackNowMs;

  const updatedAt = hasUpdatedAt
    ? (data.updatedAt as number)
    : isValidTimestamp(snap.updateTimeMs)
      ? snap.updateTimeMs
      : createdAt;

  const record: VerseRecord = {
    id: snap.id,
    book: typeof data.book === 'string' ? data.book : '',
    chapter: Number(data.chapter ?? 1),
    verse: Number(data.verse ?? 1),
    ...(typeof data.verseTo === 'number' ? { verseTo: data.verseTo } : {}),
    tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
    translations:
      data.translations && typeof data.translations === 'object'
        ? (data.translations as Record<string, string>)
        : {},
    createdAt,
    updatedAt,
  };

  return {
    record,
    needsBackfill: !hasCreatedAt || !hasUpdatedAt,
    backfillPayload: { createdAt, updatedAt },
  };
}

function mapDocToVerse(doc: FirebaseFirestore.DocumentSnapshot): VerseRecord {
  return normalizeVerseSnapshot({
    id: doc.id,
    data: (doc.data() as Record<string, unknown>) || {},
    createTimeMs: doc.createTime?.toMillis(),
    updateTimeMs: doc.updateTime?.toMillis(),
    ref: doc.ref,
  }).record;
}

/**
 * Deterministic sorting (newest first, tie-broken by document ID) and
 * search + cursor pagination over normalized verse records.
 */
export function filterSortAndPaginateVerses(
  records: VerseRecord[],
  query: ListVersesQuery
): { items: VerseRecord[]; nextCursor: string | null } {
  const sorted = [...records].sort((a, b) => {
    if (b.createdAt !== a.createdAt) {
      return b.createdAt - a.createdAt;
    }
    return a.id.localeCompare(b.id);
  });

  let filtered = sorted;
  if (query.search) {
    const needle = query.search.toLowerCase();
    filtered = sorted.filter(
      (v) =>
        v.book.toLowerCase().includes(needle) ||
        v.tags.some((t) => t.toLowerCase().includes(needle)) ||
        Object.values(v.translations).some((text) => text.toLowerCase().includes(needle))
    );
  }

  let startIndex = 0;
  if (query.cursor) {
    const cursorIdx = filtered.findIndex((v) => v.id === query.cursor);
    if (cursorIdx !== -1) {
      startIndex = cursorIdx + 1;
    }
  }

  const items = filtered.slice(startIndex, startIndex + query.limit);
  const hasMore = startIndex + query.limit < filtered.length;
  const lastItem = items[items.length - 1];
  const nextCursor = hasMore && lastItem ? lastItem.id : null;

  return { items, nextCursor };
}

/**
 * Backfills missing `createdAt`/`updatedAt` timestamps on legacy documents in batches.
 */
async function backfillLegacyTimestamps(
  patches: Array<{
    ref: FirebaseFirestore.DocumentReference;
    payload: { createdAt: number; updatedAt: number };
  }>
): Promise<void> {
  for (let i = 0; i < patches.length; i += FIRESTORE_BATCH_LIMIT) {
    const chunk = patches.slice(i, i + FIRESTORE_BATCH_LIMIT);
    const batch = db.batch();
    for (const item of chunk) {
      batch.set(item.ref, item.payload, { merge: true });
    }
    await batch.commit();
  }
}

/**
 * Lists user verses without relying on Firestore `.orderBy('createdAt')` so legacy
 * verses lacking `createdAt` are never excluded, and automatically backfills any
 * missing timestamps in Firestore.
 */
export async function listVerses(
  uid: string,
  query: ListVersesQuery
): Promise<{ items: VerseRecord[]; nextCursor: string | null }> {
  const snapshot = await versesCollection(uid).get();
  const fallbackBaseMs = Date.now();

  const records: VerseRecord[] = [];
  const legacyPatches: Array<{
    ref: FirebaseFirestore.DocumentReference;
    payload: { createdAt: number; updatedAt: number };
  }> = [];

  snapshot.docs.forEach((doc, idx) => {
    const normalized = normalizeVerseSnapshot(
      {
        id: doc.id,
        data: (doc.data() as Record<string, unknown>) || {},
        createTimeMs: doc.createTime?.toMillis(),
        updateTimeMs: doc.updateTime?.toMillis(),
        ref: doc.ref,
      },
      fallbackBaseMs - idx
    );

    records.push(normalized.record);
    if (normalized.needsBackfill) {
      legacyPatches.push({
        ref: doc.ref,
        payload: normalized.backfillPayload,
      });
    }
  });

  if (legacyPatches.length > 0) {
    try {
      await backfillLegacyTimestamps(legacyPatches);
    } catch (err) {
      console.warn('[verses.service] Failed to backfill legacy timestamps:', err);
    }
  }

  return filterSortAndPaginateVerses(records, query);
}

/**
 * Retrieves a single verse owned by the authenticated user.
 */
export async function getVerseById(uid: string, verseId: string): Promise<VerseRecord> {
  const docSnap = await versesCollection(uid).doc(verseId).get();
  if (!docSnap.exists) {
    throw new AppError(404, 'VERSE_NOT_FOUND', 'Verse not found');
  }
  return mapDocToVerse(docSnap);
}

/**
 * Creates a new verse for the authenticated user.
 */
export async function createVerse(uid: string, input: VerseInput): Promise<VerseRecord> {
  const now = Date.now();
  const payload = {
    book: input.book,
    chapter: input.chapter,
    verse: input.verse,
    ...(input.verseTo !== undefined ? { verseTo: input.verseTo } : {}),
    tags: input.tags,
    translations: input.translations,
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await versesCollection(uid).add(payload);
  return { id: docRef.id, ...payload };
}

/**
 * Imports multiple verses atomically using Firestore WriteBatch.
 */
export async function importVerses(uid: string, inputs: VerseInput[]): Promise<VerseRecord[]> {
  const now = Date.now();
  const batch = db.batch();
  const created: VerseRecord[] = [];
  const col = versesCollection(uid);

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i];
    const docRef = col.doc();
    const payload = {
      book: input.book,
      chapter: input.chapter,
      verse: input.verse,
      ...(input.verseTo !== undefined ? { verseTo: input.verseTo } : {}),
      tags: input.tags,
      translations: input.translations,
      createdAt: now + i,
      updatedAt: now + i,
    };
    batch.set(docRef, payload);
    created.push({ id: docRef.id, ...payload });
  }

  await batch.commit();
  return created;
}

/**
 * Updates an existing verse owned by the authenticated user.
 */
export async function updateVerse(
  uid: string,
  verseId: string,
  patch: VerseUpdate
): Promise<VerseRecord> {
  const docRef = versesCollection(uid).doc(verseId);
  const existing = await docRef.get();
  if (!existing.exists) {
    throw new AppError(404, 'VERSE_NOT_FOUND', 'Verse not found');
  }

  const updatePayload: Record<string, unknown> = {
    updatedAt: Date.now(),
  };

  if (patch.book !== undefined) updatePayload.book = patch.book;
  if (patch.chapter !== undefined) updatePayload.chapter = patch.chapter;
  if (patch.verse !== undefined) updatePayload.verse = patch.verse;
  if (patch.verseTo !== undefined) {
    updatePayload.verseTo =
      patch.verseTo === null ? admin.firestore.FieldValue.delete() : patch.verseTo;
  }
  if (patch.tags !== undefined) updatePayload.tags = patch.tags;
  if (patch.translations !== undefined) updatePayload.translations = patch.translations;

  await docRef.update(updatePayload);
  const updated = await docRef.get();
  return mapDocToVerse(updated);
}

/**
 * Deletes a verse owned by the authenticated user.
 */
export async function deleteVerse(uid: string, verseId: string): Promise<void> {
  const docRef = versesCollection(uid).doc(verseId);
  const existing = await docRef.get();
  if (!existing.exists) {
    throw new AppError(404, 'VERSE_NOT_FOUND', 'Verse not found');
  }
  await docRef.delete();
}
