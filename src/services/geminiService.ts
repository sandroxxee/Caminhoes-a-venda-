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

export interface GenerateImageOptions {
  prompt: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  model?: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-2.1' | 'gemini-3-pro-image';
}

export interface GenerateImageResult {
  imageUrl?: string;
  text?: string;
  model?: string;
  error?: string;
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
    const data = await response.json();
    if (!response.ok) {
      return {
        error: data.error || 'Não foi possível gerar a imagem.',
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

