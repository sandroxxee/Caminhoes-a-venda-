import type { VideoAspectRatio, VideoDuration } from './videoAnimation';
import type { VideoResolution } from './localVideoRenderer';

export type SocialPlatformId = 'facebook' | 'instagram' | 'whatsapp' | 'tiktok' | 'youtube';
export type ExportContainerFormat = 'mp4-h264' | 'mp4-hevc' | 'webm-vp9' | 'mov-prores';
export type ExportResolutionId = '720p' | '1080p' | '1440p' | '4k';
export type FrameRateMode = 'cfr' | 'vfr';
export type ExportAudioCodec = 'aac-128' | 'opus' | 'none';
export type DiagnosticSeverity = 'ok' | 'atencao' | 'erro';
export type ExportVerdict = 'otimizado' | 'atencao' | 'incompativel';
export type TroubleshootingCategory = 'todos' | 'facebook' | 'whatsapp' | 'qualidade';

export interface SafeZoneMargins {
  topPercent: number;
  bottomPercent: number;
  sidePercent: number;
  summary: string;
}

export interface SafeZonePixelMetrics {
  width: number;
  height: number;
  topPx: number;
  bottomPx: number;
  sidePx: number;
  safeWidth: number;
  safeHeight: number;
}

export interface StudioRecommendedPreset {
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  duration: VideoDuration;
  label: string;
}

export interface SocialPlatformVideoSpec {
  id: SocialPlatformId;
  name: string;
  shortName: string;
  placementLabel: string;
  container: string;
  videoCodec: string;
  pixelFormat: string;
  colorSpace: string;
  frameRate: string;
  gopStructure: string;
  audioSpec: string;
  primaryResolution: string;
  secondaryResolution: string;
  aspectRatios: readonly string[];
  recommendedBitrateMbps: { min: number; max: number };
  recommendedDurationSec: { min: number; max: number; sweetSpotLabel: string };
  maxDurationLabel: string;
  maxFileSizeMb: number;
  maxFileSizeLabel: string;
  safeZone: SafeZoneMargins;
  keyRecommendations: readonly string[];
  studioPreset: StudioRecommendedPreset;
}

export interface VideoTroubleshootingItem {
  id: string;
  category: Exclude<TroubleshootingCategory, 'todos'>;
  symptom: string;
  platformContext: string;
  technicalCause: string;
  preventionAndFix: string;
  portalAutoProtection: string;
}

export interface ExportValidationInput {
  platformId: SocialPlatformId;
  container: ExportContainerFormat;
  resolution: ExportResolutionId;
  fps: 24 | 30 | 60;
  frameRateMode: FrameRateMode;
  durationSec: number;
  hasFaststart: boolean;
  pixelFormat: 'yuv420p' | 'yuv444p-10bit';
  audioCodec: ExportAudioCodec;
}

export interface ExportDiagnosticCheck {
  id: string;
  label: string;
  severity: DiagnosticSeverity;
  detail: string;
}

export interface ExportValidationResult {
  verdict: ExportVerdict;
  verdictLabel: string;
  summary: string;
  estimatedSizeMb: number;
  recommendedBitrateMbps: number;
  checks: ExportDiagnosticCheck[];
  okCount: number;
  warnCount: number;
  errorCount: number;
}

