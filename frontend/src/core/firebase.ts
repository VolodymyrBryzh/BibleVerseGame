import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
	getAuth,
	GoogleAuthProvider,
	onAuthStateChanged,
	User,
	setPersistence,
	indexedDBLocalPersistence,
} from 'firebase/auth';

const env = import.meta.env;

export const firebaseConfig: FirebaseOptions = {
	apiKey: env.VITE_FIREBASE_API_KEY,
	authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
	projectId: env.VITE_FIREBASE_PROJECT_ID,
	storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
	messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
	appId: env.VITE_FIREBASE_APP_ID,
	measurementId: env.VITE_FIREBASE_MEASUREMENT_ID,
};

const requiredFirebaseEnv: Array<[keyof FirebaseOptions, string]> = [
	['apiKey', 'VITE_FIREBASE_API_KEY'],
	['authDomain', 'VITE_FIREBASE_AUTH_DOMAIN'],
	['projectId', 'VITE_FIREBASE_PROJECT_ID'],
	['appId', 'VITE_FIREBASE_APP_ID'],
];

const missingFirebaseEnv = requiredFirebaseEnv
	.filter(([key]) => !firebaseConfig[key])
	.map(([, envName]) => envName);

if (missingFirebaseEnv.length > 0) {
	throw new Error(
		`Missing Firebase environment variables: ${missingFirebaseEnv.join(', ')}. ` +
		'Copy frontend/.env.example to frontend/.env and fill in the values.'
	);
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
setPersistence(auth, indexedDBLocalPersistence);
export const googleProvider = new GoogleAuthProvider();

export const onAuth = (callback: (user: User | null) => void) => {
	onAuthStateChanged(auth, callback);
};

export async function getAuthToken(forceRefresh = false): Promise<string | null> {
	const user = auth.currentUser;
	if (!user) return null;
	return user.getIdToken(forceRefresh);
}

/**
 * Builds the service worker URL with the public Firebase config passed as
 * query params, so the static SW file does not hardcode API keys.
 */
export function getMessagingServiceWorkerUrl(): string {
	const params = new URLSearchParams();
	const entries: Array<[string, string | undefined]> = [
		['apiKey', firebaseConfig.apiKey],
		['authDomain', firebaseConfig.authDomain],
		['projectId', firebaseConfig.projectId],
		['storageBucket', firebaseConfig.storageBucket],
		['messagingSenderId', firebaseConfig.messagingSenderId],
		['appId', firebaseConfig.appId],
	];
	for (const [key, value] of entries) {
		if (value) params.set(key, value);
	}
	return `/firebase-messaging-sw.js?${params.toString()}`;
}
