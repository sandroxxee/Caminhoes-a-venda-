export type VideoAspectRatio = '16:9' | '9:16';
export type VideoDuration = '5s' | '8s' | '10s';

export const ALLOWED_VIDEO_ASPECT_RATIOS: readonly VideoAspectRatio[] = ['16:9', '9:16'] as const;
export const ALLOWED_VIDEO_DURATIONS: readonly VideoDuration[] = ['5s', '8s', '10s'] as const;
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export interface VideoMotionPreset {
  id: string;
  label: string;
  shortDesc: string;
  prompt: string;
}

export const VIDEO_MOTION_PRESETS: readonly VideoMotionPreset[] = [
  {
    id: 'orbit-showcase',
    label: 'Giro 360° Comercial',
    shortDesc: 'Câmera suave ao redor do veículo com brilho na lataria',
    prompt:
      'Movimento suave de câmera orbital ao redor do veículo em ângulo cinematográfico, luz natural destacando a pintura, cromados e rodas, estabilidade profissional de comercial automotivo.',
  },
  {
    id: 'highway-motion',
    label: 'Estrada ao Entardecer',
    shortDesc: 'Faróis acesos, céu dourado e sensação de movimento',
    prompt:
      'Câmera acompanhando o veículo em movimento fluido com faróis LED acesos, reflexos quentes de pôr do sol na cabine e leve desfoque cinematográfico ao fundo.',
  },
  {
    id: 'detail-push',
    label: 'Zoom nos Detalhes',
    shortDesc: 'Aproximação lenta destacando cabine, grade e acabamento',
    prompt:
      'Aproximação lenta e estável de câmera (dolly-in) destacando a dianteira, grade frontal e cabine do veículo, iluminação nítida e realista de concessionária premium.',
  },
  {
    id: 'reels-dynamic',
    label: 'Vitrine Dinâmica Social',
    shortDesc: 'Enquadramento impactante para WhatsApp, Reels e TikTok',
    prompt:
      'Travelling dinâmico e elegante revelando toda a imponência do veículo, iluminação vibrante com contraste equilibrado e movimento contínuo de câmera ideal para redes sociais.',
  },
] as const;

export interface ParsedImageData {
  mimeType: string;
  base64Data: string;
}

/**
 * Extracts normalized MIME type and raw base64 payload from a data URL.
 */
export function parseImageDataUrl(dataUrl: string): ParsedImageData | null {
  if (typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  const match = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;

  const rawMime = match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(rawMime)) return null;

  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const base64Data = match[2].replace(/\s+/g, '');
  if (base64Data.length < 16) return null;

  return { mimeType, base64Data };
}

export interface AnimateVideoRawInput {
  imageDataUrl?: string;
  imageBase64?: string;
  mimeType?: string;
  prompt?: string;
  aspectRatio?: string;
  duration?: string;
}

export interface ValidatedAnimateVideoInput {
  mimeType: string;
  base64Data: string;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
}

export type ValidationResult =
  | { ok: true; value: ValidatedAnimateVideoInput }
  | { ok: false; error: string };

/**
 * Validates and normalizes an image-to-video request payload on both client and server.
 */
export function validateAnimateVideoRequest(input: AnimateVideoRawInput): ValidationResult {
  let mimeType = '';
  let base64Data = '';

  if (input.imageDataUrl) {
    const parsed = parseImageDataUrl(input.imageDataUrl);
    if (!parsed) {
      return {
        ok: false,
        error: 'Imagem inválida. Envie uma foto nos formatos JPG, PNG ou WebP.',
      };
    }
    mimeType = parsed.mimeType;
    base64Data = parsed.base64Data;
  } else if (input.imageBase64 && input.mimeType) {
    const rawMime = input.mimeType.toLowerCase().trim();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(rawMime)) {
      return {
        ok: false,
        error: 'Formato de imagem não suportado. Utilize JPG, PNG ou WebP.',
      };
    }
    const clean = input.imageBase64.replace(/\s+/g, '');
    if (clean.length < 16) {
      return {
        ok: false,
        error: 'Arquivo de imagem vazio ou corrompido.',
      };
    }
    mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    base64Data = clean;
  } else {
    return {
      ok: false,
      error: 'Selecione ou envie uma foto do veículo antes de gerar o vídeo.',
    };
  }

  const ratio = (input.aspectRatio || '16:9').trim() as VideoAspectRatio;
  if (!ALLOWED_VIDEO_ASPECT_RATIOS.includes(ratio)) {
    return {
      ok: false,
      error: 'Proporção inválida. Escolha 16:9 (Horizontal) ou 9:16 (Vertical).',
    };
  }

  const duration = (input.duration || '5s').trim() as VideoDuration;
  if (!ALLOWED_VIDEO_DURATIONS.includes(duration)) {
    return {
      ok: false,
      error: 'Duração inválida. Escolha entre 5s, 8s ou 10s.',
    };
  }

  const trimmedPrompt = (input.prompt || '').trim();
  const prompt =
    trimmedPrompt.length >= 4
      ? trimmedPrompt
      : VIDEO_MOTION_PRESETS[0].prompt;

  return {
    ok: true,
    value: {
      mimeType,
      base64Data,
      prompt,
      aspectRatio: ratio,
      duration,
    },
  };
}

/**
 * Builds the final video animation instruction combining preset and user text.
 */
export function buildTruckVideoPrompt(userPrompt: string, presetId?: string): string {
  const custom = userPrompt.trim();
  if (custom.length > 0) return custom;
  const preset = VIDEO_MOTION_PRESETS.find((p) => p.id === presetId) ?? VIDEO_MOTION_PRESETS[0];
  return preset.prompt;
}

/**
 * Maps Gemini API error codes/messages to clear, actionable Portuguese UI guidance.
 */
export function classifyGeminiVideoError(statusCode?: number, rawMessage?: string): string {
  const msg = (rawMessage || '').toLowerCase();

  if (msg.includes('gemini_api_key') || msg.includes('não configurada')) {
    return 'Chave GEMINI_API_KEY não configurada. Adicione uma chave paga em Settings > Secrets para gerar vídeos com o modelo gemini-omni-1.2-flash.';
  }
  if (statusCode === 403 || msg.includes('permission_denied') || msg.includes('api_key_invalid')) {
    return 'Permissão negada ou chave de API inválida. Verifique sua chave paga do Gemini em Settings > Secrets.';
  }
  if (statusCode === 429 || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return 'Limite de cota atingido ou chave gratuita detectada. O modelo gemini-omni-1.2-flash requer uma chave paga com faturamento ativo em Settings > Secrets.';
  }
  if (statusCode === 404 || msg.includes('not_found')) {
    return 'O modelo gemini-omni-1.2-flash não está disponível para esta chave de API. Verifique suas permissões em Settings > Secrets.';
  }
  if (msg.includes('timeout') || msg.includes('timed out') || msg.includes('abort')) {
    return 'A geração do vídeo demorou mais que o tempo limite. Tente novamente com uma duração menor (5s) ou foto mais leve.';
  }

  return rawMessage && rawMessage.trim().length > 0
    ? rawMessage
    : 'Não foi possível gerar o vídeo no momento. Verifique sua chave de API paga em Settings > Secrets e tente novamente.';
}
