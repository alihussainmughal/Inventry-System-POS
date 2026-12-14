import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
export const emulatorMode = process.env.NEXT_PUBLIC_USE_EMULATORS === 'true';
export const configured =
  emulatorMode ||
  Boolean(process.env.NEXT_PUBLIC_FIREBASE_API_KEY && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
let client: { auth: Auth; db: Firestore } | undefined;
export function getClient() {
  if (client) return client;
  if (!configured)
    throw new Error(
      'Firebase is not configured. Copy .env.example to .env.local and follow README.md.',
    );
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'demo-key',
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'demo-shop-pos.firebaseapp.com',
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'demo-shop-pos',
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || 'demo-app',
    });
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache:
      typeof window === 'undefined'
        ? memoryLocalCache()
        : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (emulatorMode) {
    const proxy = process.env.NEXT_PUBLIC_EMULATOR_PROXY === 'true';
    if (proxy && typeof window !== 'undefined') {
      const port = Number(
        window.location.port || (window.location.protocol === 'https:' ? 443 : 80),
      );
      connectAuthEmulator(auth, window.location.origin, { disableWarnings: true });
      connectFirestoreEmulator(db, window.location.hostname, port);
    } else {
      const host = process.env.NEXT_PUBLIC_EMULATOR_HOST || '127.0.0.1';
      connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(db, host, 8080);
    }
  }
  client = { auth, db };
  return client;
}