export const SOCIAL_VIDEO_PROFILES: readonly SocialPlatformVideoSpec[] = [
  {
    id: 'facebook',
    name: 'Facebook (Reels & Feed)',
    shortName: 'Facebook',
    placementLabel: 'Reels vertical, Feed da Página e Marketplace',
    container: 'MP4 (.mp4) com moov no início (+faststart)',
    videoCodec: 'H.264 (AVC) · High Profile · Level 4.2',
    pixelFormat: 'yuv420p (8-bit 4:2:0 · varredura progressiva)',
    colorSpace: 'BT.709 (Rec.709 padrão SDR)',
    frameRate: '30 fps CFR (Taxa de Quadros Constante)',
    gopStructure: 'Closed GOP a cada 2s (60 quadros a 30 fps)',
    audioSpec: 'AAC-LC Estéreo · 128 kbps · 44,1 kHz',
    primaryResolution: '1080 × 1920 px (9:16 Reels)',
    secondaryResolution: '1080 × 1080 ou 1920 × 1080 px (Feed)',
    aspectRatios: ['9:16 (Reels/Stories)', '4:5 (Feed mobile)', '16:9 (Widescreen)'],
    recommendedBitrateMbps: { min: 5, max: 8 },
    recommendedDurationSec: {
      min: 5,
      max: 90,
      sweetSpotLabel: '7s a 15s (ofertas rápidas) · até 45s (walkaround)',
    },
    maxDurationLabel: 'Reels orgânico sem teto rígido · Anúncios Feed até 241 min',
    maxFileSizeMb: 4096,
    maxFileSizeLabel: 'Até 4 GB (recomendado manter abaixo de 100 MB)',
    safeZone: {
      topPercent: 14,
      bottomPercent: 35,
      sidePercent: 6,
      summary:
        'Evite colocar preço, ano ou telefone nos 35% inferiores (cobertos pela legenda e nome da página) e nos 14% superiores.',
    },
    keyRecommendations: [
      'Sempre exporte em MP4 H.264 com duração finita gravada no contêiner — arquivos WebM de gravador de tela sem duração EBML disparam o erro falso de "mais de 241 minutos".',
      'Use taxa de quadros constante (30 fps CFR). Vídeos em VFR sofrem dessincronia de áudio e engasgos após a recompressão da Meta.',
      'Exporte nativamente em Full HD 1080p entre 5 e 8 Mbps em vez de 4K pesado: evita recompressão agressiva e mantém nitidez em grade, cabine e placas.',
      'Inclua -movflags +faststart para que o vídeo abra instantaneamente no feed móvel sem tela cinza de carregamento.',
    ],
    studioPreset: {
      aspectRatio: '9:16',
      resolution: '1080p',
      duration: '8s',
      label: 'Facebook Reels 1080p · 8s',
    },
  },
  {
    id: 'instagram',
    name: 'Instagram (Reels & Stories)',
    shortName: 'Instagram',
    placementLabel: 'Reels, Stories e Guia Explorar',
    container: 'MP4 (.mp4) + faststart',
    videoCodec: 'H.264 (AVC) · High Profile · Level 4.0–4.2',
    pixelFormat: 'yuv420p (8-bit 4:2:0)',
    colorSpace: 'BT.709 (SDR)',
    frameRate: '30 fps CFR (mínimo 30 fps)',
    gopStructure: 'Closed GOP a cada 2s (60 quadros)',
    audioSpec: 'AAC-LC Estéreo · 128 kbps · 44,1 ou 48 kHz',
    primaryResolution: '1080 × 1920 px (9:16 tela cheia)',
    secondaryResolution: '1080 × 1350 px (4:5 Feed)',
    aspectRatios: ['9:16 (Reels/Stories)', '4:5 (Feed)'],
    recommendedBitrateMbps: { min: 5, max: 8 },
    recommendedDurationSec: {
      min: 5,
      max: 90,
      sweetSpotLabel: '7s a 20s (maior retenção e compartilhamento)',
    },
    maxDurationLabel: 'Reels até 90s (upload nativo) · Stories até 60s por bloco',
    maxFileSizeMb: 1024,
    maxFileSizeLabel: 'Até 1 GB (ideal entre 8 MB e 40 MB)',
    safeZone: {
      topPercent: 14,
      bottomPercent: 35,
      sidePercent: 6,
      summary:
        'A coluna direita (curtir, comentar, enviar) e o rodapé cobrem textos periféricos; mantenha modelo e preço centralizados.',
    },
    keyRecommendations: [
      'Priorize 1080×1920 (9:16) real. Vídeos horizontais publicados no Reels sofrem barras pretas e perdem destaque na tela do celular.',
      'Evite bitrates acima de 12 Mbps: o servidor do Instagram recodifica agressivamente e cria blocos em áreas escuras da cabine.',
      'Use os primeiros 2 segundos com movimento claro no veículo para segurar a atenção no feed silencioso.',
    ],
    studioPreset: {
      aspectRatio: '9:16',
      resolution: '1080p',
      duration: '8s',
      label: 'Instagram Reels 1080p · 8s',
    },
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp (Conversas & Status)',
    shortName: 'WhatsApp',
    placementLabel: 'Envio direto a compradores, Listas e Status 24h',
    container: 'MP4 (.mp4) + faststart',
    videoCodec: 'H.264 (AVC) · Main/High · máxima compatibilidade mobile',
    pixelFormat: 'yuv420p (obrigatório em Android e iOS)',
    colorSpace: 'BT.709',
    frameRate: '30 fps CFR',
    gopStructure: 'Closed GOP a cada 2s (60 quadros)',
    audioSpec: 'AAC-LC · 128 kbps · 44,1 kHz (ou sem áudio para reduzir peso)',
    primaryResolution: '720 × 1280 px ou 1080 × 1920 px (9:16)',
    secondaryResolution: '1280 × 720 px (16:9 leve para 4G)',
    aspectRatios: ['9:16 (Status e visualização vertical)', '16:9 (Detalhamento rápido)'],
    recommendedBitrateMbps: { min: 3, max: 6 },
    recommendedDurationSec: {
      min: 5,
      max: 30,
      sweetSpotLabel: '5s a 15s (carrega instantâneo no 4G de estrada)',
    },
    maxDurationLabel: 'Status até 30s–60s por trecho · Conversa limitado pelo peso',
    maxFileSizeMb: 16,
    maxFileSizeLabel: '16 MB em mídia direta / API (até 2 GB se enviado como Documento)',
    safeZone: {
      topPercent: 12,
      bottomPercent: 22,
      sidePercent: 5,
      summary:
        'No Status do WhatsApp, o campo "Responder" ocupa o rodapé e o nome do vendedor ocupa o topo.',
    },
    keyRecommendations: [
      'Mantenha o arquivo abaixo de 16 MB para envio direto como vídeo reproduzível (evita corte automático ou falha na API/WhatsApp Web).',
      'Para caminhoneiros e compradores em rodovia com sinal 4G instável, 5s a 8s em 720p ou 1080p otimizado abre quase instantaneamente.',
      'Nunca envie WebM ou H.265/HEVC 10-bit: aparelhos Android intermediários exibem tela preta ou recusam a prévia.',
    ],
    studioPreset: {
      aspectRatio: '9:16',
      resolution: '720p',
      duration: '5s',
      label: 'WhatsApp Rápido 720p · 5s',
    },
  },
  {
    id: 'tiktok',
    name: 'TikTok (Orgânico & Vitrine)',
    shortName: 'TikTok',
    placementLabel: 'Feed Para Você (For You) vertical',
    container: 'MP4 (.mp4) + faststart',
    videoCodec: 'H.264 (AVC) · High Profile',
    pixelFormat: 'yuv420p (8-bit 4:2:0)',
    colorSpace: 'BT.709',
    frameRate: '30 fps CFR (ou 60 fps em cenas de alta velocidade)',
    gopStructure: 'Closed GOP a cada 2s',
    audioSpec: 'AAC-LC Estéreo · 128–192 kbps · 44,1 kHz',
    primaryResolution: '1080 × 1920 px (9:16)',
    secondaryResolution: 'Evitar 16:9 no feed principal',
    aspectRatios: ['9:16 (Obrigatório para máxima entrega)'],
    recommendedBitrateMbps: { min: 5, max: 10 },
    recommendedDurationSec: {
      min: 6,
      max: 60,
      sweetSpotLabel: '8s a 20s (alta taxa de conclusão do vídeo)',
    },
    maxDurationLabel: 'Até 10 min (desktop/app), mas curtos convertem melhor',
    maxFileSizeMb: 500,
    maxFileSizeLabel: 'Até 500 MB (desktop até 10 GB)',
    safeZone: {
      topPercent: 12,
      bottomPercent: 32,
      sidePercent: 8,
      summary:
        'A barra de ações à direita e a descrição na base são densas; deixe margem direita reforçada.',
    },
    keyRecommendations: [
      'Use 1080×1920 nativo com trilha ritmada (Batida Comercial) para aumentar tempo médio assistido.',
      'Evite sobrepor múltiplas caixas de texto; uma ficha limpa (modelo, ano e preço) converte melhor.',
    ],
    studioPreset: {
      aspectRatio: '9:16',
      resolution: '1080p',
      duration: '8s',
      label: 'TikTok Vertical 1080p · 8s',
    },
  },
  {
    id: 'youtube',
    name: 'YouTube (Shorts & Vitrine 16:9)',
    shortName: 'YouTube',
    placementLabel: 'Shorts vertical e vídeos horizontais da revenda',
    container: 'MP4 (.mp4) + faststart',
    videoCodec: 'H.264 (AVC) · High Profile · varredura progressiva',
    pixelFormat: 'yuv420p (8-bit 4:2:0)',
    colorSpace: 'BT.709',
    frameRate: '30 fps CFR (ou 60 fps constante)',
    gopStructure: 'Closed GOP a cada 2s (metade do FPS ou 2s fixo)',
    audioSpec: 'AAC-LC Estéreo · 128–192 kbps · 44,1 / 48 kHz',
    primaryResolution: '1920 × 1080 px (16:9 Vitrine)',
    secondaryResolution: '1080 × 1920 px (9:16 Shorts)',
    aspectRatios: ['16:9 (Vitrine horizontal)', '9:16 (YouTube Shorts)'],
    recommendedBitrateMbps: { min: 8, max: 12 },
    recommendedDurationSec: {
      min: 8,
      max: 180,
      sweetSpotLabel: '8s a 30s (Shorts) · 30s a 90s (Apresentação 16:9)',
    },
    maxDurationLabel: 'Shorts até 3 min · Vídeos normais sem limite prático',
    maxFileSizeMb: 4096,
    maxFileSizeLabel: 'Até 256 GB (recomendado < 200 MB para agilidade)',
    safeZone: {
      topPercent: 12,
      bottomPercent: 28,
      sidePercent: 6,
      summary:
        'Em 16:9 quase não há obstrução fixa; em Shorts (9:16), preserve os 28% inferiores para título e canal.',
    },
    keyRecommendations: [
      'Para páginas de anúncio e YouTube em TV/Desktop, 1920×1080 (16:9) ou 2K QHD 1440p preserva detalhes de pneus, chassi e carroceria.',
      'Mantenha o áudio estéreo em AAC com volume equilibrado e espaço de cor BT.709 para evitar desbotamento.',
    ],
    studioPreset: {
      aspectRatio: '16:9',
      resolution: '1080p',
      duration: '8s',
      label: 'YouTube Vitrine 16:9 1080p · 8s',
    },
  },
] as const;

