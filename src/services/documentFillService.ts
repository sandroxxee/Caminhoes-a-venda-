import { getServerAuthHeaders } from './authService';
import type {
  DocumentFillRequest,
  DocumentFillSubmittedData,
  DocumentFillType,
  PublicDocumentFillView,
} from '../utils/documentFillRequest';

export interface CreateDocumentFillRequestPayload {
  anuncioId: string;
  documentType: DocumentFillType;
  recipientName?: string;
  recipientWhatsapp?: string;
  requestNote?: string;
  askVehicleDocs?: boolean;
  expiresInDays?: number;
  sellerName?: string;
  sellerEmpresa?: string;
  sellerWhatsapp?: string;
}

export async function listDocumentFillRequestsApi(options?: {
  anuncioId?: string;
  documentType?: DocumentFillType;
}): Promise<{ ok: true; requests: DocumentFillRequest[] } | { ok: false; error: string }> {
  try {
    const params = new URLSearchParams();
    if (options?.anuncioId) params.set('anuncioId', options.anuncioId);
    if (options?.documentType) params.set('documentType', options.documentType);
    const qs = params.toString() ? `?${params.toString()}` : '';

    const res = await fetch(`/api/document-requests${qs}`, {
      headers: {
        ...getServerAuthHeaders(),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível carregar as solicitações enviadas no WhatsApp.',
      };
    }
    return {
      ok: true,
      requests: Array.isArray(data?.requests) ? (data.requests as DocumentFillRequest[]) : [],
    };
  } catch {
    return { ok: false, error: 'Erro de conexão ao buscar solicitações de documentos.' };
  }
}

export async function createDocumentFillRequestApi(
  payload: CreateDocumentFillRequestPayload
): Promise<{ ok: true; request: DocumentFillRequest } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/document-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível gerar o link do formulário.',
      };
    }
    return { ok: true, request: data.request as DocumentFillRequest };
  } catch {
    return { ok: false, error: 'Erro de conexão ao gerar link do formulário.' };
  }
}

export async function finalizeDocumentFillRequestApi(
  id: string
): Promise<{ ok: true; request: DocumentFillRequest } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/document-requests/${encodeURIComponent(id)}/finalize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getServerAuthHeaders(),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Não foi possível finalizar a solicitação.' };
    }
    return { ok: true, request: data.request as DocumentFillRequest };
  } catch {
    return { ok: false, error: 'Erro de conexão ao atualizar a solicitação.' };
  }
}

export async function deleteDocumentFillRequestApi(
  id: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/document-requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        ...getServerAuthHeaders(),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data?.error || 'Não foi possível excluir a solicitação.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Erro de conexão ao excluir a solicitação.' };
  }
}

export async function fetchPublicDocumentFillApi(
  token: string
): Promise<{ ok: true; form: PublicDocumentFillView } | { ok: false; error: string; status?: number }> {
  try {
    const res = await fetch(`/api/document-requests/public/${encodeURIComponent(token)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || 'Link de preenchimento inválido ou indisponível.',
        status: res.status,
      };
    }
    return { ok: true, form: data.form as PublicDocumentFillView };
  } catch {
    return { ok: false, error: 'Erro de conexão ao carregar o formulário.' };
  }
}

export async function submitPublicDocumentFillApi(
  token: string,
  payload: Partial<DocumentFillSubmittedData>
): Promise<{ ok: true; form: PublicDocumentFillView } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/document-requests/public/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || 'Não foi possível enviar os seus dados. Verifique os campos.',
      };
    }
    return { ok: true, form: data.form as PublicDocumentFillView };
  } catch {
    return { ok: false, error: 'Erro de conexão ao enviar os dados do formulário.' };
  }
}
