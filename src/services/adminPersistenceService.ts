import type { PartnerStore, PlanItem, UserProfile, UserRole } from '../types';
import { getServerAuthHeaders } from './authService';

export interface PartnersListApiResponse {
  ok: boolean;
  partners?: PartnerStore[];
  error?: string;
}

export interface PartnerVerifyApiResponse {
  ok: boolean;
  id?: string;
  verificado?: boolean;
  updated_at?: string;
  error?: string;
}

export interface AdminUsersListApiResponse {
  ok: boolean;
  users?: UserProfile[];
  error?: string;
}

export interface AdminUserUpdateApiResponse {
  ok: boolean;
  id?: string;
  user?: UserProfile | null;
  supabaseSynced?: boolean;
  error?: string;
}

export interface PlansListApiResponse {
  ok: boolean;
  plans?: PlanItem[];
  vipUserIds?: string[];
  error?: string;
}

export interface AdminPlanUpdateApiResponse {
  ok: boolean;
  plan?: PlanItem;
  plans?: PlanItem[];
  error?: string;
}

export interface AdminVipUpdateApiResponse {
  ok: boolean;
  userId?: string;
  vip?: boolean;
  vipUserIds?: string[];
  error?: string;
}

export async function fetchPublicPartnersApi(): Promise<PartnersListApiResponse> {
  try {
    const resp = await fetch('/api/partners', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<PartnersListApiResponse>;
    if (!resp.ok || !Array.isArray(data.partners)) {
      return {
        ok: false,
        error: data.error || 'Não foi possível carregar as revendas do servidor.',
      };
    }
    return {
      ok: true,
      partners: data.partners,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao carregar revendas.',
    };
  }
}

export async function fetchPlansAndVipApi(): Promise<PlansListApiResponse> {
  try {
    const resp = await fetch('/api/plans', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<PlansListApiResponse>;
    if (!resp.ok || !Array.isArray(data.plans)) {
      return {
        ok: false,
        error: data.error || 'Não foi possível carregar os planos do servidor.',
      };
    }
    return {
      ok: true,
      plans: data.plans,
      vipUserIds: Array.isArray(data.vipUserIds) ? data.vipUserIds : [],
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao carregar planos.',
    };
  }
}

export async function persistAdminPlanUpdateApi(
  planId: string,
  patch: Partial<Omit<PlanItem, 'id'>>
): Promise<AdminPlanUpdateApiResponse> {
  try {
    const resp = await fetch(`/api/admin/plans/${encodeURIComponent(planId)}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(patch),
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<AdminPlanUpdateApiResponse>;
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível salvar o plano no servidor.',
      };
    }
    return {
      ok: true,
      plan: data.plan,
      plans: data.plans,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao salvar plano.',
    };
  }
}

export async function persistUserVipStatusApi(
  userId: string,
  vip: boolean
): Promise<AdminVipUpdateApiResponse> {
  try {
    const resp = await fetch(`/api/admin/vip-users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify({ vip }),
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<AdminVipUpdateApiResponse>;
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível atualizar o selo VIP no servidor.',
      };
    }
    return {
      ok: true,
      userId: data.userId,
      vip: data.vip,
      vipUserIds: Array.isArray(data.vipUserIds) ? data.vipUserIds : [],
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao atualizar selo VIP.',
    };
  }
}

export async function persistPartnerVerificationApi(
  partnerId: string,
  verificado: boolean
): Promise<PartnerVerifyApiResponse> {
  try {
    const resp = await fetch(`/api/admin/partners/${encodeURIComponent(partnerId)}/verify`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify({ verificado }),
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<PartnerVerifyApiResponse>;
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível salvar a verificação da revenda no servidor.',
      };
    }
    return {
      ok: true,
      id: data.id,
      verificado: data.verificado,
      updated_at: data.updated_at,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao salvar verificação da revenda.',
    };
  }
}

export async function fetchAdminUsersApi(): Promise<AdminUsersListApiResponse> {
  try {
    const resp = await fetch('/api/admin/users', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        ...getServerAuthHeaders(),
      },
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<AdminUsersListApiResponse>;
    if (!resp.ok || !Array.isArray(data.users)) {
      return {
        ok: false,
        error: data.error || 'Não foi possível carregar os usuários do servidor.',
      };
    }
    return {
      ok: true,
      users: data.users,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao carregar usuários.',
    };
  }
}

export async function persistAdminUserUpdateApi(
  userId: string,
  patch: { role?: UserRole; ativo?: boolean }
): Promise<AdminUserUpdateApiResponse> {
  try {
    const resp = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(patch),
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<AdminUserUpdateApiResponse>;
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível salvar a atualização do usuário no servidor.',
      };
    }
    return {
      ok: true,
      id: data.id,
      user: data.user ?? null,
      supabaseSynced: Boolean(data.supabaseSynced),
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao atualizar usuário.',
    };
  }
}