export const VIDEO_TROUBLESHOOTING_ITEMS: readonly VideoTroubleshootingItem[] = [
  {
    id: 'fb-241-min',
    category: 'facebook',
    symptom: 'Facebook exibe "Os vídeos não podem ter mais de 241 minutos de duração"',
    platformContext: 'Facebook Página, Reels e Meta Business Suite',
    technicalCause:
      'Gravadores de navegador (MediaRecorder) exportam arquivos WebM sem gravar o campo binário Duration no cabeçalho EBML. Ao ler duração indefinida/infinita, o validador da Meta rejeita o upload.',
    preventionAndFix:
      'Exportar sempre em MP4 (H.264 + AAC) com duração exata gravada no contêiner e átomo moov no início (+faststart).',
    portalAutoProtection:
      'Ativo automaticamente: o Estúdio aplica correção binária EBML no navegador e finaliza em MP4 H.264/AAC via FFmpeg local antes do download.',
  },
  {
    id: 'black-screen-mobile',
    category: 'whatsapp',
    symptom: 'Vídeo reproduz só o áudio (tela preta) ou dá "formato não suportado" no celular',
    platformContext: 'WhatsApp Android/iOS, Instagram e navegadores móveis',
    technicalCause:
      'Arquivo codificado em yuv444p, perfil 10-bit, HEVC sem suporte de hardware ou dimensões em pixels ímpares (não divisíveis por 2).',
    preventionAndFix:
      'Forçar espaço de subamostragem yuv420p (8-bit 4:2:0), codec H.264 e dimensões estritamente pares.',
    portalAutoProtection:
      'Ativo automaticamente: o pipeline força -pix_fmt yuv420p, libx264 e filtro scale=trunc(iw/2)*2:trunc(ih/2)*2.',
  },
  {
    id: 'vfr-audio-drift',
    category: 'facebook',
    symptom: 'Áudio fora de sincronia ou imagem dando pequenos travamentos no Feed',
    platformContext: 'Facebook, Instagram Reels e editores móveis',
    technicalCause:
      'Taxa de quadros variável (VFR) gerada por captura de tela/canvas sem normalização de timestamps na codificação final.',
    preventionAndFix:
      'Fixar taxa de quadros constante em 30 fps CFR (-vsync cfr -r 30) com intervalo fechado de keyframes a cada 2 segundos (-g 60).',
    portalAutoProtection:
      'Ativo automaticamente: finalização em 30 fps CFR com Closed GOP de 60 quadros e áudio AAC 44,1 kHz estéreo.',
  },
  {
    id: 'whatsapp-16mb-cap',
    category: 'whatsapp',
    symptom: 'WhatsApp corta o vídeo na metade ou impede o envio direto na conversa',
    platformContext: 'WhatsApp App, WhatsApp Web e WhatsApp Business API',
    technicalCause:
      'O limite padrão de envio como mídia nativa é 16 MB. Vídeos longos ou com bitrate muito alto ultrapassam esse teto rapidamente.',
    preventionAndFix:
      'Para envio direto em conversas, usar 5s a 15s em 720p ou 1080p otimizado (abaixo de 16 MB). Se precisar enviar vídeo longo em 2K, anexar como Documento.',
    portalAutoProtection:
      'O Estúdio gera clipes otimizados de 5s a 8s com teto controlado de bitrate (-maxrate 8000k), mantendo vídeos curtos leves para WhatsApp.',
  },
  {
    id: 'washed-out-blur',
    category: 'qualidade',
    symptom: 'Vídeo nítido no computador fica borrado ou com cores lavadas após postar',
    platformContext: 'Facebook, Instagram e YouTube',
    technicalCause:
      'Enviar 4K ou bitrates extremos dispara recompressão severa no servidor social; falta de tags BT.709 altera gama/contraste no iOS e Safari.',
    preventionAndFix:
      'Exportar nativamente em Full HD 1080p, bitrate entre 5 e 8 Mbps, Closed GOP de 2s e metadados de cor Rec.709 (BT.709).',
    portalAutoProtection:
      'Ativo automaticamente: Full HD 1080p como padrão do Estúdio, controle de pico de bitrate e metadados BT.709 gravados no MP4.',
  },
  {
    id: 'safe-zone-cropped',
    category: 'qualidade',
    symptom: 'Preço, modelo ou WhatsApp do caminhão ficam atrás dos botões do Reels/Stories',
    platformContext: 'Facebook Reels, Instagram Reels e TikTok (9:16)',
    technicalCause:
      'Elementos gráficos posicionados nos 35% inferiores (área de legenda/perfil) ou na margem direita (ícones de curtir/compartilhar).',
    preventionAndFix:
      'Centralizar informações críticas na área segura (entre 14% do topo e 65% da altura) e usar o estilo Editorial limpo sem balões volumosos.',
    portalAutoProtection:
      'Os estilos Editorial Cinema e Minimalista do Estúdio evitam blocos poluídos e preservam a leitura do veículo na prévia antes do download.',
  },
] as const;

