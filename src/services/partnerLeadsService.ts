import { getServerAuthHeaders } from './authService';
import type {
  PartnerLeadCreateInput,
  PartnerLeadRecord,
  PartnerLeadServiceType,
  PartnerLeadStatus,
  PartnerLeadSummary,
  PartnerLeadUpdateInput,
} from '../utils/partnerLeads';

export interface SubmitPartnerLeadResult {
  ok: boolean;
  id?: string;
  protocolo?: string;
  serviceType?: PartnerLeadServiceType;
  lgpdConsentAt?: string;
  storageMode?: 'local_file';
  error?: string;
}

export interface FetchPartnerLeadsResult {
  ok: boolean;
  leads: PartnerLeadRecord[];
  summary?: PartnerLeadSummary;
  storageMode?: 'local_file';
  statusCode?: number;
  error?: string;
}

export interface UpdatePartnerLeadResult {
  ok: boolean;
  lead?: PartnerLeadRecord;
  error?: string;
}

export async function submitPartnerLeadApi(
  payload: PartnerLeadCreateInput
): Promise<SubmitPartnerLeadResult> {
  try {
    const resp = await fetch('/api/partner-leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as SubmitPartnerLeadResult;
    if (!resp.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível enviar sua solicitação de cotação.',
      };
    }
    return { ...data, ok: true };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão com o servidor ao enviar sua solicitação.',
    };
  }
}

export async function fetchPartnerLeadsApi(filters?: {
  serviceType?: PartnerLeadServiceType | 'todos';
  status?: PartnerLeadStatus | 'todos';
}): Promise<FetchPartnerLeadsResult> {
  try {
    const params = new URLSearchParams();
    if (filters?.serviceType && filters.serviceType !== 'todos') {
      params.set('serviceType', filters.serviceType);
    }
    if (filters?.status && filters.status !== 'todos') {
      params.set('status', filters.status);
    }
    const qs = params.toString() ? `?${params.toString()}` : '';
    const resp = await fetch(`/api/partner-leads${qs}`, {
      headers: {
        ...getServerAuthHeaders(),
      },
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<FetchPartnerLeadsResult>;
    if (!resp.ok) {
      return {
        ok: false,
        leads: [],
        statusCode: resp.status,
        error: data.error || 'Não foi possível carregar os leads de parceiros.',
      };
    }
    return {
      ok: true,
      leads: Array.isArray(data.leads) ? data.leads : [],
      summary: data.summary,
      storageMode: data.storageMode,
      statusCode: resp.status,
    };
  } catch {
    return {
      ok: false,
      leads: [],
      error: 'Erro de conexão ao consultar os leads de parceiros.',
    };
  }
}

export async function updatePartnerLeadApi(
  id: string,
  payload: PartnerLeadUpdateInput
): Promise<UpdatePartnerLeadResult> {
  try {
    const resp = await fetch(`/api/partner-leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => ({}))) as UpdatePartnerLeadResult;
    if (!resp.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível atualizar o status do lead.',
      };
    }
    return { ok: true, lead: data.lead };
  } catch {
    return {
      ok: false,
      error: 'Erro de conexão ao atualizar o lead.',
    };
  }
}
