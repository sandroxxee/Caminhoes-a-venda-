import type { SiteSettings } from '../utils/siteAppearance';
import { getServerAuthHeaders } from './authService';

export interface SiteSettingsFetchResult {
  ok: boolean;
  siteSettings?: SiteSettings;
  source?: 'supabase' | 'server-store' | 'default';
  supabaseConfigured?: boolean;
  supabaseTableReady?: boolean;
  supabaseBucketReady?: boolean;
}

export interface SiteSettingsPersistResult {
  ok: boolean;
  status?: number;
  siteSettings?: SiteSettings;
  syncedToSupabase?: boolean;
  supabaseConfigured?: boolean;
  warning?: string;
  error?: string;
}

export interface SiteAssetUploadResult {
  ok: boolean;
  status?: number;
  url?: string;
  storage?: 'supabase' | 'server-local';
  bucket?: string;
  path?: string;
  warning?: string;
  error?: string;
}

let inFlightSiteSettingsPromise: Promise<SiteSettingsFetchResult> | null = null;

export async function fetchSiteSettingsApi(): Promise<SiteSettingsFetchResult> {
  if (inFlightSiteSettingsPromise) {
    return inFlightSiteSettingsPromise;
  }

  inFlightSiteSettingsPromise = (async (): Promise<SiteSettingsFetchResult> => {
    try {
      const signal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(10_000)
          : undefined;
      const resp = await fetch('/api/site-settings', { signal });
      if (!resp.ok) return { ok: false };
      const data = await resp.json();
      return {
        ok: Boolean(data?.ok),
        siteSettings: data?.siteSettings as SiteSettings | undefined,
        source: data?.source,
        supabaseConfigured: Boolean(data?.supabaseConfigured),
        supabaseTableReady: Boolean(data?.supabaseTableReady),
        supabaseBucketReady: Boolean(data?.supabaseBucketReady),
      };
    } catch {
      return { ok: false };
    }
  })().finally(() => {
    inFlightSiteSettingsPromise = null;
  });

  return inFlightSiteSettingsPromise;
}

export async function persistSiteSettingsApi(
  settings: SiteSettings
): Promise<SiteSettingsPersistResult> {
  try {
    const resp = await fetch('/api/site-settings', {
      method: 'PUT',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        error:
          data?.error ||
          (resp.status === 401 || resp.status === 403
            ? 'Sessão administrativa expirada ou sem permissão no servidor.'
            : 'Não foi possível salvar a aparência do site no servidor.'),
      };
    }
    return {
      ok: true,
      status: resp.status,
      siteSettings: data?.siteSettings as SiteSettings | undefined,
      syncedToSupabase: Boolean(data?.syncedToSupabase),
      supabaseConfigured: Boolean(data?.supabaseConfigured),
      warning: typeof data?.warning === 'string' ? data.warning : undefined,
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao salvar aparência no servidor.' };
  }
}

export async function uploadSiteAppearanceAssetApi(payload: {
  dataUrl: string;
  folder: 'covers' | 'icons';
}): Promise<SiteAssetUploadResult> {
  try {
    const resp = await fetch('/api/site-settings/upload-asset', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        status: resp.status,
        error:
          data?.error ||
          (resp.status === 401 || resp.status === 403
            ? 'Faça login como administrador autenticado para enviar arquivos.'
            : 'Falha ao enviar a imagem.'),
      };
    }
    return {
      ok: true,
      status: resp.status,
      url: typeof data?.url === 'string' ? data.url : undefined,
      storage: data?.storage,
      bucket: data?.bucket,
      path: data?.path,
      warning: typeof data?.warning === 'string' ? data.warning : undefined,
    };
  } catch {
    return { ok: false, error: 'Erro de rede ao enviar a imagem para o servidor.' };
  }
}