export const PRE_PUBLISH_CHECKLIST: readonly { id: string; title: string; detail: string }[] = [
  {
    id: 'chk-mp4',
    title: 'Confirmar extensão .mp4 (H.264 + AAC)',
    detail: 'Evita rejeição no Facebook e tela preta em aparelhos Android/iOS.',
  },
  {
    id: 'chk-fps',
    title: 'Taxa constante em 30 fps CFR e GOP de 2s',
    detail: 'Mantém fluidez uniforme e áudio sincronizado após a recompressão da rede.',
  },
  {
    id: 'chk-aspect',
    title: 'Proporção coerente com o canal (9:16 vertical ou 16:9 horizontal)',
    detail: 'Reels, Stories, TikTok e Status pedem 9:16; YouTube e vitrine web pedem 16:9.',
  },
  {
    id: 'chk-safezone',
    title: 'Preço, ano e WhatsApp dentro da zona segura',
    detail: 'Fora dos 14% do topo e dos 35% do rodapé em vídeos verticais.',
  },
  {
    id: 'chk-size',
    title: 'Duração objetiva e peso adequado (abaixo de 16 MB para WhatsApp)',
    detail: 'Clipes entre 5s e 15s retêm mais atenção e carregam rápido no 4G.',
  },
] as const;

export const UNIVERSAL_FFMPEG_COMMAND = [
  'ffmpeg -i entrada.webm',
  '  -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2"',
  '  -c:v libx264 -preset veryfast -crf 20',
  '  -maxrate 8000k -bufsize 16000k',
  '  -pix_fmt yuv420p -profile:v high -level 4.2',
  '  -colorspace bt709 -color_primaries bt709 -color_trc bt709',
  '  -vsync cfr -r 30 -g 60 -keyint_min 60 -sc_threshold 0',
  '  -c:a aac -b:a 128k -ar 44100 -ac 2',
  '  -movflags +faststart saida-redes-sociais.mp4',
].join(' \\\n');

