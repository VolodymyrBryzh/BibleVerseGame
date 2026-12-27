import {
	signInWithPopup,
	signInWithRedirect,
	linkWithPopup,
	linkWithRedirect,
	getRedirectResult,
	signInAnonymously,
	signOut,
} from 'firebase/auth';
import { auth, googleProvider, onAuth } from '../../core/firebase';
googleProvider.setCustomParameters({ prompt: 'select_account' });
import VersesDB from '../../core/database';
import Stats from '../../core/stats';
import UI from '../ui';
import Manage from '../manage/index';
import Splash from './splash';
import { $, escapeHtml } from '../../utils/helpers';
import { getInAppBrowserName } from '../../utils/browser';

const REDIRECT_INTENT_KEY = 'bvg_auth_redirect_intent';
const REDIRECT_INTENT_TTL_MS = 10 * 60 * 1000;
const POPUP_FALLBACK_CODES = new Set([
	'auth/popup-blocked',
	'auth/cancelled-popup-request',
	'auth/popup-closed-by-user',
	'auth/operation-not-supported-in-this-environment',
]);

function setRedirectIntent(): void {
	try {
		sessionStorage.setItem(REDIRECT_INTENT_KEY, String(Date.now()));
	} catch {
		// Storage may be blocked; the redirect result handler still handles errors.
	}
}

function readRedirectIntent(): number | null {
	try {
		const raw = sessionStorage.getItem(REDIRECT_INTENT_KEY);
		if (!raw) return null;
		const timestamp = Number(raw);
		return Number.isFinite(timestamp) ? timestamp : null;
	} catch {
		return null;
	}
}

function clearRedirectIntent(): void {
	try {
		sessionStorage.removeItem(REDIRECT_INTENT_KEY);
	} catch {
		// Ignore storage access errors during cleanup.
	}
}

