import type { AdSenseSettings, BroadcastCampaign, GlobalBannerConfig } from '../types';
import type { BroadcastRecipient } from '../utils/massBroadcast';
import { getServerAuthHeaders } from './authService';

export interface BroadcastProvidersStatus {
  email: {
    configured: boolean;
    provider: 'resend' | 'assisted';
    fromEmail?: string;
  };
  whatsapp: {
    configured: boolean;
    provider: 'meta-cloud' | 'webhook' | 'assisted';
  };
  persistence: {
    serverStore: boolean;
    supabaseConfigured: boolean;
    supabaseCampaignsTable: string | null;
  };
}

export interface BroadcastStateResponse {
  campaigns: BroadcastCampaign[];
  globalBanner: GlobalBannerConfig | null;
  adSenseConfig?: AdSenseSettings | null;
  source: 'supabase' | 'server-store';
}

export interface BroadcastRecipientsResponse {
  recipients: BroadcastRecipient[];
  counts: {
    profiles: number;
    listingSellers: number;
    total: number;
  };
  supabaseConfigured: boolean;
}

export interface BroadcastDispatchResult {
  ok: boolean;
  configured: boolean;
  mode: 'automatic' | 'assisted' | 'error';
  provider: string;
  sentCount: number;
  failedCount: number;
  totalRequested: number;
  message: string;
  errors?: string[];
}

export async function fetchBroadcastProviders(): Promise<BroadcastProvidersStatus | null> {
  try {
    const resp = await fetch('/api/broadcast/providers', { headers: getServerAuthHeaders() });
    if (!resp.ok) return null;
    return (await resp.json()) as BroadcastProvidersStatus;
  } catch {
    return null;
  }
}

export async function fetchBroadcastState(): Promise<BroadcastStateResponse | null> {
  try {
    const resp = await fetch('/api/broadcast/state', { headers: getServerAuthHeaders() });
    if (!resp.ok) return null;
    return (await resp.json()) as BroadcastStateResponse;
  } catch {
    return null;
  }
}