export function getSocialPlatformProfile(id: SocialPlatformId): SocialPlatformVideoSpec {
  return SOCIAL_VIDEO_PROFILES.find((p) => p.id === id) ?? SOCIAL_VIDEO_PROFILES[0];
}

export function filterTroubleshootingItems(
  category: TroubleshootingCategory,
  searchQuery = ''
): VideoTroubleshootingItem[] {
  const q = searchQuery.trim().toLowerCase();
  return VIDEO_TROUBLESHOOTING_ITEMS.filter((item) => {
    if (category !== 'todos' && item.category !== category) return false;
    if (!q) return true;
    const haystack = `${item.symptom} ${item.platformContext} ${item.technicalCause} ${item.preventionAndFix} ${item.portalAutoProtection}`.toLowerCase();
    return haystack.includes(q);
  });
}

export function getSafeZonePixelMetrics(
  platformId: SocialPlatformId,
  orientation: '9:16' | '16:9' = '9:16'
): SafeZonePixelMetrics {
  const profile = getSocialPlatformProfile(platformId);
  if (orientation === '16:9') {
    const width = 1920;
    const height = 1080;
    const topPx = Math.round(height * 0.08);
    const bottomPx = Math.round(height * 0.14);
    const sidePx = Math.round(width * 0.05);
    return {
      width,
      height,
      topPx,
      bottomPx,
      sidePx,
      safeWidth: width - sidePx * 2,
      safeHeight: height - topPx - bottomPx,
    };
  }

  const width = 1080;
  const height = 1920;
  const topPx = Math.round((height * profile.safeZone.topPercent) / 100);
  const bottomPx = Math.round((height * profile.safeZone.bottomPercent) / 100);
  const sidePx = Math.round((width * profile.safeZone.sidePercent) / 100);
  return {
    width,
    height,
    topPx,
    bottomPx,
    sidePx,
    safeWidth: width - sidePx * 2,
    safeHeight: height - topPx - bottomPx,
  };
}

