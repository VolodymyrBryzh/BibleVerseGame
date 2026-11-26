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

const VersesDB = {
	_cache: [] as BibleVerse[],

	async init(): Promise<void> {
		if (!auth.currentUser) {
			const stored = loadGuestVerses();
			if (stored.length) {
				await db.verses.clear();
				await db.verses.bulkAdd(stored);
			}
		}
		await this.refreshCache();

		if (auth.currentUser) {
			this.syncFromBackend()
				.then(() => this.refreshCache())
				.then(() => {
					if ((window as any).Dashboard) (window as any).Dashboard.render();
				})
				.catch(e => console.error('VersesDB: Background sync failed', e));
		}
	},

	async syncFromBackend(): Promise<void> {
		if (!auth.currentUser) return;
		const data = await apiClient.bootstrap();
		const verses = data.verses || [];

		await db.verses.clear();
		if (verses.length > 0) {
			await db.verses.bulkAdd(verses);
		}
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
			const { item } = await apiClient.verses.create(payload);
			await db.verses.put(item);
			this._cache.push(item);
			return item.id;
		}

		const id = await db.verses.add(verseObj);
		await this.refreshCache();
		saveGuestVerses(this._cache);
		return id.toString();
	},

	async removeVerse(id: string): Promise<void> {
		if (auth.currentUser) {
			await apiClient.verses.remove(id);
			const numericId = parseInt(id, 10);
			if (!isNaN(numericId)) {
				await db.verses.delete(numericId);
			} else {
				await db.verses.where('id').equals(id).delete();
			}
			this._cache = this._cache.filter(v => v.id.toString() !== id.toString());
		} else {
			const numericId = parseInt(id, 10);
			if (!isNaN(numericId)) {
				await db.verses.delete(numericId);
			} else {
				await db.verses.where('id').equals(id).delete();
			}
			await this.refreshCache();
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

	async importVerses(json: string): Promise<number> {
		const data = JSON.parse(json);
		if (!Array.isArray(data)) throw new Error('Очікується масив');

		const valid = data.filter(v => v && v.book && v.chapter && v.verse && v.translations);
		if (valid.length === 0) return 0;

		if (auth.currentUser) {
			const sanitized = valid.map(({ id: _ignored, ...rest }) => rest);
			const res = await apiClient.verses.import(sanitized);
			if (res.items.length > 0) {
				await db.verses.bulkPut(res.items);
				this._cache.push(...res.items);
			}
			return res.count;
		}

		let count = 0;
		for (const v of valid) {
			await this.addVerse(v);
			count++;
		}
		saveGuestVerses(this._cache);
		return count;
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
