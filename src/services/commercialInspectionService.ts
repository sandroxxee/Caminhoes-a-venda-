import { getServerAuthHeaders } from './authService';
import type {
  CommercialInspectionReport,
  InspectionAiReviewPacket,
  InspectionVersionSnapshot,
} from '../utils/commercialInspection';

const LOCAL_DRAFT_PREFIX = 'cav_inspection_draft_v1::';

export interface InspectionListApiResult {
  ok: boolean;
  reports: CommercialInspectionReport[];
  storageMode?: string;
  error?: string;
}

export interface InspectionSaveApiResult {
  ok: boolean;
  report?: CommercialInspectionReport;
  storageMode?: string;
  error?: string;
}

export interface InspectionEmitApiResult {
  ok: boolean;
  report?: CommercialInspectionReport;
  version?: InspectionVersionSnapshot;
  error?: string;
}

export interface InspectionAiAssistApiResult {
  ok: boolean;
  review?: InspectionAiReviewPacket;
  requiresApiKey?: boolean;
  error?: string;
}

export async function listInspectionReportsApi(anuncioId?: string): Promise<InspectionListApiResult> {
  try {
    const query = anuncioId ? `?anuncioId=${encodeURIComponent(anuncioId)}` : '';
    const res = await fetch(`/api/inspection-reports${query}`, {
      headers: getServerAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        reports: [],
        error: data?.error || `Não foi possível carregar os laudos (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      reports: Array.isArray(data?.reports) ? data.reports : [],
      storageMode: data?.storageMode,
    };
  } catch (err: any) {
    return {
      ok: false,
      reports: [],
      error: err?.message || 'Erro de conexão ao consultar histórico de laudos.',
    };
  }
}

export async function saveInspectionReportApi(
  report: CommercialInspectionReport
): Promise<InspectionSaveApiResult> {
  try {
    const res = await fetch('/api/inspection-reports', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.report) {
      return {
        ok: false,
        error: data?.error || `Não foi possível salvar o laudo (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      report: data.report as CommercialInspectionReport,
      storageMode: data.storageMode,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao salvar o laudo.',
    };
  }
}

export async function emitInspectionVersionApi(
  report: CommercialInspectionReport,
  emitidoPorNome?: string
): Promise<InspectionEmitApiResult> {
  try {
    // Ensure report exists on server first
    const saved = await saveInspectionReportApi(report);
    if (!saved.ok || !saved.report) {
      return { ok: false, error: saved.error || 'Falha ao salvar o laudo antes da emissão.' };
    }

    const res = await fetch(`/api/inspection-reports/${encodeURIComponent(saved.report.id)}/emit`, {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ report: saved.report, emitidoPorNome }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.report) {
      return {
        ok: false,
        error: data?.error || `Não foi possível emitir versão do laudo (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      report: data.report as CommercialInspectionReport,
      version: data.version as InspectionVersionSnapshot | undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao emitir versão do laudo.',
    };
  }
}

export async function deleteInspectionReportApi(
  reportId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/inspection-reports/${encodeURIComponent(reportId)}`, {
      method: 'DELETE',
      headers: getServerAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || `Não foi possível excluir o laudo (HTTP ${res.status}).`,
      };
    }
    return { ok: true };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao excluir o laudo.',
    };
  }
}

export interface InspectionVisionPhotoPart {
  photoId: string;
  categoria: string;
  legenda?: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
}

/**
 * Converts up to 6 selected listing/complementary photos into compact JPEG base64 parts
 * for server-side Gemini Vision multimodal inspection.
 */
export async function preparePhotoPartsForVision(
  photos: CommercialInspectionReport['fotografias']
): Promise<InspectionVisionPhotoPart[]> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return [];
  const selected = photos.filter((p) => p.incluirNoLaudo).slice(0, 6);
  const parts: InspectionVisionPhotoPart[] = [];

  for (const photo of selected) {
    const cleanUrl = (photo.url || '').trim();
    if (!cleanUrl) continue;

    // Fast path for already-compact data URLs
    const dataMatch = cleanUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (dataMatch && dataMatch[2].length <= 450_000) {
      parts.push({
        photoId: photo.id,
        categoria: photo.categoria,
        legenda: photo.legenda,
        mimeType: dataMatch[1].toLowerCase() as 'image/jpeg' | 'image/png' | 'image/webp',
        base64Data: dataMatch[2].replace(/\s+/g, ''),
      });
      continue;
    }

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('timeout')), 5000);
        img.onload = () => {
          window.clearTimeout(timer);
          resolve();
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('load error'));
        };
        img.src = cleanUrl;
      });

      const natW = img.naturalWidth || 800;
      const natH = img.naturalHeight || 600;
      const maxDim = 768;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(natW * scale));
      canvas.height = Math.max(1, Math.round(natH * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      canvas.width = 0;
      canvas.height = 0;

      const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      if (base64Data.length > 0 && base64Data.length <= 600_000) {
        parts.push({
          photoId: photo.id,
          categoria: photo.categoria,
          legenda: photo.legenda,
          mimeType: 'image/jpeg',
          base64Data,
        });
      }
    } catch {
      // Skip photos that cannot be read via canvas CORS
    }
  }

  return parts;
}

export async function requestInspectionAiAssistApi(
  report: CommercialInspectionReport,
  photoParts?: InspectionVisionPhotoPart[]
): Promise<InspectionAiAssistApiResult> {
  try {
    const res = await fetch('/api/inspection-reports/ai-assist', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ report, photoParts }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.review) {
      return {
        ok: false,
        requiresApiKey: Boolean(data?.requiresApiKey),
        error: data?.error || `Assistente IA indisponível no momento (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      review: data.review as InspectionAiReviewPacket,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao consultar o assistente IA.',
    };
  }
}

export function saveLocalInspectionDraftBackup(
  userId: string,
  anuncioId: string,
  report: CommercialInspectionReport
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      `${LOCAL_DRAFT_PREFIX}${userId}::${anuncioId}`,
      JSON.stringify(report)
    );
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalInspectionDraftBackup(
  userId: string,
  anuncioId: string
): CommercialInspectionReport | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_DRAFT_PREFIX}${userId}::${anuncioId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CommercialInspectionReport;
    if (parsed && typeof parsed === 'object' && parsed.anuncioId === anuncioId) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLocalInspectionDraftBackup(userId: string, anuncioId: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${LOCAL_DRAFT_PREFIX}${userId}::${anuncioId}`);
  } catch {
    // ignore
  }
}
