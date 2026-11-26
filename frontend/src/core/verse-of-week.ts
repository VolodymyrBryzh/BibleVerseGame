import VersesDB from './database';
import { auth } from './firebase';
import { apiClient } from './api';
import { GAME_CONFIG } from '../constants/config';

const STORAGE_KEY = GAME_CONFIG.STORAGE_KEYS.VERSE_OF_WEEK;

interface VerseOfWeekData {
	verseId: string;
	weekNumber: number;
	isManual: boolean;
}

function getCurrentWeekNumber(): number {
	const now = new Date();
	const start = new Date(now.getFullYear(), 0, 1);
	const diff = now.getTime() - start.getTime();
	return Math.floor(diff / (7 * 24 * 60 * 60 * 1000));
}

const VerseOfWeek = {
	_data: null as VerseOfWeekData | null,

	async init(): Promise<void> {
		try {
			const stored = localStorage.getItem(STORAGE_KEY);
			if (stored) this._data = JSON.parse(stored);
		} catch { /* ignore */ }

		if (auth.currentUser) {
			try {
				const data = await apiClient.bootstrap();
				if (data.verseOfWeek) {
					this._data = data.verseOfWeek;
					this._persist();
				}
			} catch (e) {
				console.error('VerseOfWeek: Sync error', e);
			}
		}
	},

	getCurrentVerseId(): string | null {
		const currentWeek = getCurrentWeekNumber();

		if (this._data && this._data.weekNumber === currentWeek) {
			return this._data.verseId;
		}

		const allVerses = VersesDB.getAll();
		if (!allVerses.length) return null;

		const index = currentWeek % allVerses.length;
		const verse = allVerses[index];

		this._data = {
			verseId: verse.id.toString(),
			weekNumber: currentWeek,
			isManual: false,
		};
		this._persist();

		return verse.id.toString();
	},

	async setManual(verseId: string): Promise<void> {
		this._data = {
			verseId,
			weekNumber: getCurrentWeekNumber(),
			isManual: true,
		};
		this._persist();
		if (auth.currentUser) {
			try {
				const { item } = await apiClient.verseOfWeek.setManual(verseId);
				this._data = item;
				this._persist();
			} catch (e) {
				console.error('VerseOfWeek: Save error', e);
			}
		}
	},

	isManual(): boolean {
		return this._data?.isManual ?? false;
	},

	_persist(): void {
		if (this._data) {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(this._data));
		}
	},
};

export default VerseOfWeek;
