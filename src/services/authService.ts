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

export async function logoutAccountApi(authToken: string | null): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      ...(authToken ? { headers: { Authorization: `Bearer ${authToken}` } } : {}),
    });
  } catch {
    // Client logout must still clear local state when the server is unreachable.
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
