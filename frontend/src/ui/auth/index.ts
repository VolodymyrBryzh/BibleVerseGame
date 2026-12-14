import {
	signInWithPopup,
	signInWithRedirect,
	getRedirectResult,
	signInAnonymously,
	signOut,
	linkWithPopup,
} from 'firebase/auth';
import { auth, googleProvider, onAuth } from '../../core/firebase';
googleProvider.setCustomParameters({ prompt: 'select_account' });
import VersesDB from '../../core/database';
import Stats from '../../core/stats';
import UI from '../ui';
import Manage from '../manage/index';
import Splash from './splash';
import { $, escapeHtml } from '../../utils/helpers';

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

	_handleRedirectResult(): void {
		getRedirectResult(auth).then((result) => {
			if (result?.user) {
				console.log('Logged in via redirect:', result.user.email);
			}
		}).catch(e => {
			console.error('Redirect result error:', e.code, e.message);
		});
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
		try {
			if (auth.currentUser && auth.currentUser.isAnonymous) {
				const linked = await linkWithPopup(auth.currentUser, googleProvider);
				this.updateProfileUI(linked.user);
				return;
			}
			await signInWithPopup(auth, googleProvider);
		} catch (error: any) {
			console.error('Login error:', error?.code, error?.message);
			if (error?.code === 'auth/credential-already-in-use' || error?.code === 'auth/email-already-in-use') {
				try {
					await signInWithPopup(auth, googleProvider);
					return;
				} catch (fallbackErr: any) {
					alert('Помилка входу: ' + (fallbackErr?.message || 'Спробуйте ще раз.'));
					return;
				}
			}
			if (error?.code === 'auth/popup-blocked' || error?.code === 'auth/cancelled-popup-request' || error?.code === 'auth/popup-closed-by-user') {
				try {
					await signInWithRedirect(auth, googleProvider);
				} catch (redirectError: any) {
					console.error('Redirect failed', redirectError);
					alert('Помилка редиректу: ' + (redirectError?.message || 'невідома помилка'));
				}
			} else if (error?.code === 'auth/unauthorized-domain') {
				alert('Помилка: цей домен не авторизований у Firebase.');
			} else {
				alert('Помилка входу: ' + (error?.message || 'Спробуйте ще раз.'));
			}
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
