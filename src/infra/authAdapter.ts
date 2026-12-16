import type { AuthUser } from '../types/anchorProject';
import { clearVaultMemory, getVaultAccessToken, setVaultAccessToken } from './memoryStore';

/**
 * Gate 1 Authentication Adapter.
 * Uses Google Identity Services OAuth Token Client in the browser.
 * Wrapped behind a thin interface so existing auth adapters can be swapped in
 * without changing UI or engine code.
 */
declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: {
              access_token?: string;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (opts?: { prompt?: string }) => void;
          };
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export async function signInWithGoogle(
  clientId: string,
  scopes: string[]
): Promise<{ accessToken: string; user: AuthUser }> {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error(
      'Google Identity Services script is still loading or blocked by the browser. Refresh and try again.'
    );
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: scopes.join(' '),
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description ||
                response.error ||
                'Authorization was denied or cancelled.'
            )
          );
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'OAuth popup could not open.'));
      },
    });

    tokenClient.requestAccessToken({ prompt: 'consent' });
  });

  setVaultAccessToken(accessToken);

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!profileRes.ok) {
    clearVaultMemory();
    throw new Error(`Signed in, but could not verify user profile (HTTP ${profileRes.status}).`);
  }

  const profile = (await profileRes.json()) as {
    email: string;
    name?: string;
    picture?: string;
  };

  return {
    accessToken,
    user: {
      email: profile.email,
      name: profile.name || profile.email,
      picture: profile.picture,
    },
  };
}

export function signOutAndWipeVault(): void {
  const token = getVaultAccessToken();
  clearVaultMemory();
  if (token && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {
      // Ignore revoke failures during sign-out cleanup
    }
  }
}
