import Dexie, { Table } from 'dexie';
import { BibleVerse } from '../constants/bibleData';
import { GAME_CONFIG } from '../constants/config';
import { auth } from './firebase';
import { apiClient } from './api';

function loadGuestVerses(): BibleVerse[] {
	const json = localStorage.getItem(GAME_CONFIG.STORAGE_KEYS.GUEST_VERSES);
	if (!json) return [];
	try { return JSON.parse(json) as BibleVerse[]; } catch { return []; }
}

function saveGuestVerses(verses: BibleVerse[]): void {
	localStorage.setItem(GAME_CONFIG.STORAGE_KEYS.GUEST_VERSES, JSON.stringify(verses));
}

function loadPendingVerses(): BibleVerse[] {
	const json = localStorage.getItem(GAME_CONFIG.STORAGE_KEYS.PENDING_VERSES);
	if (!json) return [];
	try {
		const parsed = JSON.parse(json);
		return Array.isArray(parsed) ? (parsed as BibleVerse[]) : [];
	} catch {
		return [];
	}
}

function savePendingVerses(verses: BibleVerse[]): void {
	if (verses.length === 0) {
		localStorage.removeItem(GAME_CONFIG.STORAGE_KEYS.PENDING_VERSES);
	} else {
		localStorage.setItem(GAME_CONFIG.STORAGE_KEYS.PENDING_VERSES, JSON.stringify(verses));
	}
}

export class BibleDatabase extends Dexie {
	verses!: Table<BibleVerse>;
	stats!: Table<Attempt>;

	constructor() {
		super('BibleVerseGameDB');
		this.version(1).stores({
			verses: '++id, book, chapter, verse, *tags',
			stats: '++id, verseId, mode, ts'
		});
	}
}

export interface Attempt {
	id?: number | string;
	verseId: string;
	mode: string;
	translationKey: string;
	success: boolean;
	accuracy: number;
	ts: number;
	duration?: number;
}

export const db = new BibleDatabase();

let onlineListenerBound = false;

