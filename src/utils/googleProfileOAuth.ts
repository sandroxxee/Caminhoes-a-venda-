import crypto from 'node:crypto';

export type GoogleProfileOAuthMode = 'link' | 'login';

export interface PendingGoogleOAuthState {
  nonceHash: string;
  mode: GoogleProfileOAuthMode;
  userId?: string;
  appOrigin: string;
  expiresAt: number;
}

export interface GoogleUserInfo {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export const GOOGLE_OAUTH_NONCE_COOKIE = 'cv_google_oauth_nonce';
const MAX_PENDING_STATES = 1000;
const STATE_TTL_MS = 10 * 60 * 1000;

const globalScope = globalThis as typeof globalThis & {
  __cvGoogleProfileOAuthStates?: Map<string, PendingGoogleOAuthState>;
};

function getPendingStatesMap(): Map<string, PendingGoogleOAuthState> {
  if (!globalScope.__cvGoogleProfileOAuthStates) {
    globalScope.__cvGoogleProfileOAuthStates = new Map<string, PendingGoogleOAuthState>();
  }
  return globalScope.__cvGoogleProfileOAuthStates;
}

function pruneExpiredStates(map: Map<string, PendingGoogleOAuthState>, now = Date.now()): void {
  for (const [key, value] of map.entries()) {
    if (value.expiresAt <= now) {
      map.delete(key);
    }
  }
  while (map.size >= MAX_PENDING_STATES) {
    const oldestKey = map.keys().next().value;
    if (!oldestKey) break;
    map.delete(oldestKey);
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createGoogleOAuthState(params: {
  mode: GoogleProfileOAuthMode;
  userId?: string;
  appOrigin: string;
  now?: number;
}): { state: string; nonce: string; maxAgeSec: number } {
  const now = params.now ?? Date.now();
  const map = getPendingStatesMap();
  pruneExpiredStates(map, now);

  const state = crypto.randomBytes(24).toString('base64url');
  const nonce = crypto.randomBytes(24).toString('base64url');
  map.set(state, {
    nonceHash: sha256Hex(nonce),
    mode: params.mode,
    userId: params.userId,
    appOrigin: params.appOrigin,
    expiresAt: now + STATE_TTL_MS,
  });

  return {
    state,
    nonce,
    maxAgeSec: Math.floor(STATE_TTL_MS / 1000),
  };
}

export function consumeGoogleOAuthState(
  state: string | undefined | null,
  nonceCookie: string | undefined | null,
  now = Date.now()
): PendingGoogleOAuthState | null {
  if (!state || !nonceCookie) return null;
  const map = getPendingStatesMap();
  const entry = map.get(state);
  if (!entry) return null;
  // Single-use token: remove immediately regardless of verification result
  map.delete(state);
  if (entry.expiresAt <= now) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const providedBuf = Buffer.from(sha256Hex(nonceCookie), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

  return entry;
}

export function resetGoogleOAuthStatesForTest(): void {
  getPendingStatesMap().clear();
}

export function getGoogleProfileCallbackUrl(appUrl: string): string {
  const base = appUrl.replace(/\/+$/, '');
  return `${base}/auth/profile-google/callback`;
}

export function buildGoogleProfileAuthUrl(params: {
  clientId: string;
  callbackUrl: string;
  state: string;
  loginHint?: string;
}): string {
  const query = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.callbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    state: params.state,
    prompt: 'select_account',
  });
  if (params.loginHint && params.loginHint.includes('@')) {
    query.set('login_hint', params.loginHint);
  }
  return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`;
}

export async function exchangeGoogleProfileCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
}): Promise<{ ok: true; userInfo: GoogleUserInfo } | { ok: false; error: string }> {
  try {
    const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: params.clientId,
        client_secret: params.clientSecret,
        redirect_uri: params.callbackUrl,
        grant_type: 'authorization_code',
      }).toString(),
    });
    const tokenJson = (await tokenResp.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenResp.ok || !tokenJson.access_token) {
      return {
        ok: false,
        error: tokenJson.error_description || tokenJson.error || 'Falha ao validar autorização com o Google.',
      };
    }

    const userResp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const userJson = (await userResp.json().catch(() => ({}))) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    if (!userResp.ok || !userJson.sub || !userJson.email) {
      return { ok: false, error: 'O Google não retornou os dados básicos da conta.' };
    }
    if (userJson.email_verified === false) {
      return { ok: false, error: 'A conta Google selecionada não possui e-mail verificado.' };
    }
    return {
      ok: true,
      userInfo: {
        sub: String(userJson.sub),
        email: String(userJson.email).trim().toLowerCase(),
        emailVerified: true,
        name: typeof userJson.name === 'string' ? userJson.name.trim() : undefined,
        picture: typeof userJson.picture === 'string' ? userJson.picture.trim() : undefined,
      },
    };
  } catch {
    return { ok: false, error: 'Erro de rede ao comunicar com os servidores do Google.' };
  }
}

export function escapeHtmlText(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderGoogleOAuthCallbackHtml(params: {
  ok: boolean;
  mode: GoogleProfileOAuthMode;
  message: string;
}): string {
  const safePayload = JSON.stringify({
    type: 'cv:google-profile-oauth',
    ok: params.ok,
    mode: params.mode,
    message: params.message,
  }).replace(/</g, '\\u003c');

  const safeTitle = params.ok ? 'Conta Google conectada!' : 'Não foi possível conectar com o Google';
  const safeMsg = escapeHtmlText(params.message);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtmlText(safeTitle)} — Caminhões à Venda</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #040a18; color: #f8fafc; margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 400px; width: 100%; background: #09132b; border: 1px solid rgba(56,189,248,.28); border-radius: 18px; padding: 24px; text-align: center; }
    h1 { font-size: 18px; margin: 0 0 8px; color: ${params.ok ? '#4ade80' : '#fca5a5'}; }
    p { font-size: 13px; line-height: 1.5; color: #cbd5e1; margin: 0 0 18px; }
    button { background: #1d4ed8; color: #fff; border: 0; border-radius: 10px; padding: 10px 16px; font-weight: 700; font-size: 13px; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtmlText(safeTitle)}</h1>
    <p>${safeMsg}</p>
    <button type="button" onclick="window.close()">Fechar janela</button>
  </div>
  <script>
    (function () {
      var payload = ${safePayload};
      try {
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, window.location.origin);
        }
      } catch (e) {}
      setTimeout(function () { window.close(); }, ${params.ok ? 450 : 2500});
    })();
  </script>
</body>
</html>`;
}