export async function persistCampaignApi(
  campaign: BroadcastCampaign
): Promise<{ ok: boolean; syncedToSupabase?: boolean; error?: string }> {
  try {
    const resp = await fetch('/api/broadcast/campaigns', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(campaign),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { ok: false, error: data?.error || 'Não foi possível salvar a campanha.' };
    return { ok: true, syncedToSupabase: Boolean(data?.syncedToSupabase) };
  } catch {
    return { ok: false, error: 'Erro de rede ao salvar a campanha.' };
  }
}

export async function deleteCampaignApi(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch(`/api/broadcast/campaigns/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    return { ok: resp.ok, error: resp.ok ? undefined : data?.error };
  } catch {
    return { ok: false, error: 'Erro de rede ao remover a campanha.' };
  }
}

let inFlightBannerPromise: Promise<GlobalBannerConfig | null> | null = null;

export async function fetchPublicGlobalBanner(): Promise<GlobalBannerConfig | null> {
  if (inFlightBannerPromise) {
    return inFlightBannerPromise;
  }

  inFlightBannerPromise = (async (): Promise<GlobalBannerConfig | null> => {
    try {
      const signal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(10_000)
          : undefined;
      const resp = await fetch('/api/broadcast/banner', { signal });
      if (!resp.ok) return null;
      const data = await resp.json().catch(() => null);
      if (data?.ok && data?.globalBanner && typeof data.globalBanner === 'object') {
        return data.globalBanner as GlobalBannerConfig;
      }
      return null;
    } catch {
      return null;
    }
  })().finally(() => {
    inFlightBannerPromise = null;
  });

  return inFlightBannerPromise;
}

export async function persistGlobalBannerApi(
  banner: GlobalBannerConfig
): Promise<{ ok: boolean; syncedToSupabase?: boolean; error?: string }> {
  try {
    const resp = await fetch('/api/broadcast/banner', {
      method: 'PUT',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(banner),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível publicar a faixa promocional no servidor.',
      };
    }
    return { ok: true, syncedToSupabase: Boolean(data?.syncedToSupabase) };
  } catch {
    return { ok: false, error: 'Erro de rede ao salvar a faixa promocional.' };
  }
}

export async function persistAdSenseConfigApi(
  config: AdSenseSettings
): Promise<{ ok: boolean; adSenseConfig?: AdSenseSettings; syncedToSupabase?: boolean; error?: string }> {
  try {
    const resp = await fetch('/api/adsense/config', {
      method: 'PUT',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { ok: false, error: data?.error || 'Não foi possível salvar a configuração do AdSense.' };
    }
    return {
      ok: true,
      adSenseConfig: data?.adSenseConfig as AdSenseSettings | undefined,
      syncedToSupabase: Boolean(data?.syncedToSupabase),
    };
  } catch {
    return { ok: false, error: 'Erro de rede ao salvar a configuração do AdSense.' };
  }
}

export async function trackDirectSponsorEventApi(
  sponsorId: string,
  eventType: 'impression' | 'click'
): Promise<void> {
  if (!sponsorId) return;
  try {
    await fetch(`/api/adsense/sponsors/${encodeURIComponent(sponsorId)}/event`, {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: eventType }),
      keepalive: true,
    });
  } catch {
    // Non-blocking telemetry
  }
}

export async function fetchSupabaseBroadcastRecipients(): Promise<BroadcastRecipientsResponse> {
  try {
    const resp = await fetch('/api/broadcast/recipients', { headers: getServerAuthHeaders() });
    if (!resp.ok) {
      return {
        recipients: [],
        counts: { profiles: 0, listingSellers: 0, total: 0 },
        supabaseConfigured: false,
      };
    }
    return (await resp.json()) as BroadcastRecipientsResponse;
  } catch {
    return {
      recipients: [],
      counts: { profiles: 0, listingSellers: 0, total: 0 },
      supabaseConfigured: false,
    };
  }
}

export async function dispatchEmailBroadcastApi(payload: {
  subject: string;
  html: string;
  text: string;
  recipients: Array<{ email: string; nome: string }>;
}): Promise<BroadcastDispatchResult> {
  try {
    const resp = await fetch('/api/broadcast/send-email', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<BroadcastDispatchResult> & {
      error?: string;
    };
    if (!resp.ok) {
      return {
        ok: false,
        configured: Boolean(data.configured),
        mode: 'error',
        provider: data.provider || 'error',
        sentCount: 0,
        failedCount: payload.recipients.length,
        totalRequested: payload.recipients.length,
        message: data.error || data.message || 'Não foi possível disparar os e-mails.',
      };
    }
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      mode: data.mode === 'automatic' ? 'automatic' : 'assisted',
      provider: data.provider || 'assisted',
      sentCount: data.sentCount ?? 0,
      failedCount: data.failedCount ?? 0,
      totalRequested: data.totalRequested ?? payload.recipients.length,
      message: data.message || 'Campanha processada.',
      errors: data.errors,
    };
  } catch {
    return {
      ok: false,
      configured: false,
      mode: 'error',
      provider: 'error',
      sentCount: 0,
      failedCount: payload.recipients.length,
      totalRequested: payload.recipients.length,
      message: 'Erro de rede ao conectar com o servidor de envio de e-mail.',
    };
  }
}

export async function dispatchWhatsAppBroadcastApi(payload: {
  campaignName: string;
  message: string;
  recipients: Array<{ whatsapp: string; nome: string }>;
}): Promise<BroadcastDispatchResult> {
  try {
    const resp = await fetch('/api/broadcast/send-whatsapp', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<BroadcastDispatchResult> & {
      error?: string;
    };
    if (!resp.ok) {
      return {
        ok: false,
        configured: Boolean(data.configured),
        mode: 'error',
        provider: data.provider || 'error',
        sentCount: 0,
        failedCount: payload.recipients.length,
        totalRequested: payload.recipients.length,
        message: data.error || data.message || 'Não foi possível disparar no WhatsApp.',
      };
    }
    return {
      ok: Boolean(data.ok),
      configured: Boolean(data.configured),
      mode: data.mode === 'automatic' ? 'automatic' : 'assisted',
      provider: data.provider || 'assisted',
      sentCount: data.sentCount ?? 0,
      failedCount: data.failedCount ?? 0,
      totalRequested: data.totalRequested ?? payload.recipients.length,
      message: data.message || 'Disparo processado.',
      errors: data.errors,
    };
  } catch {
    return {
      ok: false,
      configured: false,
      mode: 'error',
      provider: 'error',
      sentCount: 0,
      failedCount: payload.recipients.length,
      totalRequested: payload.recipients.length,
      message: 'Erro de rede ao conectar com o servidor de disparo WhatsApp.',
    };
  }
}

export async function bulkSyncTrucksToSupabaseApi(
  ids: string[],
  updates: { destaque?: boolean; verificado?: boolean }
): Promise<{ ok: boolean; updatedCount: number; syncedToSupabase: boolean; message?: string }> {
  try {
    const resp = await fetch('/api/broadcast/bulk-update-trucks', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, updates }),
    });
    const data = await resp.json().catch(() => ({}));
    return {
      ok: resp.ok && Boolean(data?.ok),
      updatedCount: Number(data?.updatedCount ?? 0),
      syncedToSupabase: Boolean(data?.syncedToSupabase),
      message: data?.message || data?.error,
    };
  } catch {
    return { ok: false, updatedCount: 0, syncedToSupabase: false };
  }
}
