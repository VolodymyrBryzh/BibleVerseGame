import { BibleVerse } from '../constants/bibleData';
import { getAuthToken } from './firebase';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '/api/v1';

export class ApiError extends Error {
	public readonly status: number;
	public readonly code: string;

	constructor(status: number, code: string, message: string) {
		super(message);
		this.name = 'ApiError';
		this.status = status;
		this.code = code;
	}
}

export interface ApiAttempt {
	id: string;
	verseId: string;
	mode: string;
	translationKey: string;
	success: boolean;
	accuracy: number;
	ts: number;
	duration: number;
}

export interface ApiStatsMetadata {
	xp: number;
	streak: number;
	bestStreak: number;
	lastActiveDate: string;
	lastFreezeDate: string;
	lastUpdated: number;
}

export interface ApiVerseOfWeek {
	verseId: string;
	weekNumber: number;
	isManual: boolean;
	updatedAt?: number;
}

export interface BootstrapResponse {
	verses: BibleVerse[];
	versesNextCursor?: string | null;
	stats: {
		metadata: ApiStatsMetadata;
		attempts: ApiAttempt[];
	};
	verseOfWeek: ApiVerseOfWeek | null;
	notifications: {
		enabled: boolean;
		updatedAt?: number;
		reminderTime?: string;
		timeZone?: string;
	};
}

async function request<T>(path: string, init: RequestInit = {}, retryOnAuth = true): Promise<T> {
	const token = await getAuthToken(false);
	if (!token) {
		throw new ApiError(401, 'UNAUTHORIZED', 'User is not authenticated');
	}

	const headers = new Headers(init.headers);
	headers.set('Authorization', `Bearer ${token}`);
	if (init.body && !headers.has('Content-Type')) {
		headers.set('Content-Type', 'application/json');
	}

	const response = await fetch(`${API_BASE_URL}${path}`, {
		...init,
		headers,
	});

	if (response.status === 401 && retryOnAuth) {
		const refreshed = await getAuthToken(true);
		if (refreshed) {
			headers.set('Authorization', `Bearer ${refreshed}`);
			const retried = await fetch(`${API_BASE_URL}${path}`, {
				...init,
				headers,
			});
			if (!retried.ok) {
				await throwApiError(retried);
			}
			return (await retried.json()) as T;
		}
	}

	if (!response.ok) {
		await throwApiError(response);
	}

	return (await response.json()) as T;
}

async function throwApiError(response: Response): Promise<never> {
	let code = 'API_ERROR';
	let message = `Request failed with status ${response.status}`;
	try {
		const body = (await response.json()) as { error?: { code?: string; message?: string } };
		if (body?.error?.code) code = body.error.code;
		if (body?.error?.message) message = body.error.message;
	} catch {
		// ignore non-JSON error body
	}
	throw new ApiError(response.status, code, message);
}

let inflightBootstrap: Promise<BootstrapResponse> | null = null;

export const apiClient = {
	/**
	 * Coalesces concurrent bootstrap calls on login/startup into a single HTTP request.
	 */
	bootstrap(force = false): Promise<BootstrapResponse> {
		if (!force && inflightBootstrap) {
			return inflightBootstrap;
		}
		inflightBootstrap = request<BootstrapResponse>('/sync/bootstrap').finally(() => {
			inflightBootstrap = null;
		});
		return inflightBootstrap;
	},

	verses: {
		list(limit = 200, cursor?: string): Promise<{ items: BibleVerse[]; nextCursor: string | null }> {
			const params = new URLSearchParams({ limit: String(limit) });
			if (cursor) params.set('cursor', cursor);
			return request(`/verses?${params.toString()}`);
		},
		create(verse: Omit<BibleVerse, 'id'>): Promise<{ item: BibleVerse }> {
			return request('/verses', {
				method: 'POST',
				body: JSON.stringify(verse),
			});
		},
		import(verses: Omit<BibleVerse, 'id'>[]): Promise<{ count: number; items: BibleVerse[] }> {
			return request('/verses/import', {
				method: 'POST',
				body: JSON.stringify({ verses }),
			});
		},
		remove(id: string): Promise<{ deleted: boolean; id: string }> {
			return request(`/verses/${encodeURIComponent(id)}`, {
				method: 'DELETE',
			});
		},
	},

	stats: {
		summary(): Promise<{ metadata: ApiStatsMetadata; attempts: ApiAttempt[] }> {
			return request('/stats');
		},
		recordAttempt(payload: {
			verseId: string;
			mode: string;
			translationKey: string;
			success: boolean;
			accuracy: number;
			duration: number;
			tzOffsetMinutes: number;
			idempotencyKey?: string;
		}): Promise<{ attempt: ApiAttempt; xpEarned: number; metadata: ApiStatsMetadata }> {
			return request('/stats/attempts', {
				method: 'POST',
				body: JSON.stringify(payload),
			});
		},
		deductHint(): Promise<{ xp: number; deducted: number }> {
			return request('/stats/hints/deduct', {
				method: 'POST',
			});
		},
	},

	verseOfWeek: {
		get(): Promise<{ item: ApiVerseOfWeek | null }> {
			return request('/verse-of-week');
		},
		setManual(verseId: string): Promise<{ item: ApiVerseOfWeek }> {
			return request('/verse-of-week', {
				method: 'PUT',
				body: JSON.stringify({ verseId }),
			});
		},
	},

	notifications: {
		status(): Promise<{
			enabled: boolean;
			updatedAt?: number;
			reminderTime?: string;
			timeZone?: string;
		}> {
			return request('/notifications/status');
		},
		subscribe(
			token: string,
			platform: string,
			reminderTime?: string,
			timeZone?: string
		): Promise<{
			enabled: boolean;
			updatedAt?: number;
			reminderTime?: string;
			timeZone?: string;
		}> {
			return request('/notifications/subscribe', {
				method: 'POST',
				body: JSON.stringify({ token, platform, reminderTime, timeZone }),
			});
		},
		unsubscribe(): Promise<{ enabled: boolean }> {
			return request('/notifications/subscribe', {
				method: 'DELETE',
			});
		},
	},
};
