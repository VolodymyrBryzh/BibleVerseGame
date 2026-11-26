import { db } from '../../config/firebase';
import { AppError } from '../../middleware/errorHandler';
import { ListVersesQuery, VerseInput, VerseUpdate } from './verses.schema';

export interface VerseRecord extends VerseInput {
  id: string;
  createdAt: number;
  updatedAt: number;
}

const versesCollection = (uid: string) => db.collection(`users/${uid}/verses`);

function mapDocToVerse(doc: FirebaseFirestore.DocumentSnapshot): VerseRecord {
  const data = doc.data() as Omit<VerseRecord, 'id'>;
  return {
    id: doc.id,
    book: data.book,
    chapter: data.chapter,
    verse: data.verse,
    ...(data.verseTo !== undefined ? { verseTo: data.verseTo } : {}),
    tags: Array.isArray(data.tags) ? data.tags : [],
    translations: data.translations || {},
    createdAt: data.createdAt || 0,
    updatedAt: data.updatedAt || 0,
  };
}

/**
 * Lists user verses with optional cursor pagination and in-memory search filtering.
 */
export async function listVerses(
  uid: string,
  query: ListVersesQuery
): Promise<{ items: VerseRecord[]; nextCursor: string | null }> {
  let ref: FirebaseFirestore.Query = versesCollection(uid)
    .orderBy('createdAt', 'desc')
    .limit(query.limit);

  if (query.cursor) {
    const cursorDoc = await versesCollection(uid).doc(query.cursor).get();
    if (cursorDoc.exists) {
      ref = ref.startAfter(cursorDoc);
    }
  }

  const snapshot = await ref.get();
  let items = snapshot.docs.map(mapDocToVerse);

  if (query.search) {
    const needle = query.search.toLowerCase();
    items = items.filter(
      (v) =>
        v.book.toLowerCase().includes(needle) ||
        v.tags.some((t) => t.toLowerCase().includes(needle)) ||
        Object.values(v.translations).some((text) => text.toLowerCase().includes(needle))
    );
  }

  const lastDoc = snapshot.docs[snapshot.docs.length - 1];
  const nextCursor = snapshot.docs.length === query.limit && lastDoc ? lastDoc.id : null;

  return { items, nextCursor };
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
    updatePayload.verseTo = patch.verseTo === null ? undefined : patch.verseTo;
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
