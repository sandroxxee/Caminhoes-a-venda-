import type { UserProfile, UserRole } from '../types';
import type { ProfileSocialUpdateInput, RegistrationPayloadInput } from '../utils/accessControl';

export interface AuthApiResponse {
  user?: UserProfile;
  token?: string;
  supabaseSynced?: boolean;
  supabaseMessage?: string;
  error?: string;
}

let serverAuthToken: string | null = null;

export function setServerAuthToken(token: string | null): void {
  serverAuthToken = token;
}

export function hasServerAuthToken(): boolean {
  return Boolean(serverAuthToken);
}

export function getServerAuthHeaders(): Record<string, string> {
  return serverAuthToken ? { Authorization: `Bearer ${serverAuthToken}` } : {};
}

export async function requestDevSessionApi(role: UserRole): Promise<AuthApiResponse> {
  if (!import.meta.env.DEV) {
    return { error: 'Sessão de demonstração indisponível em produção.' };
  }
  try {
    const resp = await fetch('/api/auth/dev-session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    const data = (await resp.json().catch(() => ({}))) as AuthApiResponse;
    if (!resp.ok) {
      return { error: data.error || 'Não foi possível iniciar sessão de teste no servidor.' };
    }
    return data;
  } catch {
    return { error: 'Erro de conexão ao autenticar sessão de teste.' };
  }
}

export async function restoreSessionApi(): Promise<{
  authenticated: boolean;
  user?: UserProfile | null;
  token?: string;
}> {
  try {
    const resp = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!resp.ok) return { authenticated: false, user: null };
    const data = (await resp.json().catch(() => ({}))) as {
      authenticated?: boolean;
      user?: UserProfile | null;
      token?: string;
    };
    if (data.authenticated && data.user && data.token) {
      return { authenticated: true, user: data.user, token: data.token };
    }
    return { authenticated: false, user: null };
  } catch {
    return { authenticated: false, user: null };
  }
}

export async function registerAccountApi(
  payload: RegistrationPayloadInput
): Promise<AuthApiResponse> {
  try {
    const resp = await fetch('/api/auth/register', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as AuthApiResponse;
    if (!resp.ok) {
      return { error: data.error || 'Não foi possível concluir o cadastro.' };
    }
    return data;
  } catch {
    return { error: 'Erro de conexão com o servidor ao criar conta.' };
  }
}

export async function loginAccountApi(email: string, senha: string): Promise<AuthApiResponse> {
  try {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha }),
    });
    const data = (await resp.json().catch(() => ({}))) as AuthApiResponse;
    if (!resp.ok) {
      return { error: data.error || 'E-mail ou senha incorretos.' };
    }
    return data;
  } catch {
    return { error: 'Erro de conexão ao autenticar.' };
  }
}

export async function logoutAccountApi(authToken: string | null): Promise<boolean> {
  try {
    const resp = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      ...(authToken ? { headers: { Authorization: `Bearer ${authToken}` } } : {}),
    });
    return resp.ok;
  } catch {
    // Client logout must still clear local state when the server is unreachable.
    return false;
  }
}

export async function updateMyProfileApi(
  payload: ProfileSocialUpdateInput,
  authToken: string | null
): Promise<AuthApiResponse> {
  if (!authToken) {
    return { error: 'Token de sessão indisponível.' };
  }
  try {
    const resp = await fetch('/api/profile/me', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as AuthApiResponse;
    if (!resp.ok) {
      return { error: data.error || 'Não foi possível atualizar o perfil.' };
    }
    return data;
  } catch {
    return { error: 'Erro de conexão ao salvar perfil.' };
  }
}

export interface AvatarUploadApiResponse extends AuthApiResponse {
  ok?: boolean;
  avatarUrl?: string | null;
  storage?: 'supabase' | 'server-local' | 'google' | 'removed';
}

export async function uploadProfileAvatarApi(
  payload: { imageDataUrl?: string; useGoogleAvatar?: boolean; remove?: boolean },
  authToken: string | null
): Promise<AvatarUploadApiResponse> {
  if (!authToken) {
    return { error: 'Faça login para atualizar sua foto de perfil.' };
  }
  try {
    const resp = await fetch('/api/profile/avatar', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as AvatarUploadApiResponse;
    if (!resp.ok) {
      return { error: data.error || 'Não foi possível atualizar a foto de perfil.' };
    }
    return data;
  } catch {
    return { error: 'Erro de conexão ao enviar foto de perfil.' };
  }
}

export interface GoogleProfileStatusResponse {
  configured: boolean;
  callbackUrl: string;
  linkedEmail: string | null;
  linkedAt: string | null;
  hasGoogleAvatar: boolean;
  googleAvatarUrl?: string | null;
  error?: string;
}

export async function getGoogleProfileStatusApi(
  authToken: string | null
): Promise<GoogleProfileStatusResponse> {
  try {
    const resp = await fetch('/api/profile/google/status', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<GoogleProfileStatusResponse>;
    return {
      configured: Boolean(data.configured),
      callbackUrl: data.callbackUrl || '',
      linkedEmail: data.linkedEmail || null,
      linkedAt: data.linkedAt || null,
      hasGoogleAvatar: Boolean(data.hasGoogleAvatar),
      googleAvatarUrl: data.googleAvatarUrl || null,
      ...(resp.ok ? {} : { error: data.error || 'Não foi possível verificar integração Google.' }),
    };
  } catch {
    return {
      configured: false,
      callbackUrl: '',
      linkedEmail: null,
      linkedAt: null,
      hasGoogleAvatar: false,
      error: 'Erro ao consultar status da integração Google.',
    };
  }
}

export interface GoogleProfileOAuthUrlResponse {
  url?: string;
  callbackUrl?: string;
  needsSetup?: boolean;
  requiredSecrets?: string[];
  error?: string;
}

export async function getGoogleProfileOAuthUrlApi(
  mode: 'link' | 'login',
  authToken?: string | null
): Promise<GoogleProfileOAuthUrlResponse> {
  try {
    const resp = await fetch(`/api/profile/google/oauth/url?mode=${encodeURIComponent(mode)}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    });
    const data = (await resp.json().catch(() => ({}))) as GoogleProfileOAuthUrlResponse;
    if (!resp.ok) {
      return {
        error: data.error || 'Não foi possível iniciar o vínculo com o Google.',
        needsSetup: data.needsSetup,
        callbackUrl: data.callbackUrl,
        requiredSecrets: data.requiredSecrets,
      };
    }
    return data;
  } catch {
    return { error: 'Erro de conexão ao iniciar autenticação Google.' };
  }
}

export async function unlinkGoogleAccountApi(
  authToken: string | null
): Promise<AuthApiResponse> {
  if (!authToken) {
    return { error: 'Faça login para desvincular a conta Google.' };
  }
  try {
    const resp = await fetch('/api/profile/google/unlink', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({}),
    });
    const data = (await resp.json().catch(() => ({}))) as AuthApiResponse;
    if (!resp.ok) {
      return { error: data.error || 'Não foi possível desvincular a conta Google.' };
    }
    return data;
  } catch {
    return { error: 'Erro de conexão ao desvincular conta Google.' };
  }
}
