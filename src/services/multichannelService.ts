import { getServerAuthHeaders } from './authService';
import type {
  ConnectedAccountProviderId,
  ConnectedAccountStatus,
  ConnectionTestResult,
  DistributionStatus,
  DistributionTaskItem,
  MultichannelOperationLog,
  MultichannelPlacementId,
  MultichannelPlatformId,
  PaidCampaignConfig,
  PaidCampaignValidationInput,
} from '../utils/multichannelEngine';

export interface MultichannelServerState {
  accounts: ConnectedAccountStatus[];
  distributions: DistributionTaskItem[];
  paidCampaigns: PaidCampaignConfig[];
  logs: MultichannelOperationLog[];
  callbackBaseUrl: string;
}

export async function fetchMultichannelStateApi(): Promise<MultichannelServerState | null> {
  try {
    const resp = await fetch('/api/multichannel/state', {
      headers: getServerAuthHeaders(),
    });
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    if (!data || !data.ok) return null;
    return {
      accounts: Array.isArray(data.accounts) ? data.accounts : [],
      distributions: Array.isArray(data.distributions) ? data.distributions : [],
      paidCampaigns: Array.isArray(data.paidCampaigns) ? data.paidCampaigns : [],
      logs: Array.isArray(data.logs) ? data.logs : [],
      callbackBaseUrl: typeof data.callbackBaseUrl === 'string' ? data.callbackBaseUrl : window.location.origin,
    };
  } catch {
    return null;
  }
}

export async function fetchProviderOAuthUrlApi(
  providerId: ConnectedAccountProviderId
): Promise<{
  ok: boolean;
  url?: string;
  callbackUrl?: string;
  error?: string;
  missingEnvVars?: string[];
}> {
  try {
    const resp = await fetch(
      `/api/multichannel/oauth/${encodeURIComponent(providerId)}/url?origin=${encodeURIComponent(window.location.origin)}`,
      {
        headers: getServerAuthHeaders(),
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Credenciais OAuth ainda não configuradas no servidor para esta plataforma.',
        callbackUrl: data?.callbackUrl,
        missingEnvVars: data?.missingEnvVars,
      };
    }
    return {
      ok: true,
      url: data.url,
      callbackUrl: data.callbackUrl,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao solicitar URL de autorização OAuth ao servidor.',
    };
  }
}

export async function disconnectProviderAccountApi(
  providerId: ConnectedAccountProviderId
): Promise<{ ok: boolean; accounts?: ConnectedAccountStatus[]; error?: string }> {
  try {
    const resp = await fetch(
      `/api/multichannel/accounts/${encodeURIComponent(providerId)}/disconnect`,
      {
        method: 'POST',
        headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível desconectar a conta.' };
    }
    return { ok: true, accounts: data.accounts };
  } catch {
    return { ok: false, error: 'Erro de rede ao desconectar conta.' };
  }
}

export async function enqueueDistributionBatchApi(payload: {
  truckId: string;
  truckTitle: string;
  truckPrice: number;
  truckImageUrl: string;
  executionMode: 'api_oficial' | 'manual_assistido';
  scheduledAt?: string;
  requireApprovalFirst?: boolean;
  items: Array<{
    platformId: MultichannelPlatformId;
    placementId: MultichannelPlacementId;
    headline: string;
    description: string;
    hashtags: string[];
    commercialCta: string;
    trackableLink: string;
  }>;
}): Promise<{
  ok: boolean;
  createdCount: number;
  duplicateCount: number;
  distributions?: DistributionTaskItem[];
  logs?: MultichannelOperationLog[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/distributions', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        createdCount: 0,
        duplicateCount: Number(data?.duplicateCount || 0),
        error: data?.error || 'Falha ao enfileirar distribuição multicanal.',
      };
    }
    return {
      ok: true,
      createdCount: Number(data.createdCount || 0),
      duplicateCount: Number(data.duplicateCount || 0),
      distributions: data.distributions,
      logs: data.logs,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      createdCount: 0,
      duplicateCount: 0,
      error: 'Erro de rede ao registrar distribuição no servidor.',
    };
  }
}

