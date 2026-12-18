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

const AUTH_SESSION_STORAGE_KEY = 'anchor_active_auth_session_v1';

let currentSession: ShellAuthSession | null = null;

function persistSession(session: ShellAuthSession | null): void {
  currentSession = session;
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

export function getActiveShellSession(): ShellAuthSession | null {
  if (currentSession) {
    if (currentSession.expiresAt > Date.now() + 30_000) {
      return currentSession;
    }
    persistSession(null);
    return null;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ShellAuthSession;
    if (
      parsed &&
      typeof parsed.accessToken === 'string' &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now() + 30_000
    ) {
      currentSession = parsed;
      return parsed;
    }
    window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch {
    // ignore malformed session
  }
  return null;
}

export async function signInWithShellProvider(
  provider: ShellAuthProvider,
  config: ShellOAuthConfig = {},
  timeoutMs = 25000
): Promise<ShellAuthSession> {
  if (provider === 'sandbox') {
    const sandboxSession: ShellAuthSession = {
      provider: 'sandbox',
      email: 'architect@workspace.local',
      displayName: 'Principal Architect (Local Workspace)',
      accessToken: 'sandbox-local-token',
      expiresAt: Date.now() + 30 * 24 * 3600 * 1000,
    };
    persistSession(sandboxSession);
    return sandboxSession;
  }

  if (provider === 'google') {
    const clientId = config.googleClientId?.trim();
    if (!clientId) {
      throw new Error('Google Client ID is not set in public config yet. Use Local Workspace or configure googleClientId.');
    }
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      throw new Error('Google Identity script has not loaded or was blocked by browser extensions.');
    }

    const scopes = (
      config.googleScopes ?? [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/drive.readonly',
      ]
    ).join(' ');

    const tokenData = await new Promise<{ accessToken: string; expiresIn: number }>(
      (resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('Google sign-in timed out or popup was closed.'));
          }
        }, timeoutMs);

        const client = oauth2.initTokenClient({
          client_id: clientId,
          scope: scopes,
          callback: (resp) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (resp.error || !resp.access_token) {
              reject(new Error(resp.error || 'Google OAuth did not return an access token.'));
              return;
            }
            resolve({
              accessToken: resp.access_token,
              expiresIn: resp.expires_in ?? 3599,
            });
          },
          error_callback: (err) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(new Error(err.message || err.type || 'Google OAuth popup blocked or closed.'));
          },
        });

        client.requestAccessToken({ prompt: '' });
      }
    );

    let email = 'architect@google';
    let displayName = 'Enterprise Architect';
    try {
      const profileResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.accessToken}` },
      });
      if (profileResp.ok) {
        const info = (await profileResp.json()) as { email?: string; name?: string };
        email = info.email || email;
        displayName = info.name || email;
      }
    } catch {
      // non-fatal profile fetch
    }

    const googleSession: ShellAuthSession = {
      provider: 'google',
      email,
      displayName,
      accessToken: tokenData.accessToken,
      expiresAt: Date.now() + tokenData.expiresIn * 1000,
    };
    persistSession(googleSession);
    return googleSession;
  }

  if (provider === 'microsoft') {
    if (!config.microsoftClientId?.trim()) {
      throw new Error('Microsoft Entra Client ID is not configured in public config yet.');
    }
    throw new Error('Microsoft MSAL redirect requires hosted Entra redirect URI registration.');
  }

  if (!config.appleClientId?.trim()) {
    throw new Error('Apple Services ID is not configured in public config yet.');
  }
  throw new Error('Apple Sign-In requires registered domain return URL.');
}

export function signOutShellSession(onWipe?: () => void): void {
  const token = currentSession?.accessToken;
  const isGoogle = currentSession?.provider === 'google';
  persistSession(null);
  if (onWipe) {
    onWipe();
  }
  if (isGoogle && token && typeof window !== 'undefined' && window.google?.accounts?.oauth2?.revoke) {
    window.google.accounts.oauth2.revoke(token, () => {});
  }
}
