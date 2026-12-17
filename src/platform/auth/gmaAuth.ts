export type ShellAuthProvider = 'google' | 'microsoft' | 'apple' | 'sandbox';

export interface ShellAuthSession {
  provider: ShellAuthProvider;
  email: string;
  displayName: string;
  accessToken: string;
  expiresAt: number;
}

export interface ShellOAuthConfig {
  googleClientId?: string;
  microsoftClientId?: string;
  appleClientId?: string;
  googleScopes?: string[];
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; expires_in?: number; error?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke?: (token: string, done: () => void) => void;
        };
      };
    };
  }
}

let currentSession: ShellAuthSession | null = null;

export function getActiveShellSession(): ShellAuthSession | null {
  return currentSession;
}

export async function signInWithShellProvider(
  provider: ShellAuthProvider,
  config: ShellOAuthConfig = {},
  timeoutMs = 25000
): Promise<ShellAuthSession> {
  if (provider === 'sandbox') {
    currentSession = {
      provider: 'sandbox',
      email: 'architect@sandbox.local',
      displayName: 'Principal Architect (Gate 3 Sandbox)',
      accessToken: 'sandbox-local-token',
      expiresAt: Date.now() + 3600 * 1000,
    };
    return currentSession;
  }

  if (provider === 'google') {
    const clientId = config.googleClientId?.trim();
    if (!clientId) {
      throw new Error('Google Client ID is not set in public config yet. Use Sandbox or configure googleClientId.');
    }
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      throw new Error('Google Identity script has not loaded or was blocked by browser extensions.');
    }

    const scopes = (
      config.googleScopes ?? [
        'openid',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
        'https://www.googleapis.com/auth/drive',
      ]
    ).join(' ');

    const tokenData = await new Promise<{ accessToken: string; expiresIn: number }>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(
          new Error('Sign-in popup timed out before returning. Check pop-up blockers or open in a fresh tab.')
        );
      }, timeoutMs);

      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: scopes,
        callback: (resp) => {
          window.clearTimeout(timer);
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error ?? 'Google OAuth did not return an access token.'));
            return;
          }
          resolve({
            accessToken: resp.access_token,
            expiresIn: resp.expires_in ?? 3600,
          });
        },
        error_callback: (err) => {
          window.clearTimeout(timer);
          reject(new Error(err.message ?? err.type ?? 'Google OAuth popup closed or blocked.'));
        },
      });

      client.requestAccessToken({ prompt: 'select_account' });
    });

    const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.accessToken}` },
    });
    if (!profileResp.ok) {
      throw new Error(`Failed to verify Google user profile (${profileResp.status}).`);
    }
    const profile = (await profileResp.json()) as { email?: string; name?: string };
    currentSession = {
      provider: 'google',
      email: profile.email ?? 'authorized@google',
      displayName: profile.name ?? profile.email ?? 'Authorized Google User',
      accessToken: tokenData.accessToken,
      expiresAt: Date.now() + tokenData.expiresIn * 1000,
    };
    return currentSession;
  }

  if (provider === 'microsoft') {
    if (!config.microsoftClientId?.trim()) {
      throw new Error('Microsoft Entra Client ID not configured in public config yet.');
    }
    throw new Error('Microsoft PKCE OAuth redirect requires a registered HTTPS Entra redirect URI.');
  }

  if (!config.appleClientId?.trim()) {
    throw new Error('Apple Services ID not configured in public config yet.');
  }
  throw new Error('Apple Sign-In requires a verified Apple Services ID domain.');
}

export function signOutShellSession(onWipe?: () => void): void {
  const token = currentSession?.accessToken;
  const isGoogle = currentSession?.provider === 'google';
  currentSession = null;
  if (onWipe) {
    onWipe();
  }
  if (isGoogle && token && window.google?.accounts?.oauth2?.revoke) {
    window.google.accounts.oauth2.revoke(token, () => {});
  }
}