export function estimateExportSizeMb(
  resolution: ExportResolutionId,
  durationSec: number,
  fps: 24 | 30 | 60,
  audioCodec: ExportAudioCodec
): { estimatedSizeMb: number; bitrateMbps: number } {
  const safeDuration = Math.max(1, Math.min(600, Number.isFinite(durationSec) ? durationSec : 8));
  const baseMbpsByRes: Record<ExportResolutionId, number> = {
    '720p': 3.5,
    '1080p': 6.5,
    '1440p': 11.5,
    '4k': 22.0,
  };
  const fpsFactor = fps === 60 ? 1.38 : fps === 24 ? 0.9 : 1.0;
  const videoMbps = Number((baseMbpsByRes[resolution] * fpsFactor).toFixed(1));
  const audioMbps = audioCodec === 'none' ? 0 : 0.128;
  const totalMbps = videoMbps + audioMbps;
  // Megabits per second * seconds / 8 = Megabytes
  const estimatedSizeMb = Number(((totalMbps * safeDuration) / 8).toFixed(1));
  return { estimatedSizeMb, bitrateMbps: videoMbps };
}

export function getOptimalExportConfig(platformId: SocialPlatformId): ExportValidationInput {
  const profile = getSocialPlatformProfile(platformId);
  return {
    platformId,
    container: 'mp4-h264',
    resolution: profile.studioPreset.resolution === '720p' ? '720p' : '1080p',
    fps: 30,
    frameRateMode: 'cfr',
    durationSec: profile.studioPreset.duration === '5s' ? 5 : 8,
    hasFaststart: true,
    pixelFormat: 'yuv420p',
    audioCodec: 'aac-128',
  };
}

