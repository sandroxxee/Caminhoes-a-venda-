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
import type {
  DealerXmlFeedConfig,
  DealerXmlSyncDiff,
  DealerXmlSyncSummary,
} from '../utils/dealerXmlFeedParser';
import type { TruckItem } from '../types';
import {
  parseUtmFromSearch,
  type AttributionPeriod,
  type ChannelAttributionSummary,
  type ParsedUtmAttribution,
  type XmlSchedulerConfig,
  type XmlSchedulerIntervalMinutes,
  type XmlSchedulerRunResult,
} from '../utils/channelAttribution';

export interface MultichannelServerState {
  accounts: ConnectedAccountStatus[];
  distributions: DistributionTaskItem[];
  paidCampaigns: PaidCampaignConfig[];
  logs: MultichannelOperationLog[];
  xmlFeeds: DealerXmlFeedConfig[];
  xmlSyncedCount: number;
  xmlScheduler?: XmlSchedulerConfig;
  attribution?: ChannelAttributionSummary;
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
      xmlFeeds: Array.isArray(data.xmlFeeds) ? data.xmlFeeds : [],
      xmlSyncedCount: Number(data.xmlSyncedCount || 0),
      xmlScheduler: data.xmlScheduler || undefined,
      attribution: data.attribution || undefined,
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
  action:
    | 'approve'
    | 'publish_assisted'
    | 'publish_official'
    | 'convert_to_manual'
    | 'pause'
    | 'retry'
    | 'delete',
  extra?: { externalId?: string; publishedUrl?: string; recipientPhone?: string }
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

export async function configureTelegramBotApi(payload: {
  botToken: string;
  channelId: string;
}): Promise<{
  ok: boolean;
  accounts?: ConnectedAccountStatus[];
  logs?: MultichannelOperationLog[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/accounts/telegram/configure', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível salvar a configuração do Telegram Bot.',
      };
    }
    return {
      ok: true,
      accounts: data.accounts,
      logs: data.logs,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de rede ao configurar Telegram Bot oficial.',
    };
  }
}

export async function registerDealerXmlFeedApi(payload: {
  name: string;
  feedUrl: string;
  revendaId?: string;
  defaultWhatsapp?: string;
  autoDelistMissing: boolean;
}): Promise<{
  ok: boolean;
  feed?: DealerXmlFeedConfig;
  xmlFeeds?: DealerXmlFeedConfig[];
  logs?: MultichannelOperationLog[];
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/xml-feeds', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível cadastrar a fonte XML.' };
    }
    return { ok: true, feed: data.feed, xmlFeeds: data.xmlFeeds, logs: data.logs };
  } catch {
    return { ok: false, error: 'Erro de rede ao cadastrar fonte XML.' };
  }
}

export async function deleteDealerXmlFeedApi(
  feedId: string
): Promise<{ ok: boolean; xmlFeeds?: DealerXmlFeedConfig[]; error?: string }> {
  try {
    const resp = await fetch(`/api/multichannel/xml-feeds/${encodeURIComponent(feedId)}`, {
      method: 'DELETE',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível remover a fonte XML.' };
    }
    return { ok: true, xmlFeeds: data.xmlFeeds };
  } catch {
    return { ok: false, error: 'Erro de rede ao remover fonte XML.' };
  }
}

export async function previewDealerXmlFeedApi(payload: {
  feedId?: string;
  feedUrl?: string;
  xmlContent?: string;
  sourceId?: string;
  autoDelistMissing?: boolean;
  defaultWhatsapp?: string;
}): Promise<{ ok: boolean; diff?: DealerXmlSyncDiff; error?: string }> {
  try {
    const resp = await fetch('/api/multichannel/xml-feeds/preview', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Falha ao analisar feed XML.' };
    }
    return { ok: true, diff: data.diff };
  } catch {
    return { ok: false, error: 'Erro de rede ao analisar feed XML.' };
  }
}

export async function applyDealerXmlFeedApi(payload: {
  feedId?: string;
  feedUrl?: string;
  xmlContent?: string;
  sourceId?: string;
  autoDelistMissing?: boolean;
  defaultWhatsapp?: string;
}): Promise<{
  ok: boolean;
  diff?: DealerXmlSyncDiff;
  summary?: DealerXmlSyncSummary;
  xmlFeeds?: DealerXmlFeedConfig[];
  logs?: MultichannelOperationLog[];
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/xml-feeds/apply', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Falha ao aplicar sincronização XML.' };
    }
    return {
      ok: true,
      diff: data.diff,
      summary: data.summary,
      xmlFeeds: data.xmlFeeds,
      logs: data.logs,
      message: data.message,
    };
  } catch {
    return { ok: false, error: 'Erro de rede ao aplicar sincronização XML.' };
  }
}

