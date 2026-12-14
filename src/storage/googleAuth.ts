import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.appdata'] as const;

export type User = any;

let cachedAccessToken: string | null = null;
let currentUser: User | null = null;
let authChangeListener: ((snapshot: GoogleAuthSnapshot) => void) | null = null;

export interface GoogleAuthSnapshot {
  user: User | null;
  accessToken: string | null;
  needsReconnect: boolean;
}

declare global {
  interface Window {
    google?: any;
  }
}

export function initGoogleAuth(
  onChange: (snapshot: GoogleAuthSnapshot) => void
): () => void {
  authChangeListener = onChange;
  onChange({ user: currentUser, accessToken: cachedAccessToken, needsReconnect: false });
  return () => {
    if (authChangeListener === onChange) {
      authChangeListener = null;
    }
  };
}

function notifyAuthChange(user: User | null, accessToken: string | null, needsReconnect = false) {
  currentUser = user;
  cachedAccessToken = accessToken;
  if (authChangeListener) {
    authChangeListener({ user, accessToken, needsReconnect });
  }
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  const clientId = firebaseConfig.oAuthClientId;
  if (!clientId) {
    throw new Error('Google OAuth Client ID is not configured.');
  }

  return new Promise((resolve, reject) => {
    const loadGis = () => {
      if (window.google?.accounts?.oauth2) {
        requestToken();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => requestToken();
      script.onerror = () => reject(new Error('Failed to load Google Identity Services.'));
      document.head.appendChild(script);
    };

    const requestToken = () => {
      try {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: SCOPES.join(' '),
          callback: async (response: any) => {
            if (response.error) {
              reject(new Error(response.error_description || response.error));
              return;
            }
            const accessToken = response.access_token;
            if (!accessToken) {
              reject(new Error('Failed to obtain Google access token.'));
              return;
            }
            try {
              const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              const profile = await res.json();
              const user: User = {
                uid: profile.sub || profile.email || 'google_user',
                email: profile.email || null,
                displayName: profile.name || null,
                photoURL: profile.picture || null,
              };
              cachedAccessToken = accessToken;
              notifyAuthChange(user, accessToken, false);
              resolve({ user, accessToken });
            } catch (err) {
              reject(err);
            }
          },
        });
        client.requestAccessToken({ prompt: 'consent' });
      } catch (err) {
        reject(err);
      }
    };

    loadGis();
  });
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function invalidateAccessToken(): void {
  cachedAccessToken = null;
  notifyAuthChange(currentUser, null, true);
}

export async function logoutGoogle(): Promise<void> {
  cachedAccessToken = null;
  currentUser = null;
  notifyAuthChange(null, null, false);
}