export function evaluateVideoExportConfig(input: ExportValidationInput): ExportValidationResult {
  const profile = getSocialPlatformProfile(input.platformId);
  const { estimatedSizeMb, bitrateMbps } = estimateExportSizeMb(
    input.resolution,
    input.durationSec,
    input.fps,
    input.audioCodec
  );
  const checks: ExportDiagnosticCheck[] = [];

  // 1. Container & Codec
  if (input.container === 'mp4-h264') {
    checks.push({
      id: 'container',
      label: 'Formato MP4 + H.264 (AVC)',
      severity: 'ok',
      detail: 'Padrão ouro aceito nativamente por Facebook, Instagram, WhatsApp, TikTok e YouTube.',
    });
  } else if (input.container === 'webm-vp9') {
    checks.push({
      id: 'container',
      label: 'Contêiner WebM detectado',
      severity: 'erro',
      detail:
        'Alto risco de rejeição no Facebook ("mais de 241 minutos" sem metadado EBML) e falha de abertura no WhatsApp/iOS. Converta para MP4 H.264.',
    });
  } else if (input.container === 'mov-prores') {
    checks.push({
      id: 'container',
      label: 'MOV / ProRes muito pesado',
      severity: input.platformId === 'whatsapp' ? 'erro' : 'atencao',
      detail:
        'Arquivos MOV pesados provocam upload lento e recompressão severa; no WhatsApp podem falhar no envio direto. Prefira MP4 H.264.',
    });
  } else {
    checks.push({
      id: 'container',
      label: 'MP4 H.265 (HEVC)',
      severity: input.platformId === 'whatsapp' ? 'erro' : 'atencao',
      detail:
        'Embora Meta/YouTube aceitem HEVC em alguns cenários, aparelhos Android antigos e WhatsApp Web podem apresentar tela preta. H.264 é mais seguro.',
    });
  }

  // 2. Pixel Format
  if (input.pixelFormat === 'yuv420p') {
    checks.push({
      id: 'pixel-format',
      label: 'Espaço de cor yuv420p (8-bit 4:2:0)',
      severity: 'ok',
      detail: 'Decodificação por hardware garantida em celulares Android, iPhone e players web.',
    });
  } else {
    checks.push({
      id: 'pixel-format',
      label: 'Perfil 10-bit / yuv444p incompatível',
      severity: 'erro',
      detail:
        'Perfis 10-bit ou 4:4:4 causam tela preta ou erro de reprodução em aplicativos móveis. Converta sempre para yuv420p.',
    });
  }

  // 3. Frame Rate & CFR/VFR
  if (input.frameRateMode === 'vfr') {
    checks.push({
      id: 'fps-mode',
      label: `${input.fps} fps em modo VFR (variável)`,
      severity: 'erro',
      detail:
        'A Meta exige taxa constante (CFR). Taxa variável gera dessincronia de áudio e engasgos no Facebook/Instagram.',
    });
  } else if (input.fps === 30) {
    checks.push({
      id: 'fps-mode',
      label: '30 fps CFR (Taxa Constante)',
      severity: 'ok',
      detail: 'Taxa mais estável e eficiente em bitrate para anúncios de veículos pesados em redes sociais.',
    });
  } else if (input.fps === 60) {
    checks.push({
      id: 'fps-mode',
      label: '60 fps CFR',
      severity: input.platformId === 'whatsapp' ? 'atencao' : 'ok',
      detail:
        input.platformId === 'whatsapp'
          ? '60 fps aumenta o peso do arquivo no WhatsApp em ~38% sem ganho essencial para fotos animadas. 30 fps CFR é mais leve.'
          : 'Aceito com CFR constante, porém 30 fps entrega nitidez equivalente com arquivo menor e menor compressão da rede.',
    });
  } else {
    checks.push({
      id: 'fps-mode',
      label: '24 fps CFR',
      severity: input.platformId === 'instagram' ? 'atencao' : 'ok',
      detail:
        input.platformId === 'instagram'
          ? 'Instagram Reels recomenda mínimo de 30 fps constantes para movimentos fluidos.'
          : 'Aceito com CFR, mas 30 fps oferece rolagem mais suave em telas de celular.',
    });
  }

  // 4. Resolution
  if (input.resolution === '4k') {
    checks.push({
      id: 'resolution',
      label: 'Resolução 4K (2160p)',
      severity: input.platformId === 'youtube' ? 'ok' : 'atencao',
      detail:
        input.platformId === 'youtube'
          ? 'Excelente para YouTube 16:9, desde que respeite o bitrate.'
          : 'Facebook, Instagram e TikTok reduzem 4K para 1080p no servidor com compressão agressiva. Exportar em 1080p nativo fica mais nítido.',
    });
  } else if (input.resolution === '1080p' || input.resolution === '720p') {
    checks.push({
      id: 'resolution',
      label: input.resolution === '1080p' ? 'Full HD 1080p nativo' : 'HD 720p leve',
      severity: 'ok',
      detail:
        input.resolution === '1080p'
          ? 'Ponto ideal de nitidez sem acionar redimensionamento destrutivo no servidor social.'
          : 'Ótimo equilíbrio para carregamento imediato em 4G e envios leves no WhatsApp.',
    });
  } else {
    checks.push({
      id: 'resolution',
      label: '2K QHD 1440p',
      severity: input.platformId === 'whatsapp' ? 'atencao' : 'ok',
      detail:
        input.platformId === 'whatsapp'
          ? 'Pode inflar o arquivo acima do limite de 16 MB do WhatsApp. Prefira 720p ou 1080p.'
          : 'Ótima nitidez para vitrine; em Reels/Feed, 1080p costuma manter compressão ainda mais previsível.',
    });
  }

  // 5. Faststart
  if (input.hasFaststart) {
    checks.push({
      id: 'faststart',
      label: 'Faststart (+faststart / átomo moov no início)',
      severity: 'ok',
      detail: 'Permite reprodução instantânea em streaming progressivo no Feed e no WhatsApp.',
    });
  } else {
    checks.push({
      id: 'faststart',
      label: 'Sem Faststart (moov no final)',
      severity: 'atencao',
      detail:
        'Sem +faststart, o player precisa baixar o arquivo inteiro antes de iniciar o vídeo, gerando atraso ou tela cinza.',
    });
  }

  // 6. Audio codec
  if (input.audioCodec === 'aac-128') {
    checks.push({
      id: 'audio',
      label: 'Áudio AAC-LC 128 kbps · 44,1 kHz',
      severity: 'ok',
      detail: 'Codec de áudio universal aceito sem recodificação problemática em todas as plataformas.',
    });
  } else if (input.audioCodec === 'none') {
    checks.push({
      id: 'audio',
      label: 'Vídeo sem faixa de áudio',
      severity: 'ok',
      detail: 'Válido e reduz o tamanho do arquivo — especialmente útil para WhatsApp e anúncios curtos.',
    });
  } else {
    checks.push({
      id: 'audio',
      label: 'Áudio Opus (fora do padrão MP4 social)',
      severity: 'erro',
      detail:
        'Opus dentro de MP4/WebM frequentemente fica mudo no iOS, Safari e Facebook. Use AAC-LC 128 kbps.',
    });
  }

  // 7. Duration & File Size
  const { min: minDur, max: maxDur } = profile.recommendedDurationSec;
  if (input.durationSec < 3) {
    checks.push({
      id: 'duration',
      label: `Duração muito curta (${input.durationSec}s)`,
      severity: 'erro',
      detail: 'Vídeos abaixo de 3 segundos são rejeitados ou não exibem informações suficientes do veículo.',
    });
  } else if (input.durationSec > maxDur) {
    checks.push({
      id: 'duration',
      label: `Duração acima do ideal (${input.durationSec}s)`,
      severity: 'atencao',
      detail: `Para ${profile.shortName}, a janela recomendada de retenção é de ${minDur}s a ${maxDur}s (${profile.recommendedDurationSec.sweetSpotLabel}).`,
    });
  } else {
    checks.push({
      id: 'duration',
      label: `Duração ideal (${input.durationSec}s)`,
      severity: 'ok',
      detail: `Dentro da faixa recomendada para ${profile.shortName} (${profile.recommendedDurationSec.sweetSpotLabel}).`,
    });
  }

  if (estimatedSizeMb > profile.maxFileSizeMb) {
    checks.push({
      id: 'filesize',
      label: `Peso estimado (~${estimatedSizeMb} MB) excede o limite de ${profile.maxFileSizeMb} MB`,
      severity: 'erro',
      detail:
        input.platformId === 'whatsapp'
          ? 'Acima de 16 MB o WhatsApp impede envio direto como mídia ou recorta o vídeo. Reduza para 720p/1080p ou encurte a duração.'
          : `Reduza a resolução ou duração para ficar abaixo de ${profile.maxFileSizeMb} MB.`,
    });
  } else {
    checks.push({
      id: 'filesize',
      label: `Peso estimado adequado (~${estimatedSizeMb} MB)`,
      severity: 'ok',
      detail: `Compatível com o limite da plataforma (${profile.maxFileSizeLabel}).`,
    });
  }

  const errorCount = checks.filter((c) => c.severity === 'erro').length;
  const warnCount = checks.filter((c) => c.severity === 'atencao').length;
  const okCount = checks.filter((c) => c.severity === 'ok').length;

  let verdict: ExportVerdict = 'otimizado';
  let verdictLabel = 'Otimizado para Publicação';
  let summary = `Configuração pronta para publicar em ${profile.name} com nitidez preservada e sem risco de rejeição.`;

  if (errorCount > 0) {
    verdict = 'incompativel';
    verdictLabel = 'Alto Risco de Erro ou Rejeição';
    summary = `Encontrados ${errorCount} ponto(s) crítico(s) que podem impedir o upload ou quebrar a exibição em ${profile.name}.`;
  } else if (warnCount > 0) {
    verdict = 'atencao';
    verdictLabel = 'Compatível com Ressalvas';
    summary = `O vídeo tende a subir, mas ${warnCount} ajuste(s) recomendado(s) evitam perda de nitidez ou lentidão.`;
  }

  return {
    verdict,
    verdictLabel,
    summary,
    estimatedSizeMb,
    recommendedBitrateMbps: bitrateMbps,
    checks,
    okCount,
    warnCount,
    errorCount,
  };
}

export function buildStudioPresetRoute(preset: StudioRecommendedPreset): string {
  const params = new URLSearchParams({
    aspect: preset.aspectRatio,
    res: preset.resolution,
    dur: preset.duration,
  });
  return `/animar-video?${params.toString()}`;
}
