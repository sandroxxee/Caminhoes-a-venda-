import type {
  PoolPublicSnapshot,
  PoolStrategy,
  FailoverAttemptRecord,
} from '../utils/videoAccountPool';
import { getServerAuthHeaders } from './authService';
import {
  buildLocalCreativeStudioPack,
  buildLocalSmartSocialCopy,
  buildLocalPromoKitCaptions,
  buildLocalTruckDescription,
  extractLocalListingFields,
  buildLocalPaidAdsCampaign,
  buildLocalAssistantReply,
} from '../utils/localSmartEngine';

import type { GeminiBackendErrorDiagnostic } from '../utils/videoDebugLogger';
import type { GeminiPoolConnectivityReport } from '../utils/geminiPoolConnectivity';
import type {
  AiArtProposal,
  AiPhotoDiagnosis,
  VehicleLabContextInput,
} from '../creative/aiImageLabEngine';
import type {
  LocalEngineId,
  ColorGradeId,
  SoundtrackId,
} from '../utils/localVideoEngines';
import type { VideoMotionPreset } from '../utils/videoAnimation';
import type {
  AiPdfBlueprint,
  AiPdfLayoutFormat,
  AssistantAttachment,
  AssistantSpecialistMode,
  AssistantThinkingDepth,
  GeneratedSvgIconItem,
  GroundingSource,
  SvgIconStyle,
} from '../utils/aiStudioFreeTools';

export interface GenerateImageOptions {
  prompt: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '4:5' | '3:4' | '9:16';
  model?: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3' | 'gemini-3-pro-image';
  sourceImageDataUrl?: string;
}

export interface GenerateImageResult {
  imageUrl?: string;
  text?: string;
  model?: string;
  error?: string;
  requiresApiKey?: boolean;
  diagnostic?: GeminiBackendErrorDiagnostic | null;
}

export async function generateTruckDescription(promptText: string): Promise<string> {
  try {
    const response = await fetch('/api/gemini/description', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ promptText }),
    });
    if (!response.ok) {
      return buildLocalTruckDescription(promptText);
    }
    const data = await response.json();
    return data.text || buildLocalTruckDescription(promptText);
  } catch {
    return buildLocalTruckDescription(promptText);
  }
}