export async function updateDistributionStatusApi(
  taskId: string,
  action: 'approve' | 'publish_assisted' | 'publish_official' | 'pause' | 'retry' | 'delete',
  extra?: { externalId?: string }
): Promise<{
  ok: boolean;
  distributions?: DistributionTaskItem[];
  logs?: MultichannelOperationLog[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(
      `/api/multichannel/distributions/${encodeURIComponent(taskId)}/action`,
      {
        method: 'POST',
        headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        distributions: data?.distributions,
        logs: data?.logs,
        error: data?.error || 'Não foi possível executar a ação nesta distribuição.',
      };
    }
    return {
      ok: true,
      distributions: data.distributions,
      logs: data.logs,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao atualizar status da distribuição.',
    };
  }
}

export async function createPaidCampaignApi(
  payload: PaidCampaignValidationInput & {
    executionMode: 'api_oficial' | 'manual_assistido';
  }
): Promise<{
  ok: boolean;
  campaign?: PaidCampaignConfig;
  paidCampaigns?: PaidCampaignConfig[];
  logs?: MultichannelOperationLog[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/paid-campaigns', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível criar a campanha patrocinada.',
      };
    }
    return {
      ok: true,
      campaign: data.campaign,
      paidCampaigns: data.paidCampaigns,
      logs: data.logs,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao salvar campanha patrocinada.',
    };
  }
}

export async function updatePaidCampaignStatusApi(
  campaignId: string,
  status: DistributionStatus,
  externalCampaignId?: string
): Promise<{
  ok: boolean;
  paidCampaigns?: PaidCampaignConfig[];
  logs?: MultichannelOperationLog[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(
      `/api/multichannel/paid-campaigns/${encodeURIComponent(campaignId)}/status`,
      {
        method: 'POST',
        headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, externalCampaignId }),
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível atualizar o status da campanha paga.',
      };
    }
    return {
      ok: true,
      paidCampaigns: data.paidCampaigns,
      logs: data.logs,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao atualizar campanha paga.',
    };
  }
}

export async function testProviderConnectionApi(
  providerId: ConnectedAccountProviderId
): Promise<{
  ok: boolean;
  testResult?: ConnectionTestResult;
  accounts?: ConnectedAccountStatus[];
  error?: string;
}> {
  try {
    const resp = await fetch(
      `/api/multichannel/accounts/${encodeURIComponent(providerId)}/test`,
      {
        method: 'POST',
        headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        testResult: data?.testResult,
        accounts: data?.accounts,
        error: data?.error || 'Falha ao testar conexão com o provedor.',
      };
    }
    return {
      ok: true,
      testResult: data.testResult,
      accounts: data.accounts,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao testar conexão oficial.',
    };
  }
}

export async function renewProviderTokenApi(
  providerId: ConnectedAccountProviderId
): Promise<{
  ok: boolean;
  accounts?: ConnectedAccountStatus[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch(
      `/api/multichannel/accounts/${encodeURIComponent(providerId)}/renew`,
      {
        method: 'POST',
        headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível renovar o token oficial.',
      };
    }
    return {
      ok: true,
      accounts: data.accounts,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao renovar token oficial.',
    };
  }
}

export async function selectMetaActivePageApi(
  pageId: string
): Promise<{
  ok: boolean;
  accounts?: ConnectedAccountStatus[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/meta/select-page', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ pageId }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível selecionar a página.',
      };
    }
    return {
      ok: true,
      accounts: data.accounts,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao selecionar página ativa.',
    };
  }
}

export async function configureWhatsAppCloudApi(payload: {
  phoneNumberId: string;
  wabaId?: string;
  token?: string;
  phoneNumberDisplay?: string;
}): Promise<{
  ok: boolean;
  accounts?: ConnectedAccountStatus[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/meta/whatsapp-config', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível salvar configuração do WhatsApp Cloud API.',
      };
    }
    return {
      ok: true,
      accounts: data.accounts,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao configurar WhatsApp Cloud API.',
    };
  }
}
