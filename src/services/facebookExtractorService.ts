import { getServerAuthHeaders } from './authService';
import type { ExtractedFacebookAd, FacebookLinkKind } from '../utils/facebookAdExtractor';

export interface FacebookExtractResponse {
  ok: boolean;
  mode?: 'url' | 'text' | 'screenshot';
  ads: ExtractedFacebookAd[];
  loginWall?: boolean;
  warning?: string;
  sourceUrl?: string;
  sourceKind?: FacebookLinkKind;
  aiUsed?: boolean;
  error?: string;
}

async function postFacebookExtract(payload: Record<string, unknown>): Promise<FacebookExtractResponse> {
  try {
    const res = await fetch('/api/facebook/extract', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        ads: Array.isArray(data?.ads) ? data.ads : [],
        loginWall: Boolean(data?.loginWall),
        warning: typeof data?.warning === 'string' ? data.warning : undefined,
        error: data?.error || `Falha ao extrair anúncio do Facebook (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      mode: data.mode,
      ads: Array.isArray(data.ads) ? data.ads : [],
      loginWall: Boolean(data.loginWall),
      warning: typeof data.warning === 'string' ? data.warning : undefined,
      sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : undefined,
      sourceKind: data.sourceKind,
      aiUsed: Boolean(data.aiUsed),
    };
  } catch (err: any) {
    return {
      ok: false,
      ads: [],
      error: err?.message || 'Erro de conexão com o servidor ao extrair anúncio do Facebook.',
    };
  }
}

export function extractFacebookAdByUrl(url: string, useAi = true): Promise<FacebookExtractResponse> {
  return postFacebookExtract({ mode: 'url', url, useAi });
}

export function extractFacebookAdsByText(text: string, useAi = false): Promise<FacebookExtractResponse> {
  return postFacebookExtract({ mode: 'text', text, useAi });
}

export function extractFacebookAdByScreenshot(
  imageDataUrl: string,
  extraNotes = ''
): Promise<FacebookExtractResponse> {
  return postFacebookExtract({
    mode: 'screenshot',
    imageDataUrl,
    extraNotes,
  });
}