export async function askGeminiAssistant(question: string): Promise<string> {
  try {
    const response = await fetch('/api/gemini/assistant', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    if (!response.ok) {
      return buildLocalAssistantReply(question);
    }
    const data = await response.json();
    return data.text || buildLocalAssistantReply(question);
  } catch {
    return buildLocalAssistantReply(question);
  }
}

export interface AnimateVideoOptions {
  imageDataUrl: string;
  extraImageDataUrls?: string[];
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  duration?: '5s' | '8s' | '10s';
  resolution?: '720p' | '1080p' | '4k';
  preferredAccountId?: string;
  strategy?: PoolStrategy;
  traceId?: string;
  signal?: AbortSignal;
}

export interface AnimateVideoResult {
  videoUrl?: string;
  mimeType?: string;
  aspectRatio?: '16:9' | '9:16';
  duration?: string;
  resolution?: '720p' | '1080p' | '4k';
  model?: string;
  usedAccountId?: string;
  usedAccountLabel?: string;
  attemptsCount?: number;
  failoverTrail?: FailoverAttemptRecord[];
  pool?: PoolPublicSnapshot;
  latencyMs?: number;
  httpStatus?: number;
  errorCategory?: string;
  diagnostic?: GeminiBackendErrorDiagnostic;
  error?: string;
}

export async function fetchVideoAccountsPool(): Promise<PoolPublicSnapshot | null> {
  try {
    const response = await fetch('/api/gemini/video-accounts', { headers: getServerAuthHeaders() });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function updateVideoPoolStrategy(
  strategy: PoolStrategy
): Promise<PoolPublicSnapshot | null> {
  try {
    const response = await fetch('/api/gemini/video-accounts/strategy', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ strategy }),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function resetVideoPoolCooldowns(): Promise<PoolPublicSnapshot | null> {
  try {
    const response = await fetch('/api/gemini/video-accounts/reset-cooldowns', {
      method: 'POST',
      headers: getServerAuthHeaders(),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function animateImageToVideo(
  options: AnimateVideoOptions
): Promise<AnimateVideoResult> {
  try {
    const response = await fetch('/api/gemini/animate-video', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
    const data = await response.json();
    if (!response.ok) {
      return {
        error: data.error || 'Não foi possível gerar o vídeo a partir da foto.',
        attemptsCount: data.attemptsCount,
        failoverTrail: data.failoverTrail,
        pool: data.pool,
      };
    }
    return {
      videoUrl: data.videoUrl,
      mimeType: data.mimeType,
      aspectRatio: data.aspectRatio,
      duration: data.duration,
      resolution: data.resolution,
      model: data.model,
      usedAccountId: data.usedAccountId,
      usedAccountLabel: data.usedAccountLabel,
      attemptsCount: data.attemptsCount,
      failoverTrail: data.failoverTrail,
      pool: data.pool,
    };
  } catch (error: any) {
    console.error('Erro ao animar foto em vídeo com Gemini:', error);
    return {
      error: error?.message || 'Erro de conexão ao gerar vídeo com o servidor.',
    };
  }
}

export async function generateVehicleImage(options: GenerateImageOptions): Promise<GenerateImageResult> {
  try {
    const response = await fetch('/api/gemini/generate-image', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        error: data?.error || `Não foi possível gerar a imagem (HTTP ${response.status}).`,
        requiresApiKey: Boolean(data?.requiresApiKey),
        diagnostic: data?.diagnostic || null,
      };
    }
    return {
      imageUrl: data.imageUrl,
      text: data.text,
      model: data.model,
    };
  } catch (error: any) {
    console.error('Erro ao gerar imagem com Gemini:', error);
    return {
      error: error?.message || 'Erro de conexão ao gerar imagem.',
      diagnostic: null,
    };
  }
}

export interface SocialCopyAiResult {
  hook?: string;
  photoQuickCaption?: string;
  caption?: string;
  hashtags?: string[];
  model?: string;
  usedPhotoVision?: boolean;
  error?: string;
}

export async function generateSmartSocialCopyWithAi(payload: {
  channel: 'whatsapp' | 'facebook' | 'instagram';
  tone: 'direto' | 'oferta' | 'curto-foto' | 'premium';
  titulo: string;
  marca?: string;
  modelo?: string;
  ano?: string;
  preco?: string;
  quilometragem?: string;
  cidadeEstado?: string;
  specs?: string;
  customHighlight?: string;
  listingUrl?: string;
  contactPhone?: string;
  imageDataUrl?: string;
}): Promise<SocialCopyAiResult> {
  try {
    const response = await fetch('/api/gemini/social-copy', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      return buildLocalSmartSocialCopy(payload);
    }
    const data = await response.json();
    if (!data?.caption) {
      return buildLocalSmartSocialCopy(payload);
    }
    return {
      hook: data.hook,
      photoQuickCaption: data.photoQuickCaption,
      caption: data.caption,
      hashtags: data.hashtags,
      model: data.model,
      usedPhotoVision: data.usedPhotoVision,
    };
  } catch {
    return buildLocalSmartSocialCopy(payload);
  }
}

export interface PromoKitAiChannelOutput {
  channel: 'facebook' | 'instagram' | 'whatsapp';
  headline: string;
  body: string;
  hashtags: string[];
  readyToPaste: string;
}

export interface PromoKitAiResult {
  facebook?: PromoKitAiChannelOutput;
  instagram?: PromoKitAiChannelOutput;
  whatsapp?: PromoKitAiChannelOutput;
  source?: 'ia' | 'local';
  model?: string;
  usedPhotoVision?: boolean;
  error?: string;
}

export async function generatePromoKitCaptionsWithAi(payload: {
  tone: 'direto' | 'oferta' | 'premium';
  title: string;
  priceText?: string;
  subtitle?: string;
  badge?: string;
  whatsapp?: string;
  highlight?: string;
  listingUrl?: string;
  videoFormatLabel?: string;
  imageDataUrl?: string;
}): Promise<PromoKitAiResult> {
  try {
    const response = await fetch('/api/gemini/promo-kit', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      return { ...buildLocalPromoKitCaptions(payload), source: 'local' };
    }
    const data = await response.json();
    if (!data?.whatsapp || !data?.instagram) {
      return { ...buildLocalPromoKitCaptions(payload), source: 'local' };
    }
    return {
      facebook: data.facebook,
      instagram: data.instagram,
      whatsapp: data.whatsapp,
      source: 'ia',
      model: data.model,
      usedPhotoVision: data.usedPhotoVision,
    };
  } catch {
    return { ...buildLocalPromoKitCaptions(payload), source: 'local' };
  }
}

export interface ExtractListingAiResult {
  fields?: Record<string, unknown>;
  model?: string;
  code?: string;
  error?: string;
}

export async function extractListingFromDescriptionWithAi(
  description: string
): Promise<ExtractListingAiResult> {
  try {
    const response = await fetch('/api/gemini/extract-listing', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ description }),
    });
    if (!response.ok) {
      return {
        fields: extractLocalListingFields(description),
        model: 'motor-local',
      };
    }
    const data = await response.json();
    if (!data?.fields) {
      return {
        fields: extractLocalListingFields(description),
        model: 'motor-local',
      };
    }
    return {
      fields: data.fields,
      model: data.model,
    };
  } catch {
    return {
      fields: extractLocalListingFields(description),
      model: 'motor-local',
    };
  }
}

export async function generatePaidAdsCampaignWithAi(
  payload: import('../utils/paidAdsIntelligence').PaidAdsCampaignRequestPayload
): Promise<Partial<import('../utils/paidAdsIntelligence').PaidAdsAiCampaignResult> & { error?: string }> {
  try {
    const response = await fetch('/api/gemini/paid-ads', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      return buildLocalPaidAdsCampaign(payload);
    }
    const data = await response.json();
    if (!data?.metaAds) {
      return buildLocalPaidAdsCampaign(payload);
    }
    return data;
  } catch {
    return buildLocalPaidAdsCampaign(payload);
  }
}

export async function generateCreativeStudioPackWithAi(
  payload: import('../utils/socialCreativeStudio').CreativeStudioAiRequest
): Promise<Partial<import('../utils/socialCreativeStudio').CreativeStudioAiPack> & { error?: string }> {
  try {
    const response = await fetch('/api/gemini/creative-studio', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      return buildLocalCreativeStudioPack(payload);
    }
    const data = await response.json();
    if (!data?.headline) {
      return buildLocalCreativeStudioPack(payload);
    }
    return data;
  } catch {
    return buildLocalCreativeStudioPack(payload);
  }
}

export async function askGeminiAssistantDetailed(question: string): Promise<{
  text: string;
  error?: string;
  diagnostic?: GeminiBackendErrorDiagnostic;
}> {
  try {
    const response = await fetch('/api/gemini/assistant', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        text: buildLocalAssistantReply(question),
        error: data?.error || `Erro HTTP ${response.status} ao consultar o Assistente Gemini.`,
        diagnostic: data?.diagnostic || undefined,
      };
    }
    return {
      text: data?.text || buildLocalAssistantReply(question),
      diagnostic: data?.diagnostic || undefined,
    };
  } catch (err: any) {
    return {
      text: buildLocalAssistantReply(question),
      error: err?.message || 'Erro de conexão ao consultar o Assistente Gemini.',
    };
  }
}

export async function fetchGeminiDiagnostics(): Promise<{
  errors: GeminiBackendErrorDiagnostic[];
} | null> {
  try {
    const response = await fetch('/api/gemini/diagnostics', {
      headers: getServerAuthHeaders(),
    });
    if (!response.ok) return null;
    const data = await response.json().catch(() => null);
    if (!data) return null;
    return {
      errors: Array.isArray(data.errors) ? data.errors : [],
    };
  } catch {
    return null;
  }
}

export async function checkGeminiPoolConnectivity(options?: {
  scope?: 'render' | 'all';
  targetModel?: string;
  forceProbe?: boolean;
  signal?: AbortSignal;
}): Promise<GeminiPoolConnectivityReport | null> {
  try {
    const { signal, ...bodyPayload } = options || {};
    const response = await fetch('/api/gemini/video-accounts/check', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
      signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as GeminiPoolConnectivityReport;
  } catch {
    return null;
  }
}

export interface DirectVideoFreeAiResult {
  ok: boolean;
  model?: string;
  engineId?: LocalEngineId;
  presetId?: VideoMotionPreset['id'];
  colorGradeId?: ColorGradeId;
  soundtrackId?: SoundtrackId;
  overlayBadge?: string;
  directorSummary?: string;
  latencyMs?: number;
  httpStatus?: number;
  error?: string;
  errorCategory?: string;
  diagnostic?: GeminiBackendErrorDiagnostic;
}

export async function directVideoWithFreeAi(payload: {
  imageDataUrl: string;
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  duration?: '5s' | '8s' | '10s';
  resolution?: '720p' | '1080p' | '4k';
  vehicleTitle?: string;
  traceId?: string;
  signal?: AbortSignal;
}): Promise<DirectVideoFreeAiResult> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const { signal, ...bodyPayload } = payload;
    const response = await fetch('/api/gemini/direct-video-4k', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
      signal,
    });
    const latencyMs = Math.round(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        model: data?.model,
        error: data?.error || `Endpoint /api/gemini/direct-video-4k indisponível (HTTP ${response.status}).`,
        latencyMs,
        httpStatus: response.status,
        errorCategory: data?.errorCategory,
        diagnostic: data?.diagnostic || undefined,
      };
    }
    return {
      ok: true,
      model: data?.model,
      engineId: data?.engineId,
      presetId: data?.presetId,
      colorGradeId: data?.colorGradeId,
      soundtrackId: data?.soundtrackId,
      overlayBadge: data?.overlayBadge,
      directorSummary: data?.directorSummary,
      latencyMs,
      httpStatus: response.status,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao consultar o Diretor IA.',
    };
  }
}

export type AnalyzeVehicleImageAiResult =
  | {
      ok: true;
      diagnosis: AiPhotoDiagnosis;
      proposals: AiArtProposal[];
      model?: string;
    }
  | {
      ok: false;
      error: string;
      diagnostic?: GeminiBackendErrorDiagnostic | null;
    };

export async function analyzeVehicleImageWithAi(payload: {
  imageDataUrl: string;
  vehicle: VehicleLabContextInput;
}): Promise<AnalyzeVehicleImageAiResult> {
  try {
    const response = await fetch('/api/gemini/analyze-vehicle-image', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.diagnosis || !Array.isArray(data?.proposals)) {
      return {
        ok: false,
        error: data?.error || `Análise visual IA indisponível no servidor (HTTP ${response.status}).`,
        diagnostic: data?.diagnostic || null,
      };
    }
    return {
      ok: true,
      diagnosis: data.diagnosis,
      proposals: data.proposals,
      model: data.model,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao analisar imagem do veículo.',
      diagnostic: null,
    };
  }
}

export type RefineVehicleArtAiResult =
  | {
      ok: true;
      updatedProposal: AiArtProposal;
      reply: string;
      model?: string;
    }
  | {
      ok: false;
      error: string;
      diagnostic?: GeminiBackendErrorDiagnostic | null;
    };

export async function refineVehicleArtWithAi(payload: {
  imageDataUrl: string;
  vehicle: VehicleLabContextInput;
  currentProposal: AiArtProposal;
  instruction: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<RefineVehicleArtAiResult> {
  try {
    const response = await fetch('/api/gemini/refine-vehicle-art', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.updatedProposal) {
      return {
        ok: false,
        error: data?.error || `Refinamento de arte IA indisponível no servidor (HTTP ${response.status}).`,
        diagnostic: data?.diagnostic || null,
      };
    }
    return {
      ok: true,
      updatedProposal: data.updatedProposal,
      reply: data.reply || 'Ajustes aplicados à proposta.',
      model: data.model,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao refinar arte.',
      diagnostic: null,
    };
  }
}

export interface GeminiStrategistResult {
  ok: boolean;
  text?: string;
  model?: string;
  thinkingLevel?: string;
  usedWebSearch?: boolean;
  usedAttachment?: boolean;
  sources?: GroundingSource[];
  requiresApiKey?: boolean;
  error?: string;
}

export async function askGeminiStrategist(payload: {
  question: string;
  mode: AssistantSpecialistMode;
  thinkingLevel: AssistantThinkingDepth;
  useWebSearch?: boolean;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  attachment?: AssistantAttachment | null;
}): Promise<GeminiStrategistResult> {
  try {
    const response = await fetch('/api/gemini/assistant', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        requiresApiKey: Boolean(data?.requiresApiKey),
        error: data?.error || `Erro HTTP ${response.status} ao consultar a Central de Inteligência.`,
      };
    }
    return {
      ok: true,
      text: typeof data?.text === 'string' ? data.text : '',
      model: data?.model,
      thinkingLevel: data?.thinkingLevel,
      usedWebSearch: Boolean(data?.usedWebSearch),
      usedAttachment: Boolean(data?.usedAttachment),
      sources: Array.isArray(data?.sources) ? data.sources : [],
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao consultar a Central de Inteligência.',
    };
  }
}

export interface GeminiPdfBlueprintResult {
  ok: boolean;
  blueprint?: AiPdfBlueprint;
  model?: string;
  requiresApiKey?: boolean;
  error?: string;
}

export async function generateAiPdfBlueprint(payload: {
  topic: string;
  audience?: string;
  format: AiPdfLayoutFormat;
  accentColor?: string;
  deepReasoning?: boolean;
  attachment?: AssistantAttachment | null;
}): Promise<GeminiPdfBlueprintResult> {
  try {
    const response = await fetch('/api/gemini/pdf-blueprint', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.blueprint) {
      return {
        ok: false,
        requiresApiKey: Boolean(data?.requiresApiKey),
        error: data?.error || `Erro HTTP ${response.status} ao estruturar o PDF.`,
      };
    }
    return {
      ok: true,
      blueprint: data.blueprint as AiPdfBlueprint,
      model: data.model,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao estruturar o PDF com IA.',
    };
  }
}

export interface GeminiSvgIconsResult {
  ok: boolean;
  icons?: GeneratedSvgIconItem[];
  model?: string;
  requiresApiKey?: boolean;
  error?: string;
}

export async function generateAiSvgIcons(payload: {
  concept: string;
  style: SvgIconStyle;
  primaryColor: string;
  secondaryColor: string;
}): Promise<GeminiSvgIconsResult> {
  try {
    const response = await fetch('/api/gemini/svg-icons', {
      method: 'POST',
      headers: { ...getServerAuthHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(data?.icons)) {
      return {
        ok: false,
        requiresApiKey: Boolean(data?.requiresApiKey),
        error: data?.error || `Erro HTTP ${response.status} ao gerar ícones vetoriais.`,
      };
    }
    return {
      ok: true,
      icons: data.icons as GeneratedSvgIconItem[],
      model: data.model,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro de conexão ao gerar ícones vetoriais.',
    };
  }
}



