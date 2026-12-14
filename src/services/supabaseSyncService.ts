import type { TruckItem, UserProfile } from '../types';
import { getServerAuthHeaders } from './authService';

export interface DiscoveredSupabaseTable {
  name: string;
  count: number | null;
}

export interface SupabaseStatusResponse {
  configured: boolean;
  host?: string;
  keyMode?: 'service_role' | 'anon';
  error?: string;
  availableTables?: DiscoveredSupabaseTable[];
  detectedTables?: {
    profiles: string | null;
    profilesCount?: number | null;
    listings: string | null;
    listingsCount?: number | null;
    images: string | null;
    imagesCount?: number | null;
  };
}

export interface LiveListingsResponse {
  source: 'supabase' | 'development-local';
  supabaseConfigured: boolean;
  host?: string;
  listingsTable: string | null;
  imagesTable: string | null;
  totalCount: number;
  availableTables: DiscoveredSupabaseTable[];
  listings: TruckItem[];
  offlineCache?: boolean;
  cachedAt?: string;
  error?: string;
}

export interface SupabaseProfilesListResponse {
  profilesTable?: string;
  profiles: UserProfile[];
  error?: string;
}

export interface SupabasePullProfilePayload {
  profileId?: string;
  email?: string;
  profilesTable?: string;
  listingsTable?: string;
  imagesTable?: string;
  limit?: number;
}

export interface SupabasePullProfileResponse {
  profile?: UserProfile;
  trucks?: TruckItem[];
  meta?: {
    host?: string;
    profilesTable: string;
    listingsTable: string | null;
    imagesTable: string | null;
    matchedFkColumn: string | null;
    totalListings: number;
  };
  error?: string;
}

const inFlightListingsRequests = new Map<string, Promise<LiveListingsResponse>>();

export async function fetchSupabaseStatus(options?: {
  refresh?: boolean;
}): Promise<SupabaseStatusResponse> {
  try {
    const url = options?.refresh ? '/api/supabase/status?refresh=true' : '/api/supabase/status';
    const resp = await fetch(url, { headers: getServerAuthHeaders() });
    const data = (await resp.json()) as SupabaseStatusResponse;
    return data;
  } catch {
    return {
      configured: false,
      error: 'Não foi possível comunicar com o servidor para verificar o status do Supabase.',
    };
  }
}

export async function fetchLiveSupabaseListings(params?: {
  table?: string;
  imagesTable?: string;
  limit?: number;
  refresh?: boolean;
}): Promise<LiveListingsResponse> {
  const qs = new URLSearchParams();
  if (params?.table?.trim()) qs.set('table', params.table.trim());
  if (params?.imagesTable?.trim()) qs.set('imagesTable', params.imagesTable.trim());
  if (params?.limit) qs.set('limit', String(params.limit));
  if (params?.refresh) qs.set('refresh', 'true');

  const url = qs.toString() ? `/api/listings?${qs.toString()}` : '/api/listings';
  const existing = inFlightListingsRequests.get(url);
  if (existing) {
    return existing;
  }

  const requestPromise = (async (): Promise<LiveListingsResponse> => {
    try {
      const signal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(12_000)
          : undefined;
      const resp = await fetch(url, {
        signal,
        credentials: 'same-origin',
        headers: getServerAuthHeaders(),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          source: 'development-local',
          supabaseConfigured: false,
          listingsTable: null,
          imagesTable: null,
          totalCount: 0,
          availableTables: [],
          listings: [],
          error: data?.error || 'Falha ao carregar anúncios do Supabase.',
        };
      }
      return {
        source: data.source === 'supabase' ? 'supabase' : 'development-local',
        supabaseConfigured: Boolean(data.supabaseConfigured),
        host: data.host,
        listingsTable: data.listingsTable ?? null,
        imagesTable: data.imagesTable ?? null,
        totalCount:
          typeof data.totalCount === 'number'
            ? data.totalCount
            : Array.isArray(data.listings)
              ? data.listings.length
              : 0,
        availableTables: Array.isArray(data.availableTables) ? data.availableTables : [],
        listings: Array.isArray(data.listings) ? data.listings : [],
        error: data.error,
      };
    } catch {
      return {
        source: 'development-local',
        supabaseConfigured: false,
        listingsTable: null,
        imagesTable: null,
        totalCount: 0,
        availableTables: [],
        listings: [],
        error: 'Erro de conexão ao buscar anúncios do servidor.',
      };
    }
  })().finally(() => {
    inFlightListingsRequests.delete(url);
  });

  inFlightListingsRequests.set(url, requestPromise);
  return requestPromise;
}