const AuthUI = {
	init(): void {
		console.log('AuthUI.init() called');

		try {
			localStorage.setItem('storage_test', '1');
			localStorage.removeItem('storage_test');
		} catch (e) {
			console.error('Storage access is blocked!');
			alert('Увага: Ваш браузер блокує доступ до локального сховища.');
		}

		if (!$('screenAuth')) {
			this._createAuthScreen();
		}

		this._bindButtons();
		this._handleRedirectResult();
		this._listenAuth();
	},

	_createAuthScreen(): void {
		const html = `
			<div class="auth-card">
				<div class="auth-hero">
					<svg class="auth-hero-svg" viewBox="0 0 320 260" fill="none" xmlns="http://www.w3.org/2000/svg">
						<rect x="40" y="80" width="110" height="150" rx="6" fill="var(--bg-selected)" stroke="var(--accent)" stroke-width="1.2"/>
						<rect x="170" y="80" width="110" height="150" rx="6" fill="var(--bg-selected)" stroke="var(--accent)" stroke-width="1.2"/>
						<path d="M150 80c0 0 10 8 10 50s-10 100-10 100" stroke="var(--accent)" stroke-width="1.2" fill="none"/>
						<path d="M170 80c0 0-10 8-10 50s10 100 10 100" stroke="var(--accent)" stroke-width="1.2" fill="none"/>
						<line x1="56" y1="110" x2="130" y2="110" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.2"/>
						<line x1="56" y1="122" x2="124" y2="122" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.15"/>
						<line x1="56" y1="134" x2="128" y2="134" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.2"/>
						<line x1="56" y1="146" x2="118" y2="146" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.15"/>
						<line x1="56" y1="158" x2="126" y2="158" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.1"/>
						<line x1="190" y1="110" x2="264" y2="110" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.2"/>
						<line x1="190" y1="122" x2="258" y2="122" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.15"/>
						<line x1="190" y1="134" x2="262" y2="134" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.2"/>
						<line x1="190" y1="146" x2="252" y2="146" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.15"/>
						<line x1="190" y1="158" x2="260" y2="158" stroke="var(--text-muted)" stroke-width="0.8" opacity="0.1"/>
						<ellipse cx="160" cy="130" rx="60" ry="40" fill="var(--accent)" opacity="0.03"/>
						<line x1="160" y1="20" x2="160" y2="65" stroke="var(--accent)" stroke-width="1.5" opacity="0.25"/>
						<line x1="143" y1="38" x2="177" y2="38" stroke="var(--accent)" stroke-width="1.5" opacity="0.25"/>
					</svg>
				</div>
				<div class="auth-content">
					<h1 class="auth-title">Слово Живе</h1>
					<p class="auth-subtitle">Вивчай Святе Письмо. По одному віршу за раз — і Слово залишиться в тобі.</p>
					<div class="auth-buttons">
						<button id="btnGoogleLogin" class="btn btn-primary btn-block" style="display:flex; align-items:center; justify-content:center; gap:12px; padding:16px; position:relative; z-index:100;">
							<img src="/img/googleLogo.svg" width="20" height="20" alt="Google"> Увійти через Google
						</button>
						<button id="btnGuestLogin" class="btn btn-block" style="padding:16px; background: transparent; border: 1.5px solid var(--border); color: var(--text-muted); position:relative; z-index:100;">
							Продовжити як гість
						</button>
					</div>
				</div>
			</div>
		`;

		const screen = document.createElement('div');
		screen.id = 'screenAuth';
		screen.className = 'screen';
		screen.style.cssText = 'justify-content:center; align-items:center; min-height:80vh;';
		screen.innerHTML = html;

		const appEl = document.querySelector('.app');
		if (appEl) appEl.prepend(screen);
	},

	_bindButtons(): void {
		const googleBtn = $('btnGoogleLogin');
		const guestBtn = $('btnGuestLogin');

		if (googleBtn) {
			googleBtn.addEventListener('click', (e) => {
				e.preventDefault();
				e.stopPropagation();
				this.login();
			});
		}

		if (guestBtn) {
			guestBtn.addEventListener('click', () => this.continueAsGuest());
		}
	},

	async _handleRedirectResult(): Promise<void> {
		const intentTimestamp = readRedirectIntent();
		const hadRedirectIntent = intentTimestamp !== null && Date.now() - intentTimestamp < REDIRECT_INTENT_TTL_MS;
		try {
			const result = await getRedirectResult(auth);
			clearRedirectIntent();
			if (result?.user) {
				console.log('Logged in via redirect:', result.user.email);
				return;
			}
			if (hadRedirectIntent) {
				alert(
					'Вхід через Google не завершився: браузер заблокував потрібне сховище або cookie. ' +
					'Відкрийте сайт у звичайному браузері (Safari, Chrome, Edge) і спробуйте ще раз.'
				);
			}
		} catch (e: any) {
			clearRedirectIntent();
			console.error('Redirect result error:', e?.code, e?.message);
			alert(this._describeAuthError(e));
		}
	},

	_listenAuth(): void {
		onAuth(async (user) => {
			if (user) {
				console.log('onAuth: User detected!', user.email || 'Anonymous');
				this.updateProfileUI(user);
				try {
					await VersesDB.init();
					await Stats.init();
					UI.init();
					Manage.init();
					Splash.show(user.displayName || '');
				} catch (err) {
					console.error('Error during app init after login:', err);
				}
			} else {
				this.showLogin();
			}
		});
	},

	updateProfileUI(user: any): void {
		const nameEl = $('userName');
		const emailEl = $('userEmail');
		const avatarEl = $('userAvatar');
		const linkGoogleBtn = $('btnLinkGoogle');

		if (nameEl) nameEl.textContent = user.displayName || 'Гість';
		if (emailEl) emailEl.textContent = user.email || 'Анонімний вхід';
		if (linkGoogleBtn) {
			linkGoogleBtn.style.display = user.isAnonymous ? 'flex' : 'none';
		}
		if (avatarEl && typeof user.photoURL === 'string' && /^https?:\/\//i.test(user.photoURL)) {
			avatarEl.innerHTML = `<img src="${escapeHtml(user.photoURL)}" style="width:80px; height:80px; border-radius:50%; border: 3px solid var(--accent-bg);">`;
		} else if (avatarEl) {
			avatarEl.innerHTML = `<div class="user-avatar-placeholder"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>`;
		}
	},

	async login(): Promise<void> {
		const currentUser = auth.currentUser;
		const isLinking = !!currentUser?.isAnonymous;
		try {
			if (isLinking && currentUser) {
				const linked = await linkWithPopup(currentUser, googleProvider);
				this.updateProfileUI(linked.user);
				return;
			}
			await signInWithPopup(auth, googleProvider);
		} catch (error: any) {
			await this._handleLoginError(error, isLinking);
		}
	},

	async _handleLoginError(error: any, wasLinking: boolean): Promise<void> {
		console.error('Login error:', error?.code, error?.message);
		const code = error?.code as string | undefined;

		if (wasLinking && (code === 'auth/credential-already-in-use' || code === 'auth/email-already-in-use')) {
			try {
				await signInWithPopup(auth, googleProvider);
				return;
			} catch (fallbackErr: any) {
				await this._handleLoginError(fallbackErr, false);
				return;
			}
		}

		if (code && POPUP_FALLBACK_CODES.has(code)) {
			const inAppBrowser = getInAppBrowserName();
			if (inAppBrowser) {
				alert(this._inAppBrowserMessage(inAppBrowser));
				return;
			}

			setRedirectIntent();
			try {
				if (wasLinking && auth.currentUser?.isAnonymous) {
					await linkWithRedirect(auth.currentUser, googleProvider);
				} else {
					await signInWithRedirect(auth, googleProvider);
				}
			} catch (redirectError: any) {
				clearRedirectIntent();
				console.error('Redirect failed', redirectError);
				alert(this._describeAuthError(redirectError, wasLinking));
			}
			return;
		}

		alert(this._describeAuthError(error, wasLinking));
	},

	_inAppBrowserMessage(browserName: string): string {
		return (
			`Вхід через Google не працює у вбудованому браузері ${browserName}. ` +
			'Відкрийте сайт у Safari, Chrome або Edge: натисніть меню браузера (⋯) → «Відкрити в браузері».'
		);
	},

	_describeAuthError(error: any, wasLinking = false): string {
		const code = error?.code as string | undefined;
		const prefix = wasLinking ? "Не вдалося прив'язати Google-акаунт. " : '';
		switch (code) {
			case 'auth/unauthorized-domain':
				return (
					`${prefix}Цей домен (${window.location.hostname}) не авторизований у Firebase. ` +
					'Відкрийте офіційний сайт: https://bible-verse-game-seven.vercel.app'
				);
			case 'auth/operation-not-supported-in-this-environment':
			case 'auth/disallowed-useragent':
				return (
					`${prefix}Цей браузер або вбудований переглядач не підтримує вхід через Google. ` +
					'Відкрийте сайт у Safari, Chrome або Edge.'
				);
			case 'auth/web-storage-unsupported':
				return (
					`${prefix}Браузер блокує локальне сховище або cookie, потрібні для входу через Google. ` +
					'Відкрийте сайт у звичайному браузері або вимкніть блокування сторонніх cookies для цього сайту.'
				);
			case 'auth/network-request-failed':
				return `${prefix}Немає з’єднання з Google. Перевірте інтернет і спробуйте ще раз.`;
			case 'auth/popup-blocked':
				return (
					`${prefix}Браузер заблокував вікно входу Google. ` +
					'Дозвольте спливаючі вікна для цього сайту або відкрийте сайт у Safari, Chrome чи Edge.'
				);
			case 'auth/popup-closed-by-user':
			case 'auth/cancelled-popup-request':
				return `${prefix}Вхід через Google скасовано.`;
			case 'auth/too-many-requests':
				return `${prefix}Забагато спроб входу. Спробуйте пізніше.`;
			default:
				return `${prefix}Помилка входу через Google: ${error?.message || 'спробуйте ще раз.'}`;
		}
	},

	async continueAsGuest(): Promise<void> {
		try {
			await signInAnonymously(auth);
		} catch (error: any) {
			console.error('Anonymous login failed', error);
			alert('Помилка гостьового входу. Спробуйте ще раз.');
		}
	},

	async logout(): Promise<void> {
		try {
			await signOut(auth);
		} catch (error) {
			console.error('Logout failed', error);
		}
	},

	showLogin(): void {
		document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
		const authScreen = $('screenAuth');
		if (authScreen) authScreen.classList.add('active');
		const nav = $('mainNav');
		if (nav) nav.style.display = 'none';
	}
};

export default AuthUI;
(window as any).AuthUI = AuthUI;
