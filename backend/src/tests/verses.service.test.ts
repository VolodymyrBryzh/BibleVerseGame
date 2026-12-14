import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterSortAndPaginateVerses,
  normalizeVerseSnapshot,
  VerseRecord,
} from '../modules/verses/verses.service';

describe('verses.service legacy compatibility & pagination', () => {
  it('flags legacy documents without createdAt/updatedAt for backfill using Firestore createTime', () => {
    const normalized = normalizeVerseSnapshot(
      {
        id: 'legacy-doc-1',
        data: {
          book: 'Іван',
          chapter: 3,
          verse: 16,
          tags: ['любов'],
          translations: { ubio: 'Бо так Бог полюбив світ...' },
        },
        createTimeMs: 1_700_000_000_000,
        updateTimeMs: 1_700_000_050_000,
      },
      1_800_000_000_000
    );

    assert.equal(normalized.needsBackfill, true);
    assert.equal(normalized.record.id, 'legacy-doc-1');
    assert.equal(normalized.record.createdAt, 1_700_000_000_000);
    assert.equal(normalized.record.updatedAt, 1_700_000_050_000);
    assert.deepEqual(normalized.backfillPayload, {
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_050_000,
    });
  });

  it('uses fallback timestamp when neither createdAt nor Firestore createTime exists', () => {
    const normalized = normalizeVerseSnapshot(
      {
        id: 'legacy-doc-2',
        data: {
          book: 'Псалми',
          chapter: 23,
          verse: 1,
          translations: { ubio: 'Господь — Пастир мій' },
        },
      },
      1_750_000_000_000
    );

    assert.equal(normalized.needsBackfill, true);
    assert.equal(normalized.record.createdAt, 1_750_000_000_000);
    assert.equal(normalized.record.updatedAt, 1_750_000_000_000);
  });

  it('does not flag documents that already have createdAt and updatedAt', () => {
    const normalized = normalizeVerseSnapshot({
      id: 'modern-doc-1',
      data: {
        book: 'Римлян',
        chapter: 8,
        verse: 28,
        tags: [],
        translations: { ubio: 'І знаємо, що тим, хто любить Бога...' },
        createdAt: 1_760_000_000_000,
        updatedAt: 1_760_000_000_000,
      },
    });

    assert.equal(normalized.needsBackfill, false);
    assert.equal(normalized.record.createdAt, 1_760_000_000_000);
  });

  it('includes both legacy and modern verses, sorts newest first, and paginates with cursor', () => {
    const records: VerseRecord[] = [
      normalizeVerseSnapshot({
        id: 'legacy-1',
        data: {
          book: 'Буття',
          chapter: 1,
          verse: 1,
          tags: ['початок'],
          translations: { ubio: 'На початку Бог створив небо та землю.' },
        },
        createTimeMs: 1_000,
      }).record,
      normalizeVerseSnapshot({
        id: 'modern-2',
        data: {
          book: 'Іван',
          chapter: 3,
          verse: 16,
          tags: ['любов'],
          translations: { ubio: 'Бо так Бог полюбив світ...' },
          createdAt: 3_000,
          updatedAt: 3_000,
        },
      }).record,
      normalizeVerseSnapshot({
        id: 'legacy-2',
        data: {
          book: 'Псалми',
          chapter: 23,
          verse: 1,
          tags: ['пастир'],
          translations: { ubio: 'Господь — Пастир мій.' },
        },
        createTimeMs: 2_000,
      }).record,
    ];

    const page1 = filterSortAndPaginateVerses(records, { limit: 2 });
    assert.deepEqual(
      page1.items.map((v) => v.id),
      ['modern-2', 'legacy-2']
    );
    assert.equal(page1.nextCursor, 'legacy-2');

    const page2 = filterSortAndPaginateVerses(records, {
      limit: 2,
      cursor: page1.nextCursor ?? undefined,
    });
    assert.deepEqual(
      page2.items.map((v) => v.id),
      ['legacy-1']
    );
    assert.equal(page2.nextCursor, null);
  });

  it('filters by search across all verses before applying page limit', () => {
    const records: VerseRecord[] = [
      {
        id: 'v3',
        book: 'Іван',
        chapter: 1,
        verse: 1,
        tags: [],
        translations: { ubio: 'Спочатку було Слово' },
        createdAt: 300,
        updatedAt: 300,
      },
      {
        id: 'v2',
        book: 'Римлян',
        chapter: 8,
        verse: 1,
        tags: [],
        translations: { ubio: 'Немає жодного осуду' },
        createdAt: 200,
        updatedAt: 200,
      },
      {
        id: 'v1',
        book: 'Буття',
        chapter: 1,
        verse: 1,
        tags: ['створення'],
        translations: { ubio: 'На початку Бог створив небо та землю' },
        createdAt: 100,
        updatedAt: 100,
      },
    ];

    // Even with limit: 1, searching for an older verse on page 3 finds it
    const res = filterSortAndPaginateVerses(records, { limit: 1, search: 'створення' });
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].id, 'v1');
    assert.equal(res.nextCursor, null);
  });
});
