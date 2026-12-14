import type {
  ListingReportItem,
  ListingReportReason,
  ListingReportStatus,
  PartnerStore,
  PlanItem,
  ServerAuditEntry,
  UserProfile,
  UserRole,
} from '../types';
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
  partner?: PartnerStore | null;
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

export interface AdminUserPlanUpdateApiResponse {
  ok: boolean;
  userId?: string;
  planOverride?: {
    plano_id: 'plano-gratis' | 'plano-destaque' | 'plano-revenda';
    plano_status: 'ativo' | 'inativo';
    plano_expira_em?: string;
    updated_at: string;
  };
  vipUserIds?: string[];
  user?: UserProfile | null;
  error?: string;
}

export async function persistAdminUserPlanApi(
  userId: string,
  payload: {
    plano_id: 'plano-gratis' | 'plano-destaque' | 'plano-revenda';
    plano_status?: 'ativo' | 'inativo';
    plano_expira_em?: string;
  }
): Promise<AdminUserPlanUpdateApiResponse> {
  try {
    const resp = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/plan`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<AdminUserPlanUpdateApiResponse>;
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível atualizar o plano desta conta.',
      };
    }
    return {
      ok: true,
      userId: data.userId || userId,
      planOverride: data.planOverride,
      vipUserIds: Array.isArray(data.vipUserIds) ? data.vipUserIds : undefined,
      user: data.user ?? null,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao atualizar o plano do usuário.',
    };
  }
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
      partner: data.partner ?? null,
      supabaseSynced: Boolean(data.supabaseSynced),
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao atualizar usuário.',
    };
  }
}

export interface AdminAuditLogsApiResponse {
  ok: boolean;
  logs?: ServerAuditEntry[];
  storage?: string;
  storagePath?: string;
  error?: string;
}

export async function fetchAdminAuditLogsApi(filters?: {
  acao?: string;
  q?: string;
  limit?: number;
}): Promise<AdminAuditLogsApiResponse> {
  try {
    const params = new URLSearchParams();
    if (filters?.acao && filters.acao !== 'TODAS') params.set('acao', filters.acao);
    if (filters?.q?.trim()) params.set('q', filters.q.trim());
    if (filters?.limit) params.set('limit', String(filters.limit));
    const qs = params.toString();
    const resp = await fetch(`/api/admin/audit-logs${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        ...getServerAuthHeaders(),
      },
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<AdminAuditLogsApiResponse>;
    if (!resp.ok || !Array.isArray(data.logs)) {
      return {
        ok: false,
        error: data.error || 'Não foi possível carregar os logs de auditoria do servidor.',
      };
    }
    return {
      ok: true,
      logs: data.logs,
      storage: data.storage,
      storagePath: data.storagePath,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao carregar trilha de auditoria.',
    };
  }
}

export interface ListingMetricsSummaryApiData {
  period: '7d' | '30d' | 'all';
  scope: 'portal' | 'owner';
  totalDetailViews: number;
  totalWhatsappClicks: number;
  whatsappClickRate: number;
  partnerLeadsCount: number;
  reportedSoldCount: number;
  byTruck: Array<{
    truck_id: string;
    detail_views: number;
    whatsapp_clicks: number;
  }>;
  storage: string;
}