export async function listSupabaseProfiles(params?: {
  q?: string;
  profilesTable?: string;
  limit?: number;
}): Promise<SupabaseProfilesListResponse> {
  try {
    const qs = new URLSearchParams();
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    if (params?.profilesTable?.trim()) qs.set('profilesTable', params.profilesTable.trim());
    if (params?.limit) qs.set('limit', String(params.limit));

    const url = qs.toString() ? `/api/supabase/profiles?${qs.toString()}` : '/api/supabase/profiles';
    const resp = await fetch(url, { headers: getServerAuthHeaders() });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        profiles: [],
        error: data?.error || 'Falha ao listar perfis no Supabase.',
      };
    }
    return {
      profilesTable: data.profilesTable,
      profiles: Array.isArray(data.profiles) ? data.profiles : [],
    };
  } catch {
    return {
      profiles: [],
      error: 'Erro de rede ao consultar perfis no Supabase.',
    };
  }
}

export async function pullSupabaseProfileWithListings(
  payload: SupabasePullProfilePayload
): Promise<SupabasePullProfileResponse> {
  try {
    const resp = await fetch('/api/supabase/pull-profile', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        error: data?.error || 'Não foi possível puxar o perfil e os anúncios do Supabase.',
      };
    }
    return data as SupabasePullProfileResponse;
  } catch {
    return {
      error: 'Erro de conexão ao importar perfil do Supabase.',
    };
  }
}

export async function fetchSupabaseSchemaSql(): Promise<{ sql?: string; error?: string }> {
  try {
    const resp = await fetch('/api/supabase/schema-sql', { headers: getServerAuthHeaders() });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || typeof data?.sql !== 'string') {
      return { error: data?.error || 'Não foi possível carregar o script SQL do Supabase.' };
    }
    return { sql: data.sql };
  } catch {
    return { error: 'Erro de rede ao carregar o script SQL do Supabase.' };
  }
}

export interface ListingMutationResult {
  ok: boolean;
  status?: number;
  code?: string;
  duplicateOfId?: string;
  duplicateOfTitle?: string;
  storage?: 'supabase' | 'local-server';
  table?: string;
  listing?: TruckItem;
  deletedId?: string;
  message?: string;
  error?: string;
}

export async function createListingApi(
  payload: Partial<TruckItem>
): Promise<ListingMutationResult> {
  try {
    const resp = await fetch('/api/listings', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        status: resp.status,
        code: typeof data?.code === 'string' ? data.code : undefined,
        duplicateOfId: typeof data?.duplicateOfId === 'string' ? data.duplicateOfId : undefined,
        duplicateOfTitle: typeof data?.duplicateOfTitle === 'string' ? data.duplicateOfTitle : undefined,
        storage: data?.storage,
        error: data?.error || 'Não foi possível criar o anúncio no servidor.',
      };
    }
    return {
      ok: true,
      status: resp.status,
      storage: data.storage === 'supabase' ? 'supabase' : 'local-server',
      table: data.table,
      listing: data.listing as TruckItem,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao salvar o anúncio no servidor.',
    };
  }
}

export async function updateListingApi(
  id: string,
  updates: Partial<TruckItem>
): Promise<ListingMutationResult> {
  try {
    const resp = await fetch(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        status: resp.status,
        code: typeof data?.code === 'string' ? data.code : undefined,
        duplicateOfId: typeof data?.duplicateOfId === 'string' ? data.duplicateOfId : undefined,
        duplicateOfTitle: typeof data?.duplicateOfTitle === 'string' ? data.duplicateOfTitle : undefined,
        storage: data?.storage,
        error: data?.error || 'Não foi possível atualizar o anúncio no servidor.',
      };
    }
    return {
      ok: true,
      status: resp.status,
      storage: data.storage === 'supabase' ? 'supabase' : 'local-server',
      table: data.table,
      listing: data.listing as TruckItem,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao atualizar o anúncio no servidor.',
    };
  }
}

export async function deleteListingApi(id: string): Promise<ListingMutationResult> {
  try {
    const resp = await fetch(`/api/listings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getServerAuthHeaders(),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        status: resp.status,
        storage: data?.storage,
        error: data?.error || 'Não foi possível excluir o anúncio no servidor.',
      };
    }
    return {
      ok: true,
      status: resp.status,
      storage: data.storage === 'supabase' ? 'supabase' : 'local-server',
      table: data.table,
      deletedId: data.id || id,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao excluir o anúncio no servidor.',
    };
  }
}

