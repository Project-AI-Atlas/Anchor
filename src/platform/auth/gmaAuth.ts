export type ShellAuthProvider = 'google' | 'microsoft' | 'apple' | 'sandbox';

export interface ShellAuthSession {
  provider: ShellAuthProvider;
  email: string;
  displayName: string;
  accessToken: string;
  expiresAt: number;
  /** True only after Google Drive scopes are granted (Stage 2 lazy elevation) */
  driveAuthorized?: boolean;
  driveExpiresAt?: number;
}

export interface ShellOAuthConfig {
  googleClientId?: string;
  microsoftClientId?: string;
  appleClientId?: string;
  googleScopes?: string[];
  /** Stage 1 default: false -> requests only openid/email/profile (zero unverified-app warning!) */
  requestDriveImmediately?: boolean;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            hint?: string;
            include_granted_scopes?: boolean;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              scope?: string;
              error?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke?: (token: string, done: () => void) => void;
        };
      };
    };
  }
}

const AUTH_SESSION_STORAGE_KEY = 'anchor_active_auth_session_v1';
const LAST_GOOGLE_EMAIL_KEY = 'anchor_last_google_email_v1';

const IDENTITY_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

const DEFAULT_DRIVE_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
];

let currentSession: ShellAuthSession | null = null;

function readSavedGoogleHint(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage.getItem(LAST_GOOGLE_EMAIL_KEY)?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function saveGoogleHint(email: string): void {
  if (typeof window === 'undefined' || !email || email.endsWith('.local')) return;
  try {
    window.localStorage.setItem(LAST_GOOGLE_EMAIL_KEY, email.trim());
  } catch {
    // ignore storage limits
  }
}

function persistSession(session: ShellAuthSession | null): void {
  currentSession = session;
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
      if (session.provider === 'google' && session.email && session.email.includes('@')) {
        saveGoogleHint(session.email);
      }
    } else {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

export function hasValidDriveAccess(session: ShellAuthSession | null): boolean {
  if (!session || session.provider !== 'google') return false;
  if (!session.driveAuthorized) return false;
  const exp = session.driveExpiresAt ?? session.expiresAt;
  return Boolean(session.accessToken) && exp > Date.now() + 30_000;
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

async function requestGoogleToken(params: {
  clientId: string;
  scopes: string[];
  hint?: string;
  prompt?: string;
  timeoutMs: number;
}): Promise<{ accessToken: string; expiresIn: number; grantedScope: string }> {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity script has not loaded or was blocked by browser extensions.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Google sign-in timed out or popup was closed.'));
      }
    }, params.timeoutMs);

    const client = oauth2.initTokenClient({
      client_id: params.clientId,
      scope: params.scopes.join(' '),
      hint: params.hint,
      include_granted_scopes: true,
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
          grantedScope: resp.scope || '',
        });
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error(err.message || err.type || 'Google OAuth popup blocked or closed.'));
      },
    });

    client.requestAccessToken({
      prompt: params.prompt ?? '',
      hint: params.hint,
    });
  });
}

/**
 * Two-Stage Lazy Google Sign-In (Wave 1 Fix):
 * Stage 1 requests ONLY non-sensitive identity scopes (`openid email profile`) so users
 * land straight on Anchor's main screen in 1 tap with ZERO "App isn't verified" multi-click gauntlet.
 * Stage 2 (`ensureGoogleDriveAccess`) elevates lazily on Drive sync with `{ prompt: '', hint }`.
 */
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
      driveAuthorized: false,
    };
    persistSession(sandboxSession);
    return sandboxSession;
  }

  if (provider === 'google') {
    const clientId = config.googleClientId?.trim();
    if (!clientId) {
      throw new Error(
        'Google Client ID is not set in public config yet. Use Local Workspace or configure googleClientId.'
      );
    }

    const savedHint = readSavedGoogleHint();
    const scopes = config.requestDriveImmediately
      ? config.googleScopes && config.googleScopes.length > 0
        ? config.googleScopes
        : DEFAULT_DRIVE_SCOPES
      : IDENTITY_SCOPES;

    const tokenData = await requestGoogleToken({
      clientId,
      scopes,
      hint: savedHint,
      prompt: '',
      timeoutMs,
    });

    let email = savedHint || 'architect@google';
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

    const grantedDrive =
      config.requestDriveImmediately ||
      tokenData.grantedScope.indexOf('/auth/drive') >= 0;
    const now = Date.now();
    const tokenExp = now + tokenData.expiresIn * 1000;
    const googleSession: ShellAuthSession = {
      provider: 'google',
      email,
      displayName,
      accessToken: tokenData.accessToken,
      expiresAt: Math.max(tokenExp, now + 12 * 3600 * 1000),
      driveAuthorized: grantedDrive,
      driveExpiresAt: grantedDrive ? tokenExp : undefined,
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

export async function ensureGoogleDriveAccess(
  config: ShellOAuthConfig,
  existingSession: ShellAuthSession | null,
  timeoutMs = 25000
): Promise<ShellAuthSession> {
  if (!existingSession || existingSession.provider !== 'google') {
    throw new Error('Sign in with Google first to connect Google Drive.');
  }
  if (hasValidDriveAccess(existingSession)) {
    return existingSession;
  }
  const clientId = config.googleClientId?.trim();
  if (!clientId) {
    throw new Error('Google Client ID is missing in public/anchor-config.json.');
  }

  const driveScopes =
    config.googleScopes && config.googleScopes.length > 0
      ? config.googleScopes
      : DEFAULT_DRIVE_SCOPES;

  const hint = existingSession.email || readSavedGoogleHint();
  const tokenData = await requestGoogleToken({
    clientId,
    scopes: driveScopes,
    hint,
    prompt: '',
    timeoutMs,
  });

  const tokenExp = Date.now() + tokenData.expiresIn * 1000;
  const elevated: ShellAuthSession = {
    ...existingSession,
    accessToken: tokenData.accessToken,
    expiresAt: Math.max(existingSession.expiresAt, tokenExp),
    driveAuthorized: true,
    driveExpiresAt: tokenExp,
  };
  persistSession(elevated);
  return elevated;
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
