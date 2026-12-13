import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.appdata'] as const;

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;

function ensureAuth(): Auth {
  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!firebaseAuth) {
    firebaseAuth = getAuth(firebaseApp);
  }
  return firebaseAuth;
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent',
    include_granted_scopes: 'true',
  });
  return provider;
}

// Access token MUST remain in memory only (never localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export interface GoogleAuthSnapshot {
  user: User | null;
  accessToken: string | null;
  needsReconnect: boolean;
}

export function initGoogleAuth(
  onChange: (snapshot: GoogleAuthSnapshot) => void
): () => void {
  const auth = ensureAuth();
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      onChange({ user: null, accessToken: null, needsReconnect: false });
      return;
    }
    if (cachedAccessToken) {
      onChange({ user, accessToken: cachedAccessToken, needsReconnect: false });
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onChange({ user, accessToken: null, needsReconnect: true });
    }
  });
}

async function verifyGrantedDriveScope(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) return true; // Let actual Drive API call decide if tokeninfo fails transiently
    const info = (await res.json()) as { scope?: string };
    const granted = (info.scope || '').split(/\s+/);
    return granted.includes('https://www.googleapis.com/auth/drive.appdata');
  } catch {
    return true;
  }
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  const auth = ensureAuth();
  const provider = createGoogleProvider();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive permission was not granted. Please try signing in again.');
    }
    const hasScope = await verifyGrantedDriveScope(credential.accessToken);
    if (!hasScope) {
      cachedAccessToken = null;
      throw new Error(
        'Google Drive permission was not granted on the consent screen. Click Reconnect Google Drive and make sure the Google Drive app data checkbox is checked.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function invalidateAccessToken(): void {
  cachedAccessToken = null;
}

export async function logoutGoogle(): Promise<void> {
  const auth = ensureAuth();
  cachedAccessToken = null;
  await signOut(auth);
}