const VersesDB = {
	_cache: [] as BibleVerse[],

	async init(): Promise<void> {
		if (!onlineListenerBound && typeof window !== 'undefined') {
			onlineListenerBound = true;
			window.addEventListener('online', () => {
				if (auth.currentUser) {
					this.syncFromBackend()
						.then(() => this.refreshCache())
						.then(() => {
							if ((window as any).Dashboard) (window as any).Dashboard.render();
						})
						.catch(e => console.warn('VersesDB: Online resync failed', e));
				}
			});
		}

		if (!auth.currentUser) {
			const stored = loadGuestVerses();
			if (stored.length) {
				await db.transaction('rw', db.verses, async () => {
					await db.verses.clear();
					await db.verses.bulkPut(stored);
				});
			}
		}
		await this.refreshCache();

		if (auth.currentUser) {
			this.syncFromBackend()
				.then(() => this.refreshCache())
				.then(() => {
					if ((window as any).UI) (window as any).UI.updateVerseFilter();
					if ((window as any).Dashboard) (window as any).Dashboard.render();
				})
				.catch(e => console.error('VersesDB: Background sync failed', e));
		}
	},

	/**
	 * Flushes queued offline verses to the backend in batches of MAX_BATCH_IMPORT (200).
	 * Returns the number of verses successfully synced.
	 */
	async flushPendingVerses(): Promise<number> {
		if (!auth.currentUser) return 0;
		const pending = loadPendingVerses();
		if (pending.length === 0) return 0;

		const batchSize = GAME_CONFIG.MAX_BATCH_IMPORT;
		let syncedCount = 0;
		const remaining: BibleVerse[] = [];

		for (let i = 0; i < pending.length; i += batchSize) {
			const chunk = pending.slice(i, i + batchSize);
			const payload = chunk.map(({ id: _ignored, ...rest }) => rest);
			try {
				const res = await apiClient.verses.import(payload);
				syncedCount += res.count;
			} catch (err) {
				console.warn('VersesDB: Failed to flush pending verse batch, keeping in outbox', err);
				remaining.push(...pending.slice(i));
				break;
			}
		}

		savePendingVerses(remaining);
		return syncedCount;
	},

	async syncFromBackend(): Promise<void> {
		if (!auth.currentUser) return;

		const flushedCount = await this.flushPendingVerses();
		const data = await apiClient.bootstrap(flushedCount > 0);
		const allVerses: BibleVerse[] = [...(data.verses || [])];

		let cursor = data.versesNextCursor ?? null;
		const seenCursors = new Set<string>();

		while (cursor && !seenCursors.has(cursor)) {
			seenCursors.add(cursor);
			const page = await apiClient.verses.list(GAME_CONFIG.MAX_BATCH_IMPORT, cursor);
			if (page.items.length > 0) {
				allVerses.push(...page.items);
			}
			cursor = page.nextCursor;
		}

		const remainingPending = loadPendingVerses();

		await db.transaction('rw', db.verses, async () => {
			await db.verses.clear();
			if (allVerses.length > 0) {
				await db.verses.bulkPut(allVerses);
			}
			if (remainingPending.length > 0) {
				await db.verses.bulkPut(remainingPending);
			}
		});
	},

	async refreshCache(): Promise<void> {
		this._cache = await db.verses.toArray();
	},

	getAll(): BibleVerse[] {
		return this._cache;
	},

	getById(id: string): BibleVerse | undefined {
		return this._cache.find(v => v.id.toString() === id.toString());
	},

	getReference(v: BibleVerse): string {
		const base = `${v.book} ${v.chapter}:${v.verse}`;
		return v.verseTo && v.verseTo > v.verse ? `${base}-${v.verseTo}` : base;
	},

	async addVerse(verseObj: BibleVerse): Promise<string> {
		if (auth.currentUser) {
			const { id: _ignored, ...payload } = verseObj;
			try {
				const { item } = await apiClient.verses.create(payload);
				await db.verses.put(item);
				this._cache.push(item);
				return item.id;
			} catch (err) {
				console.warn('VersesDB: Offline or API error on addVerse, queuing locally', err);
				const localVerse: BibleVerse = {
					...payload,
					id: verseObj.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
				};
				await db.verses.put(localVerse);
				this._cache.push(localVerse);
				const pending = loadPendingVerses();
				pending.push(localVerse);
				savePendingVerses(pending);
				return localVerse.id;
			}
		}

		const id = await db.verses.add(verseObj);
		await this.refreshCache();
		saveGuestVerses(this._cache);
		return id.toString();
	},

	async removeVerse(id: string): Promise<void> {
		const pending = loadPendingVerses();
		const wasPending = pending.some(v => v.id.toString() === id.toString());
		if (wasPending) {
			savePendingVerses(pending.filter(v => v.id.toString() !== id.toString()));
		}

		if (auth.currentUser && !wasPending) {
			await apiClient.verses.remove(id);
		}

		const numericId = parseInt(id, 10);
		if (!isNaN(numericId) && numericId.toString() === id.toString()) {
			await db.verses.delete(numericId);
		} else {
			await db.verses.delete(id);
			await db.verses.where('id').equals(id).delete();
		}

		await this.refreshCache();
		if (!auth.currentUser) {
			saveGuestVerses(this._cache);
		}
		if ((window as any).Dashboard) (window as any).Dashboard.render();
	},

	getTranslationText(verse: BibleVerse, translationKey: string): string {
		return verse.translations[translationKey] || '';
	},

	exportAll(): string {
		return JSON.stringify(this.getAll(), null, 2);
	},

	async importParsedVerses(verses: BibleVerse[]): Promise<number> {
		const valid = verses.filter(
			v =>
				v &&
				typeof v.book === 'string' &&
				v.book.trim().length > 0 &&
				Number(v.chapter) >= 1 &&
				Number(v.verse) >= 1 &&
				v.translations &&
				Object.values(v.translations).some(t => typeof t === 'string' && t.trim().length > 0)
		);
		if (valid.length === 0) return 0;

		if (auth.currentUser) {
			const batchSize = GAME_CONFIG.MAX_BATCH_IMPORT;
			let totalImported = 0;
			const createdItems: BibleVerse[] = [];
			const failedForOutbox: BibleVerse[] = [];

			for (let i = 0; i < valid.length; i += batchSize) {
				const chunk = valid.slice(i, i + batchSize);
				const sanitized = chunk.map(({ id: _ignored, ...rest }) => ({
					book: rest.book.trim(),
					chapter: Number(rest.chapter),
					verse: Number(rest.verse),
					...(rest.verseTo && Number(rest.verseTo) >= Number(rest.verse)
						? { verseTo: Number(rest.verseTo) }
						: {}),
					tags: Array.isArray(rest.tags) ? rest.tags : [],
					translations: Object.fromEntries(
						Object.entries(rest.translations).filter(
							([k, val]) => k.trim().length > 0 && typeof val === 'string' && val.trim().length > 0
						)
					),
				}));

				try {
					const res = await apiClient.verses.import(sanitized);
					totalImported += res.count;
					createdItems.push(...res.items);
				} catch (err) {
					console.warn('VersesDB: Batch import failed, queuing remaining verses in outbox', err);
					const fallbackLocal = valid.slice(i).map((v, idx) => ({
						...v,
						id: v.id || `local-${Date.now()}-${i + idx}`,
					}));
					failedForOutbox.push(...fallbackLocal);
					totalImported += fallbackLocal.length;
					break;
				}
			}

			if (createdItems.length > 0) {
				await db.verses.bulkPut(createdItems);
			}
			if (failedForOutbox.length > 0) {
				await db.verses.bulkPut(failedForOutbox);
				const pending = loadPendingVerses();
				pending.push(...failedForOutbox);
				savePendingVerses(pending);
			}
			await this.refreshCache();
			return totalImported;
		}

		await db.verses.bulkPut(valid);
		await this.refreshCache();
		saveGuestVerses(this._cache);
		return valid.length;
	},

	async importVerses(json: string): Promise<number> {
		const data = JSON.parse(json);
		if (!Array.isArray(data)) throw new Error('Очікується масив');
		return this.importParsedVerses(data as BibleVerse[]);
	},

	search(query: string): BibleVerse[] {
		const q = query.toLowerCase();
		return this._cache.filter(v =>
			v.book.toLowerCase().includes(q) ||
			(v.tags && v.tags.some(t => t.toLowerCase().includes(q))) ||
			Object.values(v.translations).some(t => t.toLowerCase().includes(q))
		);
	}
};

export default VersesDB;
