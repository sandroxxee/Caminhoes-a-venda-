import type { TruckItem, UserProfile } from '../types';

export interface SupabaseStatusResponse {
  configured: boolean;
  host?: string;
  keyMode?: 'service_role' | 'anon';
  error?: string;
  detectedTables?: {
    profiles: string | null;
    profilesCount?: number | null;
    listings: string | null;
    listingsCount?: number | null;
    images: string | null;
  };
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

export async function fetchSupabaseStatus(): Promise<SupabaseStatusResponse> {
  try {
    const resp = await fetch('/api/supabase/status');
    const data = (await resp.json()) as SupabaseStatusResponse;
    return data;
  } catch {
    return {
      configured: false,
      error: 'Não foi possível comunicar com o servidor para verificar o status do Supabase.',
    };
  }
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
    const resp = await fetch(url);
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
      headers: { 'Content-Type': 'application/json' },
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
    const resp = await fetch('/api/supabase/schema-sql');
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || typeof data?.sql !== 'string') {
      return { error: data?.error || 'Não foi possível carregar o script SQL do Supabase.' };
    }
    return { sql: data.sql };
  } catch {
    return { error: 'Erro de rede ao carregar o script SQL do Supabase.' };
  }
}

