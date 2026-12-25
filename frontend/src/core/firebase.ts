import { initializeApp } from 'firebase/app';
import {
	getAuth,
	GoogleAuthProvider,
	onAuthStateChanged,
	User,
	setPersistence,
	indexedDBLocalPersistence,
} from 'firebase/auth';

const firebaseConfig = {
	apiKey: "AIzaSyBmBLtbarrkDb7DyP2cEey1xfc6-Rh8XQk",
	authDomain: "bible-verse-game-seven.firebaseapp.com",
	projectId: "bible-verse-game-seven",
	storageBucket: "bible-verse-game-seven.firebasestorage.app",
	messagingSenderId: "881993495113",
	appId: "1:881993495113:web:20b5adb36e103dfa37c598",
	measurementId: "G-Q0T8XB7D78"
};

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