export async function updateXmlSchedulerApi(payload: {
  enabled: boolean;
  intervalMinutes: XmlSchedulerIntervalMinutes;
}): Promise<{
  ok: boolean;
  xmlScheduler?: XmlSchedulerConfig;
  logs?: MultichannelOperationLog[];
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/xml-feeds/scheduler', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível salvar o agendador XML.' };
    }
    return { ok: true, xmlScheduler: data.xmlScheduler, logs: data.logs };
  } catch {
    return { ok: false, error: 'Erro de rede ao configurar agendador XML.' };
  }
}

export async function syncAllDealerXmlFeedsApi(): Promise<{
  ok: boolean;
  result?: XmlSchedulerRunResult;
  xmlFeeds?: DealerXmlFeedConfig[];
  xmlScheduler?: XmlSchedulerConfig;
  createdTrucks?: TruckItem[];
  updatedTrucks?: TruckItem[];
  markedSoldIds?: string[];
  logs?: MultichannelOperationLog[];
  error?: string;
}> {
  try {
    const resp = await fetch('/api/multichannel/xml-feeds/sync-all', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Não foi possível sincronizar todas as fontes XML.' };
    }
    return {
      ok: true,
      result: data.result,
      xmlFeeds: data.xmlFeeds,
      xmlScheduler: data.xmlScheduler,
      createdTrucks: Array.isArray(data.createdTrucks) ? data.createdTrucks : [],
      updatedTrucks: Array.isArray(data.updatedTrucks) ? data.updatedTrucks : [],
      markedSoldIds: Array.isArray(data.markedSoldIds) ? data.markedSoldIds : [],
      logs: data.logs,
    };
  } catch {
    return { ok: false, error: 'Erro de rede ao sincronizar todas as fontes XML.' };
  }
}

export async function fetchChannelAttributionSummaryApi(
  period: AttributionPeriod = '30d'
): Promise<{ ok: boolean; summary?: ChannelAttributionSummary; error?: string }> {
  try {
    const resp = await fetch(
      `/api/multichannel/attribution/summary?period=${encodeURIComponent(period)}`,
      { headers: getServerAuthHeaders() }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Erro ao carregar rastreamento por canal.' };
    }
    return { ok: true, summary: data.summary };
  } catch {
    return { ok: false, error: 'Erro de rede ao carregar rastreamento por canal.' };
  }
}

const UTM_SESSION_STORAGE_KEY = 'cav_active_utm_v1';
const UTM_VISIT_SENT_KEY = 'cav_utm_visit_sent_v1';

export function getActiveSessionUtm(): ParsedUtmAttribution | null {
  try {
    const raw = sessionStorage.getItem(UTM_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ParsedUtmAttribution;
    if (!parsed || typeof parsed.utmSource !== 'string' || !parsed.utmSource) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function captureUtmVisitFromUrl(
  search: string,
  pathname: string,
  truck?: { id?: string; titulo?: string }
): Promise<boolean> {
  const parsed = parseUtmFromSearch(search, pathname);
  if (!parsed) return false;
  try {
    sessionStorage.setItem(UTM_SESSION_STORAGE_KEY, JSON.stringify(parsed));
    const dedupeKey = `${parsed.utmSource}|${parsed.utmMedium}|${parsed.path}|${parsed.truckId || ''}`;
    if (sessionStorage.getItem(UTM_VISIT_SENT_KEY) === dedupeKey) {
      return false;
    }
    sessionStorage.setItem(UTM_VISIT_SENT_KEY, dedupeKey);
  } catch {
    // Ignore restricted sessionStorage
  }

  try {
    await fetch('/api/multichannel/attribution/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType: 'utm_visit',
        utmSource: parsed.utmSource,
        utmMedium: parsed.utmMedium,
        utmCampaign: parsed.utmCampaign,
        truckId: truck?.id || parsed.truckId,
        truckTitle: truck?.titulo,
        path: parsed.path,
      }),
      keepalive: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function recordAttributedChannelAction(
  eventType: 'whatsapp_click' | 'lead_submitted',
  truck?: { id?: string; titulo?: string }
): Promise<void> {
  const activeUtm = getActiveSessionUtm();
  if (!activeUtm) return;
  try {
    await fetch('/api/multichannel/attribution/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventType,
        utmSource: activeUtm.utmSource,
        utmMedium: activeUtm.utmMedium,
        utmCampaign: activeUtm.utmCampaign,
        truckId: truck?.id || activeUtm.truckId,
        truckTitle: truck?.titulo,
        path: typeof window !== 'undefined' ? window.location.pathname : activeUtm.path,
      }),
      keepalive: true,
    });
  } catch {
    // Non-blocking telemetry
  }
}

