import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';

const DEFAULT_FIREBASE_DB_URL = 'https://dots-and-boxes-2fcf8-default-rtdb.firebaseio.com';

let cachedUid: string | null = null;
let authPromise: Promise<string | null> | null = null;

/**
 * Silent zero-login Firebase Anonymous Auth helper.
 * - Gives each browser a cryptographically verified `auth.uid` for strict RTDB ownership rules.
 * - Gracefully returns `null` (with zero errors) if offline or if Anonymous Auth isn't enabled in Firebase Console yet.
 */
export function ensureAnonymousAuth(): Promise<string | null> {
  if (cachedUid) return Promise.resolve(cachedUid);
  if (authPromise) return authPromise;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.resolve(null);

  authPromise = (async () => {
    try {
      const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim();
      // Firebase Auth SDK requires an API key; skip silently when running RTDB-only mode without VITE_FIREBASE_API_KEY
      if (!apiKey) return null;
      const databaseURL = import.meta.env.VITE_FIREBASE_DB_URL || DEFAULT_FIREBASE_DB_URL;
      const app: FirebaseApp =
        getApps().length > 0 ? getApps()[0] : initializeApp({ apiKey, databaseURL });
      const { getAuth, signInAnonymously } = await import('firebase/auth');
      const auth = getAuth(app);
      if (auth.currentUser?.uid) {
        cachedUid = auth.currentUser.uid;
        return cachedUid;
      }
      const cred = await signInAnonymously(auth);
      cachedUid = cred.user?.uid ?? null;
      return cachedUid;
    } catch {
      return null;
    }
  })();

  return authPromise;
}

export function getCachedAuthUid(): string | null {
  return cachedUid;
}
