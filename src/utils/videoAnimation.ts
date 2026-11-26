export type VideoAspectRatio = '16:9' | '9:16';
export type VideoDuration = '5s' | '8s' | '10s';
export type VideoAiResolution = '720p' | '1080p' | '4k';

export const ALLOWED_VIDEO_ASPECT_RATIOS: readonly VideoAspectRatio[] = ['16:9', '9:16'] as const;
export const ALLOWED_VIDEO_DURATIONS: readonly VideoDuration[] = ['5s', '8s', '10s'] as const;
export const ALLOWED_VIDEO_RESOLUTIONS: readonly VideoAiResolution[] = [
  '720p',
  '1080p',
  '4k',
] as const;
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
    id: 'depth-parallax-3d',
    label: 'Profundidade 3D (Parallax 2.5D)',
    shortDesc: 'Mapa de profundidade local + deslocamento 3D em camadas com overscan',
    prompt:
      'Efeito cinematográfico de Profundidade 3D (Parallax 2.5D) com separação real entre o caminhão em primeiro plano e o cenário ao fundo, órbita suave horizontal e vertical da câmera com zoom progressivo sutil e reflexos naturais.',
  },
  {
    id: 'cinematic-ken-burns',
    label: 'Cinematic Ken Burns (Drone)',
    shortDesc: 'Zoom constante + rotação 3D sutil estilo voo de drone',
    prompt:
      'Tomada cinematográfica estilo voo de drone com zoom lento constante combinado com leve rotação 3D da câmera ao redor do caminhão; luzes de farol acesas, reflexos do céu e asfalto deslizando suavemente com estabilização profissional.',
  },
  {
    id: 'highway-motion',
    label: 'Rodovia & Movimento Real',
    shortDesc: 'Caminhão rodando + câmera acompanhando + reflexos dourados',
    prompt:
      'O caminhão da foto avança com movimento real e fluido pela rodovia ao entardecer, rodas girando continuamente, suspensão trabalhando suavemente e faróis LED acesos, enquanto a câmera cinematográfica acompanha em tracking shot lateral baixo; reflexos vivos do céu dourado, nuvens e asfalto deslizam pela pintura metálica, para-brisa e cromados com nitidez fotorrealista.',
  },
  {
    id: 'orbit-showcase',
    label: 'Showroom Reflexos 360°',
    shortDesc: 'Faróis ligando + câmera orbital + brilho nos cromados',
    prompt:
      'Câmera orbital cinematográfica gira suavemente ao redor do caminhão enquanto os faróis DRL LED acendem progressivamente, o motor vibra sutilmente e faixas de luz de estúdio e nuvens refletem em movimento contínuo sobre a pintura espelhada, grade cromada, para-brisa e piso polido.',
  },
  {
    id: 'reels-dynamic',
    label: 'Reels Impacto Dinâmico',
    shortDesc: 'Câmera dinâmica + veículo em ação + contraste cinema',
    prompt:
      'Travelling cinematográfico dinâmico em ângulo heroico enquanto o caminhão acelera suavemente com rodas em rotação, luzes frontais acesas e ambiente em movimento ao fundo; reflexos nítidos e especulares percorrem a lataria, vidros e rodas cromadas com qualidade de comercial automotivo.',
  },
  {
    id: 'detail-push',
    label: 'Close Premium Cabine',
    shortDesc: 'Dolly-in na dianteira + reflexos vivos no vidro e grade',
    prompt:
      'Aproximação cinematográfica lenta (dolly-in) destacando a dianteira, grade cromada e cabine do caminhão enquanto o veículo entra em movimento sutil, faróis LED pulsam suavemente e reflexos naturais do céu e luz ambiente deslizam em alta definição pela pintura e para-brisa.',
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
  extraImageDataUrls?: string[];
  imageBase64?: string;
  mimeType?: string;
  prompt?: string;
  aspectRatio?: string;
  duration?: string;
  resolution?: string;
}

export interface ValidatedAnimateVideoInput {
  mimeType: string;
  base64Data: string;
  extraImages: ParsedImageData[];
  prompt: string;
  aspectRatio: VideoAspectRatio;
  duration: VideoDuration;
  resolution: VideoAiResolution;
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

  const rawResolution = (input.resolution || '1080p').trim().toLowerCase() as VideoAiResolution;
  if (!ALLOWED_VIDEO_RESOLUTIONS.includes(rawResolution)) {
    return {
      ok: false,
      error: 'Resolução inválida. Escolha 720p, 1080p ou 4k.',
    };
  }

  const extraImages: ParsedImageData[] = [];
  if (Array.isArray(input.extraImageDataUrls)) {
    for (const rawExtra of input.extraImageDataUrls.slice(0, 3)) {
      const parsed = parseImageDataUrl(rawExtra);
      if (parsed) {
        extraImages.push(parsed);
      }
    }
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
      extraImages,
      prompt,
      aspectRatio: ratio,
      duration,
      resolution: rawResolution,
    },
  };
}

/**
 * Builds the base video animation instruction combining preset and user text.
 */
export function buildTruckVideoPrompt(userPrompt: string, presetId?: string): string {
  const custom = userPrompt.trim();
  if (custom.length > 0) return custom;
  const preset = VIDEO_MOTION_PRESETS.find((p) => p.id === presetId) ?? VIDEO_MOTION_PRESETS[0];
  return preset.prompt;
}

/**
 * Enriches the video prompt with explicit automotive cinematography directives:
 * - Dual simultaneous motion (BOTH the truck/environment AND the camera move smoothly)
 * - Photorealistic dynamic reflections on paint, chrome, windshield, and ground
 * - Maximum image sharpness and strict fidelity to the real vehicle in the reference photo(s)
 */
export function buildDualMotionCinemaPrompt(options: {
  basePrompt: string;
  extraPhotosCount?: number;
}): string {
  const core = (options.basePrompt || VIDEO_MOTION_PRESETS[0].prompt).trim();
  const multiAngleNote =
    options.extraPhotosCount && options.extraPhotosCount > 0
      ? ` Use all ${options.extraPhotosCount + 1} reference photos strictly as multiple angles of the exact same truck so bodywork, decals, wheels, and cab details stay 100% consistent.`
      : '';

  return [
    core,
    'Direção cinematográfica obrigatória: movimento real e simultâneo de ambos — tanto o caminhão/ambiente em ação (rodas girando, suspensão natural, faróis/DRL acesos, nuvens e cenário vivos) quanto a câmera cinematográfica estabilizada (tracking/dolly/órbita suave).',
    'Reflexos fotorrealistas contínuos e fisicamente coerentes deslizando sobre pintura metálica, vidros, retrovisores, grade cromada e piso/asfalto.',
    'Qualidade máxima de imagem comercial automotiva: foco óptico ultra-nítido, texturas reais, cores equilibradas, iluminação cinematográfica limpa e fidelidade absoluta ao caminhão da foto original (sem distorcer emblemas, placa, cabine ou geometria).',
    multiAngleNote.trim(),
  ]
    .filter(Boolean)
    .join(' ');
}

export function getAiResolutionDimensionsLabel(
  aspectRatio: VideoAspectRatio,
  resolution: VideoAiResolution
): string {
  if (resolution === '4k') {
    return aspectRatio === '9:16' ? '2160×3840' : '3840×2160';
  }
  if (resolution === '720p') {
    return aspectRatio === '9:16' ? '720×1280' : '1280×720';
  }
  return aspectRatio === '9:16' ? '1080×1920' : '1920×1080';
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
