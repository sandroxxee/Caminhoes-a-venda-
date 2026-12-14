import type {
  ListingReportItem,
  ServerAuditEntry,
  TruckItem,
  UserProfile,
} from '../types';
import type {
  IntelligenceConfig,
  MonitoringFinding,
  PriceIntelligenceReport,
  QualityScoreReport,
  RenewalHistoryEntry,
  SellerTrustProfile,
  SpamEventEntry,
} from '../utils/intelligenceCenter';
import type { getNextRepublishInfo } from '../utils/listingQualityAndDuplicate';
import { getServerAuthHeaders } from './authService';

export interface MyListingIntelligenceItem {
  listingId: string;
  quality: QualityScoreReport;
  priceAnalysis: PriceIntelligenceReport;
  renewalInfo: ReturnType<typeof getNextRepublishInfo>;
  needsAvailabilityConfirmation: boolean;
  monitoringReasons: string[];
}

export interface MyIntelligenceResponse {
  ok: boolean;
  planBenefits?: {
    planId: string;
    planName: string;
    listingLimit: number;
    autoDestaque: boolean;
    activeCount: number;
  };
  items?: Record<string, MyListingIntelligenceItem>;
  error?: string;
}

export interface AdminIntelligenceOverview {
  ok: boolean;
  config?: IntelligenceConfig;
  lastMaintenanceRunAt?: string;
  summary?: {
    totalListings: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    featuredCount: number;
    soldCount: number;
    openReportsCount: number;
    duplicatesCount: number;
    lowQualityCount: number;
    pendingVerificationsCount: number;
    monitoringCount: number;
    renewalsCount: number;
    spamEventsCount: number;
  };
  qualityByListing?: Record<string, QualityScoreReport>;
  priceByListing?: Record<string, PriceIntelligenceReport>;
  renewalByListing?: Record<string, ReturnType<typeof getNextRepublishInfo>>;
  monitoringFindings?: MonitoringFinding[];
  sellerTrustProfiles?: SellerTrustProfile[];
  pendingVerifications?: UserProfile[];
  reports?: ListingReportItem[];
  renewalHistory?: RenewalHistoryEntry[];
  spamEvents?: SpamEventEntry[];
  auditLogs?: ServerAuditEntry[];
  error?: string;
}

export type AdminIntelligenceModerationAction =
  | 'aprovar'
  | 'reprovar'
  | 'solicitar_correcao'
  | 'suspender'
  | 'reativar'
  | 'remover'
  | 'destacar'
  | 'remover_destaque'
  | 'marcar_vendido'
  | 'reabrir';

export async function fetchMyIntelligenceApi(): Promise<MyIntelligenceResponse> {
  try {
    const resp = await fetch('/api/intelligence/my', {
      credentials: 'same-origin',
      headers: { ...getServerAuthHeaders() },
    });
    const data = (await resp.json().catch(() => ({}))) as MyIntelligenceResponse;
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Erro ao carregar análises dos anúncios.' };
    }
    return data;
  } catch {
    return { ok: false, error: 'Erro de conexão ao consultar a Central de Inteligência.' };
  }
}

export async function confirmListingAvailabilityApi(listingId: string): Promise<{
  ok: boolean;
  listing?: TruckItem;
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(
      `/api/intelligence/listings/${encodeURIComponent(listingId)}/confirm-availability`,
      {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...getServerAuthHeaders(),
        },
      }
    );
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      listing?: TruckItem;
      message?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível confirmar a disponibilidade.' };
    }
    return { ok: true, listing: data.listing, message: data.message };
  } catch {
    return { ok: false, error: 'Erro de conexão ao confirmar disponibilidade.' };
  }
}

export async function fetchAdminIntelligenceOverviewApi(): Promise<AdminIntelligenceOverview> {
  try {
    const resp = await fetch('/api/admin/intelligence/overview', {
      credentials: 'same-origin',
      headers: { ...getServerAuthHeaders() },
    });
    const data = (await resp.json().catch(() => ({}))) as AdminIntelligenceOverview;
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Acesso restrito ou falha ao carregar Central de Inteligência.' };
    }
    return data;
  } catch {
    return { ok: false, error: 'Erro de conexão ao carregar Central de Inteligência.' };
  }
}

export async function updateAdminIntelligenceConfigApi(
  patch: Partial<IntelligenceConfig>
): Promise<{ ok: boolean; config?: IntelligenceConfig; error?: string }> {
  try {
    const resp = await fetch('/api/admin/intelligence/config', {
      method: 'PUT',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(patch),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      config?: IntelligenceConfig;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível atualizar as regras.' };
    }
    return { ok: true, config: data.config };
  } catch {
    return { ok: false, error: 'Erro de conexão ao salvar regras.' };
  }
}

export async function runAdminIntelligenceMaintenanceApi(): Promise<{
  ok: boolean;
  renewedCount?: number;
  monitoringNotifiedCount?: number;
  monitoringAdjustedCount?: number;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/admin/intelligence/run-maintenance', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      renewedCount?: number;
      monitoringNotifiedCount?: number;
      monitoringAdjustedCount?: number;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Erro ao executar manutenção automática.' };
    }
    return {
      ok: true,
      renewedCount: data.renewedCount ?? 0,
      monitoringNotifiedCount: data.monitoringNotifiedCount ?? 0,
      monitoringAdjustedCount: data.monitoringAdjustedCount ?? 0,
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao executar manutenção automática.' };
  }
}

export async function executeAdminIntelligenceActionApi(
  listingId: string,
  action: AdminIntelligenceModerationAction,
  motivo?: string
): Promise<{ ok: boolean; listing?: TruckItem | null; error?: string }> {
  try {
    const resp = await fetch(
      `/api/admin/intelligence/listings/${encodeURIComponent(listingId)}/action`,
      {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...getServerAuthHeaders(),
        },
        body: JSON.stringify({ action, ...(motivo ? { motivo } : {}) }),
      }
    );
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      listing?: TruckItem | null;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.error || 'Não foi possível concluir a ação administrativa.' };
    }
    return { ok: true, listing: data.listing ?? null };
  } catch {
    return { ok: false, error: 'Erro de conexão ao executar ação administrativa.' };
  }
}
