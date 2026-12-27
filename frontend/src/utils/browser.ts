/**
 * In-app browser detection for auth UX (Google OAuth blocks embedded WebViews).
 */
const IN_APP_BROWSER_PATTERNS: Array<[string, RegExp]> = [
	['Telegram', /Telegram|TelegramBot/i],
	['Instagram', /Instagram/i],
	['Facebook', /FBAN|FBAV|FB_IAB|Messenger/i],
	['Viber', /Viber/i],
	['TikTok', /TikTok|musical_ly|BytedanceWebview/i],
	['LINE', /Line\//i],
	['WeChat', /MicroMessenger/i],
	['Snapchat', /Snapchat/i],
	['LinkedIn', /LinkedInApp/i],
	['Twitter', /Twitter/i],
	['WhatsApp', /WhatsApp/i],
	['Google', /GSA\//i],
];

export function getInAppBrowserName(): string | null {
	if (typeof navigator === 'undefined') return null;
	const ua = navigator.userAgent || '';

	for (const [name, pattern] of IN_APP_BROWSER_PATTERNS) {
		if (pattern.test(ua)) return name;
	}

	// Generic Android WebView (e.g. custom in-app browsers).
	if (/Android/i.test(ua) && /; wv\)/i.test(ua)) return 'вбудований браузер';

	// Generic iOS WKWebView: no Safari/ token and not a standalone third-party browser.
	if (
		/iP(hone|ad|od)/i.test(ua) &&
		!/Safari\//i.test(ua) &&
		!/CriOS|FxiOS|EdgiOS/i.test(ua)
	) {
		return 'вбудований браузер';
	}

	return null;
}
