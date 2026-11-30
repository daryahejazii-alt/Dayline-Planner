import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;

// Strictly kept in memory only (never written to localStorage / sessionStorage)
let inMemoryGoogleAccessToken: string | null = null;
let inMemoryGoogleEmail: string | null = null;

export function isGoogleFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig?.apiKey && firebaseConfig?.authDomain && firebaseConfig?.projectId);
}

function ensureFirebaseAuth(): Auth {
  if (!isGoogleFirebaseConfigured()) {
    throw new Error('Google Sign-In is not configured.');
  }
  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!firebaseAuth) {
    firebaseAuth = getAuth(firebaseApp);
    onAuthStateChanged(firebaseAuth, (user) => {
      if (!user) {
        inMemoryGoogleAccessToken = null;
        inMemoryGoogleEmail = null;
      } else if (user.email) {
        inMemoryGoogleEmail = user.email;
      }
    });
  }
  return firebaseAuth;
}

export function getGoogleAccessToken(): string | null {
  return inMemoryGoogleAccessToken;
}

export function getGoogleConnectedEmail(): string | null {
  return inMemoryGoogleEmail;
}

export function clearInMemoryGoogleToken(): void {
  inMemoryGoogleAccessToken = null;
  inMemoryGoogleEmail = null;
}

export async function signInWithGooglePopup(includeCalendarScope = false): Promise<{
  accessToken: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}> {
  const auth = ensureFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/userinfo.email');
  provider.addScope('https://www.googleapis.com/auth/userinfo.profile');
  if (includeCalendarScope) {
    provider.addScope('https://www.googleapis.com/auth/calendar.events');
  }
  provider.setCustomParameters({
    prompt: includeCalendarScope ? 'consent select_account' : 'select_account',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken;
  if (!accessToken) {
    throw new Error('Google did not return an OAuth access token.');
  }

  inMemoryGoogleAccessToken = accessToken;
  inMemoryGoogleEmail = result.user?.email ?? null;

  return {
    accessToken,
    email: result.user?.email ?? null,
    displayName: result.user?.displayName ?? null,
    photoURL: result.user?.photoURL ?? null,
  };
}

export async function requestGoogleCalendarScope(): Promise<string> {
  const res = await signInWithGooglePopup(true);
  return res.accessToken;
}

export async function signOutFirebaseGoogle(): Promise<void> {
  clearInMemoryGoogleToken();
  if (!firebaseAuth) return;
  try {
    await signOut(firebaseAuth);
  } catch {
    // ignore signout error
  }
}