export async function postListingMetricEventApi(
  truckId: string,
  eventType: 'detail_view' | 'whatsapp_click'
): Promise<{ ok: boolean; recorded?: boolean; deduplicated?: boolean }> {
  try {
    const resp = await fetch('/api/metrics/listing-event', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify({ truckId, eventType }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      recorded?: boolean;
      deduplicated?: boolean;
    };
    return {
      ok: Boolean(resp.ok && data.ok),
      recorded: Boolean(data.recorded),
      deduplicated: Boolean(data.deduplicated),
    };
  } catch {
    return { ok: false };
  }
}

export async function fetchListingMetricsSummaryApi(
  period: '7d' | '30d' | 'all' = '30d'
): Promise<{ ok: boolean; summary?: ListingMetricsSummaryApiData; error?: string }> {
  try {
    const resp = await fetch(`/api/metrics/summary?period=${encodeURIComponent(period)}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        ...getServerAuthHeaders(),
      },
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      summary?: ListingMetricsSummaryApiData;
      error?: string;
    };
    if (!resp.ok || !data.ok || !data.summary) {
      return {
        ok: false,
        error: data.error || 'Não foi possível carregar métricas consolidadas do servidor.',
      };
    }
    return { ok: true, summary: data.summary };
  } catch {
    return { ok: false, error: 'Erro de conexão ao consultar métricas no servidor.' };
  }
}

export async function submitListingReportApi(
  listingId: string,
  payload: { motivo: ListingReportReason; observacao?: string }
): Promise<{ ok: boolean; reportId?: string; autoPaused?: boolean; message?: string; error?: string }> {
  try {
    const resp = await fetch(`/api/listings/${encodeURIComponent(listingId)}/report`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      reportId?: string;
      autoPaused?: boolean;
      message?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível enviar a denúncia.' };
    }
    return {
      ok: true,
      reportId: data.reportId,
      autoPaused: Boolean(data.autoPaused),
      message: data.message,
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao registrar denúncia.' };
  }
}

export async function fetchAdminReportsApi(
  status: 'todas' | ListingReportStatus = 'aberta'
): Promise<{
  ok: boolean;
  reports?: ListingReportItem[];
  openCount?: number;
  openByListing?: Record<string, number>;
  error?: string;
}> {
  try {
    const resp = await fetch(`/api/admin/reports?status=${encodeURIComponent(status)}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        ...getServerAuthHeaders(),
      },
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      reports?: ListingReportItem[];
      openCount?: number;
      openByListing?: Record<string, number>;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível carregar as denúncias.' };
    }
    return {
      ok: true,
      reports: Array.isArray(data.reports) ? data.reports : [],
      openCount: typeof data.openCount === 'number' ? data.openCount : 0,
      openByListing: data.openByListing || {},
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao consultar denúncias.' };
  }
}

export async function updateAdminReportApi(
  reportId: string,
  payload: {
    status: ListingReportStatus;
    admin_nota?: string;
    listing_action?: 'pausar' | 'reprovar' | 'reativar';
  }
): Promise<{ ok: boolean; report?: ListingReportItem; error?: string }> {
  try {
    const resp = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      report?: ListingReportItem;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível atualizar a denúncia.' };
    }
    return { ok: true, report: data.report };
  } catch {
    return { ok: false, error: 'Erro de conexão ao atualizar denúncia.' };
  }
}

export async function submitAccountVerificationApi(payload: {
  perfil: 'particular' | 'proprietario' | 'revenda' | 'transportadora' | 'intermediario';
  documento: string;
  whatsapp: string;
  cidade: string;
  estado: string;
  empresa_nome?: string;
  tipo_veiculo?: string;
  autorizacao_anunciar?: boolean;
  origem_fotos?: 'fotos_proprias' | 'autorizadas_proprietario' | 'banco_revenda';
  confirma_procedencia: boolean;
}): Promise<{
  ok: boolean;
  user?: UserProfile | null;
  verification?: {
    cadastro_conferido: boolean;
    cadastro_conferido_em?: string;
    cadastro_perfil?: 'particular' | 'proprietario' | 'revenda' | 'transportadora' | 'intermediario';
    cadastro_documento_tipo?: 'CPF' | 'CNPJ';
    cadastro_documento_mascarado?: string;
  };
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/account/verify-profile', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      user?: UserProfile | null;
      verification?: {
        cadastro_conferido: boolean;
        cadastro_conferido_em?: string;
        cadastro_perfil?: 'particular' | 'proprietario' | 'revenda' | 'transportadora' | 'intermediario';
        cadastro_documento_tipo?: 'CPF' | 'CNPJ';
        cadastro_documento_mascarado?: string;
      };
      message?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível validar o cadastro.' };
    }
    return {
      ok: true,
      user: data.user ?? null,
      verification: data.verification,
      message: data.message,
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao validar o cadastro.' };
  }
}

export async function persistAdminUserVerificationApi(
  userId: string,
  cadastro_conferido: boolean
): Promise<{ ok: boolean; user?: UserProfile | null; cadastro_conferido?: boolean; error?: string }> {
  try {
    const resp = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/verification`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify({ cadastro_conferido }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      user?: UserProfile | null;
      cadastro_conferido?: boolean;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível atualizar verificação do usuário.' };
    }
    return {
      ok: true,
      user: data.user ?? null,
      cadastro_conferido: data.cadastro_conferido,
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao atualizar verificação do usuário.' };
  }
}


