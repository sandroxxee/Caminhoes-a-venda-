import QRCode from 'qrcode';
import type { TruckItem } from '../types';
import { formatBRL } from './massBroadcast';
import { patchWebmDurationBlob } from './videoContainerFixer';
import {
  drawConcessionariaVitrinePoster,
  type VitrineSpecEntry,
} from './concessionariaVitrineRenderer';
import {
  drawShowroomObsidianFrame,
  drawFeiraoOfertaFrame,
  drawVitrineClaraFrame,
  drawCinemaFullFrame,
  drawCatalogoMosaicoFrame,
  type ThemeSharedHelpers,
} from './creativeThemeRenderers';
import {
  classifyImplementIcon,
  drawTruckSpecVectorIcon,
  inferImplementFromTruckText,
  isFuelSpecText,
  type TruckSpecIconKind,
} from './truckSpecIcons';
import { analyzePhotoSubjectFocus } from './smartPhotoFraming';
import {
  computeTruckPhotoFilterCss,
  clampPhotoZoom,
  clampPhotoOffset,
  drawAttentionRibbonBadge,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
} from '../creative/truckVisibilityEnhance';

export type CreativeFormatId =
  | 'status-reels'
  | 'insta-square'
  | 'insta-portrait'
  | 'whatsapp-wide';

export type CreativeThemeId =
  | 'concessionaria-ouro'
  | 'showroom-obsidian'
  | 'oferta-whatsapp'
  | 'vitrine-clara'
  | 'cinema-full'
  | 'catalogo-mosaico';

export type CreativeObjectiveId =
  | 'venda-rapida'
  | 'abaixo-fipe'
  | 'revenda-premium'
  | 'financiamento';

export interface CreativeFormatSpec {
  id: CreativeFormatId;
  label: string;
  shortLabel: string;
  ratioLabel: string;
  channelHint: string;
  width: number;
  height: number;
  videoWidth?: number;
  videoHeight?: number;
  supportsVideo: boolean;
}

export const CREATIVE_FORMATS: readonly CreativeFormatSpec[] = [
  {
    id: 'status-reels',
    label: 'Status & Reels',
    shortLabel: 'Status / Reels',
    ratioLabel: '9:16',
    channelHint: 'WhatsApp Status · Instagram Reels · Stories',
    width: 1080,
    height: 1920,
    videoWidth: 1080,
    videoHeight: 1920,
    supportsVideo: true,
  },
  {
    id: 'insta-square',
    label: 'Instagram Quadrado',
    shortLabel: 'Instagram 1:1',
    ratioLabel: '1:1',
    channelHint: 'Instagram Feed · Grupos WhatsApp · Facebook',
    width: 1080,
    height: 1080,
    supportsVideo: false,
  },
  {
    id: 'insta-portrait',
    label: 'Feed Retrato',
    shortLabel: 'Feed 4:5',
    ratioLabel: '4:5',
    channelHint: 'Máxima área vertical no Feed do Instagram',
    width: 1080,
    height: 1350,
    supportsVideo: false,
  },
  {
    id: 'whatsapp-wide',
    label: 'Card WhatsApp',
    shortLabel: 'WhatsApp 16:9',
    ratioLabel: '16:9',
    channelHint: 'Envio direto no WhatsApp · Lista de transmissão',
    width: 1200,
    height: 675,
    supportsVideo: false,
  },
] as const;

export interface CreativeThemeSpec {
  id: CreativeThemeId;
  label: string;
  description: string;
  bgPrimary: string;
  bgSecondary: string;
  surface: string;
  textPrimary: string;
  textMuted: string;
  defaultAccent: string;
  isLight: boolean;
}

export const CREATIVE_THEMES: readonly CreativeThemeSpec[] = [
  {
    id: 'concessionaria-ouro',
    label: 'Concessionária Premium',
    description: 'Topo azul curvo, faixa dourada de preço, galeria 3 fotos e botão WhatsApp verde',
    bgPrimary: '#04122d',
    bgSecondary: '#0a2458',
    surface: '#0b3b9e',
    textPrimary: '#ffffff',
    textMuted: '#dbeafe',
    defaultAccent: '#eab308',
    isLight: false,
  },
  {
    id: 'showroom-obsidian',
    label: 'Showroom Executivo',
    description: 'Obsidiana com filetes champanhe, grade técnica 2×2 e dock metálico de luxo',
    bgPrimary: '#060c1a',
    bgSecondary: '#0f1c36',
    surface: '#111d34',
    textPrimary: '#ffffff',
    textMuted: '#cbd5e1',
    defaultAccent: '#eab308',
    isLight: false,
  },
  {
    id: 'oferta-whatsapp',
    label: 'Feirão de Oferta',
    description: 'Cortes diagonais de alto impacto, selo feirão, placa inclinada e mega-preço',
    bgPrimary: '#09152e',
    bgSecondary: '#10244d',
    surface: '#132a57',
    textPrimary: '#ffffff',
    textMuted: '#dbeafe',
    defaultAccent: '#22c55e',
    isLight: false,
  },
  {
    id: 'vitrine-clara',
    label: 'Vitrine Editorial',
    description: 'Editorial claro de revista automotiva, moldura branca e rodapé marinho premium',
    bgPrimary: '#f8fafc',
    bgSecondary: '#eef2f7',
    surface: '#ffffff',
    textPrimary: '#0f172a',
    textMuted: '#475569',
    defaultAccent: '#1877f2',
    isLight: true,
  },
  {
    id: 'cinema-full',
    label: 'Foto Cheia Cinema',
    description: 'Pôster cinematográfico ponta a ponta com HUD de vidro fosco e miniaturas aéreas',
    bgPrimary: '#050914',
    bgSecondary: '#0c162b',
    surface: '#0b1427',
    textPrimary: '#ffffff',
    textMuted: '#e2e8f0',
    defaultAccent: '#38bdf8',
    isLight: false,
  },
  {
    id: 'catalogo-mosaico',
    label: 'Catálogo Multi-Fotos',
    description: 'Colagem Bento numerada (01–04) com até 4 ângulos reais e faixa técnica âmbar',
    bgPrimary: '#081020',
    bgSecondary: '#111e38',
    surface: '#142342',
    textPrimary: '#ffffff',
    textMuted: '#cbd5e1',
    defaultAccent: '#f97316',
    isLight: false,
  },
] as const;

export const CREATIVE_ACCENT_SWATCHES = [
  { hex: '#eab308', label: 'Ouro' },
  { hex: '#22c55e', label: 'Verde WhatsApp' },
  { hex: '#1877f2', label: 'Azul Portal' },
  { hex: '#f97316', label: 'Laranja Oferta' },
  { hex: '#38bdf8', label: 'Ciano Técnico' },
  { hex: '#ef4444', label: 'Vermelho Feirão' },
] as const;

export const CREATIVE_OBJECTIVES: Record<
  CreativeObjectiveId,
  { label: string; description: string; defaultKicker: string }
> = {
  'venda-rapida': {
    label: 'Venda Rápida',
    description: 'Foco em urgência, disponibilidade imediata e contato direto',
    defaultKicker: 'PRONTO PARA RODAR',
  },
  'abaixo-fipe': {
    label: 'Oportunidade / FIPE',
    description: 'Destaque comercial para valor competitivo e economia real',
    defaultKicker: 'OPORTUNIDADE DE COMPRA',
  },
  'revenda-premium': {
    label: 'Procedência & Loja',
    description: 'Posicionamento consultivo destacando revisão e confiança',
    defaultKicker: 'ESTOQUE SELECIONADO',
  },
  financiamento: {
    label: 'Facilidade & Troca',
    description: 'Chamada voltada a simulação de financiamento e negociação',
    defaultKicker: 'FACILIDADE NA NEGOCIAÇÃO',
  },
};

export const MAX_CREATIVE_PHOTOS = 8;

export type ReelsPhotoMode = 'multi' | 'single';
export type ReelsTransitionId = 'fade' | 'slide-left' | 'zoom-cut' | 'wipe';
export type ReelsMotionId = 'ken-burns' | 'zoom-out' | 'pan' | 'static';
export type ReelsTextAnimId = 'dinamico' | 'suave' | 'urgencia' | 'fixo';
export type ReelsQualityId = 'fullhd' | 'hd';
export type ReelsDurationSec = 6 | 9 | 12 | 15 | 20;

export const REELS_TRANSITIONS: readonly { id: ReelsTransitionId; label: string }[] = [
  { id: 'fade', label: 'Dissolver' },
  { id: 'slide-left', label: 'Deslizar' },
  { id: 'zoom-cut', label: 'Zoom Dinâmico' },
  { id: 'wipe', label: 'Cortina' },
] as const;

export const REELS_MOTIONS: readonly { id: ReelsMotionId; label: string }[] = [
  { id: 'ken-burns', label: 'Zoom Suave' },
  { id: 'zoom-out', label: 'Afastar' },
  { id: 'pan', label: 'Panorâmica' },
  { id: 'static', label: 'Foto Fixa' },
] as const;

export const REELS_TEXT_ANIMS: readonly { id: ReelsTextAnimId; label: string }[] = [
  { id: 'dinamico', label: 'Dinâmico' },
  { id: 'suave', label: 'Elegante' },
  { id: 'urgencia', label: 'Oferta Turbo' },
  { id: 'fixo', label: 'Texto Fixo' },
] as const;

export const REELS_QUALITIES: readonly {
  id: ReelsQualityId;
  label: string;
  width: number;
  height: number;
  bitrate: number;
}[] = [
  { id: 'fullhd', label: 'Full HD 1080p', width: 1080, height: 1920, bitrate: 10_000_000 },
  { id: 'hd', label: 'HD 720p Leve', width: 720, height: 1280, bitrate: 6_000_000 },
] as const;

export const REELS_DURATIONS: readonly ReelsDurationSec[] = [6, 9, 12, 15, 20] as const;

/**
 * Pure drag-and-drop array reorder helper for Reels photo sequences.
 */
export function reorderPhotoList<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export interface CreativeStudioConfig {
  format: CreativeFormatId;
  theme: CreativeThemeId;
  accentColor: string;
  kicker: string;
  headline: string;
  subheadline: string;
  priceText: string;
  fipeCompareText: string;
  specItems: string[];
  ctaText: string;
  brandName: string;
  whatsapp: string;
  listingUrl: string;
  showPrice: boolean;
  showQrCode: boolean;
  showMosaic: boolean;
  showSafeZone: boolean;
  reelsDurationSec: ReelsDurationSec;
  reelsPhotoMode: ReelsPhotoMode;
  reelsTransition: ReelsTransitionId;
  reelsMotion: ReelsMotionId;
  reelsTextAnim: ReelsTextAnimId;
  reelsQuality?: ReelsQualityId;
  reelsShowReflections: boolean;
  reelsShowSceneCaption: boolean;
  reelsShowPhotoCounter: boolean;
  reelsScenes: string[];
  selectedPhotoUrls: string[];
  brandLogoDataUrl?: string;
  visibilityMode?: TruckVisibilityMode;
  photoEnhancement?: PhotoEnhancementPreset;
  attentionBadge?: AttentionBadgeId;
  photoZoom?: number;
  photoOffsetX?: number;
  photoOffsetY?: number;
}

export interface CreativeAiCaptions {
  whatsapp: string;
  instagramFeed: string;
  reelsStatus: string;
}

export interface CreativeStudioAiPack {
  kicker: string;
  headline: string;
  subheadline: string;
  specChips: string[];
  ctaText: string;
  reelsScenes: string[];
  captions: CreativeAiCaptions;
  model?: string;
}

export interface CreativeStudioAiRequest {
  objective: CreativeObjectiveId;
  title: string;
  brand: string;
  model: string;
  yearText: string;
  priceText: string;
  fipeText?: string;
  kmText?: string;
  traction?: string;
  bodyType?: string;
  cityState: string;
  description?: string;
  whatsapp?: string;
  brandName?: string;
  listingUrl?: string;
}

export function getFormatSpec(formatId: CreativeFormatId): CreativeFormatSpec {
  return CREATIVE_FORMATS.find((f) => f.id === formatId) || CREATIVE_FORMATS[0];
}

export function getThemeSpec(themeId: CreativeThemeId): CreativeThemeSpec {
  return CREATIVE_THEMES.find((t) => t.id === themeId) || CREATIVE_THEMES[0];
}

export function formatTruckKmCompact(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return 'KM sob consulta';
  return `${Math.round(km).toLocaleString('pt-BR')} km`;
}

export function formatPhoneDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return raw.trim() || '(11) 4002-8922';
}

function titleCaseCityPt(rawCity: string): string {
  const minor = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  return rawCity
    .trim()
    .split(/\s+/)
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (idx > 0 && minor.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function inferSpecHintFromDescription(description: string | undefined): {
  motor?: string;
  cambio?: string;
  combustivel?: string;
} {
  const text = (description || '').trim();
  if (!text) return {};
  const motorMatch = text.match(
    /\b(?:motor\s+)?(cummins|mwm|scania\s*dc\d+|volvo\s*d1[13]|om\s*\d{3}|mercedes\s*\d{3}|man\s*d\d+|cursor\s*\d+)\b/i
  );
  const cambioMatch = text.match(
    /\b(?:c[âa]mbio\s+)?(autom[áa]tico|automatizado|i-shift|opticruise|powershift|manual)\b/i
  );
  const fuelMatch = text.match(/\b(diesel|el[ée]trico|g[áa]s\s*natural|gnv|flex)\b/i);
  return {
    motor: motorMatch ? `Motor ${motorMatch[1].trim()}` : undefined,
    cambio: cambioMatch
      ? cambioMatch[1].charAt(0).toUpperCase() + cambioMatch[1].slice(1).toLowerCase()
      : undefined,
    combustivel: fuelMatch
      ? fuelMatch[1].charAt(0).toUpperCase() + fuelMatch[1].slice(1).toLowerCase()
      : undefined,
  };
}

export function buildDefaultCreativeConfig(
  truck: TruckItem,
  options?: {
    brandName?: string;
    fallbackPhone?: string;
    baseUrl?: string;
    objective?: CreativeObjectiveId;
  }
): CreativeStudioConfig {
  const objective = options?.objective || (truck.abaixo_fipe ? 'abaixo-fipe' : 'venda-rapida');
  const yearText =
    truck.ano_fabricacao && truck.ano_modelo && truck.ano_fabricacao !== truck.ano_modelo
      ? `${truck.ano_fabricacao}/${truck.ano_modelo}`
      : String(truck.ano_modelo || truck.ano_fabricacao || '');
  const priceText = truck.preco > 0 ? formatBRL(truck.preco) : 'Sob consulta';
  const fipeDiff =
    truck.preco_fipe && truck.preco > 0 && truck.preco_fipe > truck.preco
      ? truck.preco_fipe - truck.preco
      : 0;
  const fipeCompareText =
    fipeDiff >= 2000
      ? `${formatBRL(fipeDiff)} abaixo da FIPE`
      : truck.verificado
        ? 'Procedência verificada'
        : '';

  const headline = (truck.titulo || `${truck.marca} ${truck.modelo}`.trim()).trim();
  const normHeadline = headline.toLowerCase();
  const inferred = inferSpecHintFromDescription(truck.descricao);
  const motorText = truck.motor?.trim()
    ? /^motor\b/i.test(truck.motor.trim())
      ? truck.motor.trim()
      : `Motor ${truck.motor.trim()}`
    : inferred.motor;
  const cambioText = truck.cambio?.trim() || inferred.cambio;
  const implementText =
    truck.carroceria?.trim() ||
    inferImplementFromTruckText(`${headline} ${truck.descricao || ''}`);
  const combustivelText =
    truck.combustivel?.trim() || inferred.combustivel || 'Diesel';
  const cleanLocation =
    truck.cidade && truck.estado
      ? `${titleCaseCityPt(truck.cidade)}/${truck.estado.trim().toUpperCase()}`
      : '';

  const hasYearInHeadline = Boolean(yearText && normHeadline.includes(String(truck.ano_modelo || truck.ano_fabricacao || '')));
  const hasTractionInHeadline = Boolean(
    truck.tracao && normHeadline.includes(truck.tracao.trim().toLowerCase())
  );

  // Prioritize mounted implement + Diesel ALWAYS + technical highlight + city/UF
  const candidateSpecs = [
    implementText || null,
    combustivelText,
    motorText ||
      (truck.quilometragem > 0 ? formatTruckKmCompact(truck.quilometragem) : null) ||
      cambioText ||
      (!hasTractionInHeadline && truck.tracao ? `Tração ${truck.tracao.toUpperCase()}` : null),
    cleanLocation || null,
    truck.quilometragem > 0 ? formatTruckKmCompact(truck.quilometragem) : null,
    cambioText || null,
    !hasTractionInHeadline && truck.tracao ? `Tração ${truck.tracao.toUpperCase()}` : null,
    !hasYearInHeadline && yearText ? `Ano ${yearText}` : null,
    truck.verificado ? 'Doc. OK' : null,
  ].filter((v): v is string => Boolean(v && v.trim()));

  const seenSpecKeys = new Set<string>();
  const specItems: string[] = [];
  for (const item of candidateSpecs) {
    const key = item
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    if (!key || seenSpecKeys.has(key)) continue;
    seenSpecKeys.add(key);
    specItems.push(item);
    if (specItems.length >= 4) break;
  }

  const photos = (truck.imagens || [])
    .map((img) => img.image_url)
    .filter((url): url is string => typeof url === 'string' && url.trim().length > 0);

  const baseUrl = (options?.baseUrl || 'https://caminhoesavenda.com').replace(/\/+$/, '');
  const listingUrl = `${baseUrl}/caminhoes/${encodeURIComponent(truck.id)}`;
  const whatsappDisplay = formatPhoneDisplay(truck.whatsapp || options?.fallbackPhone || '');

  const subParts = [
    cleanLocation || null,
    truck.carroceria || null,
    'Documentação pronta',
  ].filter((v): v is string => Boolean(v));

  return {
    format: 'status-reels',
    theme: 'concessionaria-ouro',
    accentColor: '#eab308',
    kicker: truck.abaixo_fipe
      ? 'ABAIXO DA TABELA FIPE'
      : CREATIVE_OBJECTIVES[objective].defaultKicker,
    headline,
    subheadline: subParts.join(' · '),
    priceText,
    fipeCompareText,
    specItems: specItems.length > 0 ? specItems : ['Diesel', cleanLocation || 'Brasil', 'Doc. OK'],
    ctaText: 'Chame no WhatsApp e agende sua visita',
    brandName: options?.brandName?.trim() || 'Caminhões à Venda',
    whatsapp: whatsappDisplay,
    listingUrl,
    showPrice: true,
    showQrCode: true,
    showMosaic: photos.length >= 2,
    showSafeZone: false,
    reelsDurationSec: 9,
    reelsPhotoMode: photos.length >= 2 ? 'multi' : 'single',
    reelsTransition: 'fade',
    reelsMotion: 'ken-burns',
    reelsTextAnim: 'dinamico',
    reelsQuality: 'fullhd',
    reelsShowReflections: true,
    reelsShowSceneCaption: true,
    reelsShowPhotoCounter: true,
    reelsScenes: [
      fipeCompareText || 'Procedência verificada e pronta entrega',
      'Confira todos os ângulos reais do veículo',
      'Documentação em dia · Pronto para faturar',
      `Chame no WhatsApp ${whatsappDisplay}`,
    ],
    selectedPhotoUrls: photos.slice(0, 4),
    visibilityMode: 'equilibrado',
    photoEnhancement: 'showroom',
    attentionBadge: 'none',
    photoZoom: 1,
    photoOffsetX: 0,
    photoOffsetY: 0,
  };
}

export function buildLocalCreativeCaptions(
  truck: TruckItem,
  config: CreativeStudioConfig
): CreativeAiCaptions {
  const specsLine = config.specItems.join(' • ');
  const priceLine = config.showPrice ? `💰 *Valor:* ${config.priceText}` : '💰 *Valor:* Sob consulta';
  const fipeLine = config.fipeCompareText ? `✅ ${config.fipeCompareText}` : '';

  const whatsapp = [
    `🚛 *${config.headline}*`,
    config.kicker ? `_${config.kicker}_` : '',
    '',
    specsLine ? `📋 ${specsLine}` : '',
    priceLine,
    fipeLine,
    '',
    `📲 ${config.ctaText}`,
    `📞 WhatsApp: ${config.whatsapp}`,
    `🔗 Ver fotos e ficha completa: ${config.listingUrl}`,
  ]
    .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n')
    .trim();

  const brandTag = truck.marca.toLowerCase().replace(/[^a-z0-9]/g, '');
  const stateTag = truck.estado.toLowerCase().replace(/[^a-z]/g, '');
  const hashtags = [
    '#caminhoesavenda',
    brandTag ? `#${brandTag}` : '#caminhao',
    '#caminhoes',
    '#estrada',
    '#transporte',
    '#frota',
    stateTag ? `#caminhoes${stateTag}` : '#brasil',
  ].join(' ');

  const instagramFeed = [
    `${config.kicker} — ${config.headline}`,
    '',
    config.subheadline,
    '',
    ...config.specItems.map((item) => `• ${item}`),
    config.showPrice ? `• Investimento: ${config.priceText}` : '',
    fipeLine ? `• ${config.fipeCompareText}` : '',
    '',
    `${config.ctaText} (${config.whatsapp}) ou chame no Direct.`,
    '',
    hashtags,
  ]
    .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
    .join('\n')
    .trim();

  const reelsStatus = [
    `${config.headline} — ${config.priceText}`,
    `${config.specItems.slice(0, 3).join(' · ')}`,
    `Responda este Status ou chame no WhatsApp: ${config.whatsapp}`,
    `${hashtags}`,
  ].join('\n');

  return { whatsapp, instagramFeed, reelsStatus };
}

export function buildCreativeFilename(
  truck: Pick<TruckItem, 'id' | 'titulo' | 'ano_modelo'>,
  format: CreativeFormatId,
  ext: 'png' | 'webm' | 'mp4' = 'png'
): string {
  const slug = (truck.titulo || truck.id || 'anuncio')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  const yearStr = truck.ano_modelo ? String(truck.ano_modelo) : '';
  const alreadyHasYear = yearStr && new RegExp(`(?:^|-)${yearStr}(?:-|$)`).test(slug);
  const suffix = alreadyHasYear ? '' : `-${yearStr || 'oferta'}`;
  return `arte-${format}-${slug || 'veiculo'}${suffix}.${ext}`;
}

export function validateCreativeStudioAiRequest(
  body: unknown
): { ok: true; data: CreativeStudioAiRequest } | { ok: false; error: string } {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const validObjectives: CreativeObjectiveId[] = [
    'venda-rapida',
    'abaixo-fipe',
    'revenda-premium',
    'financiamento',
  ];
  const rawObjective = String(input.objective || 'venda-rapida') as CreativeObjectiveId;
  const objective = validObjectives.includes(rawObjective) ? rawObjective : 'venda-rapida';

  const cleanStr = (v: unknown, maxLen: number) =>
    typeof v === 'string' ? v.trim().slice(0, maxLen) : '';

  const title = cleanStr(input.title, 140);
  if (!title) {
    return { ok: false, error: 'Selecione um anúncio válido antes de acionar a inteligência criativa.' };
  }

  return {
    ok: true,
    data: {
      objective,
      title,
      brand: cleanStr(input.brand, 60) || 'Caminhão',
      model: cleanStr(input.model, 80) || title,
      yearText: cleanStr(input.yearText, 24),
      priceText: cleanStr(input.priceText, 40) || 'Sob consulta',
      fipeText: cleanStr(input.fipeText, 60) || undefined,
      kmText: cleanStr(input.kmText, 40) || undefined,
      traction: cleanStr(input.traction, 24) || undefined,
      bodyType: cleanStr(input.bodyType, 60) || undefined,
      cityState: cleanStr(input.cityState, 80) || 'Brasil',
      description: cleanStr(input.description, 600) || undefined,
      whatsapp: cleanStr(input.whatsapp, 32) || undefined,
      brandName: cleanStr(input.brandName, 80) || undefined,
      listingUrl: cleanStr(input.listingUrl, 240) || undefined,
    },
  };
}

// ---------------------------------------------------------------------------
// Canvas Rendering Helpers (Browser)
// ---------------------------------------------------------------------------

function loadImgElement(src: string, useCors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Loads an image safely for Canvas export without tainting.
 * Tries direct CORS first; for remote Supabase Storage URLs falls back to our safe server proxy.
 */
export async function loadCreativeImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  if (src.startsWith('data:image/') || src.startsWith('blob:') || src.startsWith('/')) {
    return loadImgElement(src, false);
  }
  const direct = await loadImgElement(src, true);
  if (direct) return direct;

  if (src.startsWith('https://')) {
    const proxied = `/api/media/image-proxy?url=${encodeURIComponent(src)}`;
    return loadImgElement(proxied, true);
  }
  return null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

interface ActivePhotoRenderStyle {
  filterCss: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

const DEFAULT_PHOTO_RENDER_STYLE: ActivePhotoRenderStyle = {
  filterCss: 'none',
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
};

let activePhotoRenderStyle: ActivePhotoRenderStyle = DEFAULT_PHOTO_RENDER_STYLE;

function drawCoverZoomed(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1,
  panX = 0,
  panY = 0
) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const focus = analyzePhotoSubjectFocus(img);
  const effZoom = Math.max(1, zoom * activePhotoRenderStyle.zoom);
  const baseScale = Math.max(dw / iw, dh / ih) * effZoom;
  const sw = Math.min(iw, dw / baseScale);
  const sh = Math.min(ih, dh / baseScale);
  const maxOffsetX = Math.max(0, iw - sw);
  const maxOffsetY = Math.max(0, ih - sh);
  const targetFx = Math.max(0.15, Math.min(0.85, focus.focusX - activePhotoRenderStyle.offsetX));
  const targetFy = Math.max(0.15, Math.min(0.85, focus.focusY - activePhotoRenderStyle.offsetY));
  const centerSx = targetFx * iw - sw / 2 + maxOffsetX * panX * 0.35;
  const centerSy = targetFy * ih - sh / 2 + maxOffsetY * panY * 0.25;
  const sx = Math.max(0, Math.min(maxOffsetX, centerSx));
  const sy = Math.max(0, Math.min(maxOffsetY, centerSy));
  if (activePhotoRenderStyle.filterCss && activePhotoRenderStyle.filterCss !== 'none') {
    ctx.save();
    ctx.filter = activePhotoRenderStyle.filterCss;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    ctx.restore();
    return;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1);
        }
        lines.push(trimmed === rest ? rest : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function getContrastingTextColor(hex: string): string {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return '#0f172a';
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0a0f1d' : '#ffffff';
}

export const DEFAULT_BRAND_STICKER_LOGO_URL = '/assets/brand-logo-3d-sticker.png';

export interface CreativeRenderAssets {
  photos: HTMLImageElement[];
  logo: HTMLImageElement | null;
  defaultBrandLogo?: HTMLImageElement | null;
  qrImage: HTMLImageElement | null;
}

export async function preloadCreativeAssets(
  config: CreativeStudioConfig
): Promise<CreativeRenderAssets> {
  const urls = config.selectedPhotoUrls.slice(0, MAX_CREATIVE_PHOTOS);
  const [loadedPhotosRaw, logo, defaultBrandLogo] = await Promise.all([
    Promise.all(urls.map((u) => loadCreativeImage(u))),
    config.brandLogoDataUrl ? loadCreativeImage(config.brandLogoDataUrl) : Promise.resolve(null),
    loadCreativeImage(DEFAULT_BRAND_STICKER_LOGO_URL),
  ]);
  const loadedPhotos = loadedPhotosRaw.filter(
    (img): img is HTMLImageElement => img !== null
  );

  let qrImage: HTMLImageElement | null = null;
  if (config.showQrCode && config.listingUrl) {
    try {
      const qrDataUrl = await QRCode.toDataURL(config.listingUrl, {
        width: 240,
        margin: 1,
        color: { dark: '#0a0f1d', light: '#ffffff' },
      });
      qrImage = await loadCreativeImage(qrDataUrl);
    } catch {
      qrImage = null;
    }
  }

  return { photos: loadedPhotos, logo, defaultBrandLogo, qrImage };
}

/**
 * Draws the transparent die-cut 3D Truck + Brazil Map sticker logo adaptively onto any canvas theme:
 * preserves full sticker contour (never crops into a square box), adapts drop-shadow & subtle ambient
 * halo to light vs dark surfaces, and breathes smoothly during animated Reels.
 */
function drawAdaptiveStickerLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  options: {
    isLightSurface: boolean;
    accentColor: string;
    animProgress?: number;
    enableMotion?: boolean;
  }
) {
  const iw = img.naturalWidth || img.width || size;
  const ih = img.naturalHeight || img.height || size;
  const ratio = Math.min(size / iw, size / ih);
  const dw = iw * ratio;
  const dh = ih * ratio;
  const dx = x + (size - dw) / 2;
  const dy = y + (size - dh) / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const breathScale =
    options.enableMotion && typeof options.animProgress === 'number'
      ? 1 + Math.sin(options.animProgress * Math.PI * 4) * 0.014
      : 1;

  if (breathScale !== 1) {
    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.translate(cx, cy);
    ctx.scale(breathScale, breathScale);
    ctx.translate(-cx, -cy);
  }

  // Soft adaptive ambient halo behind the 3D sticker on dark themes so the white die-cut pops cleanly
  if (!options.isLightSurface) {
    const glow = ctx.createRadialGradient(
      x + size * 0.5,
      y + size * 0.52,
      size * 0.08,
      x + size * 0.5,
      y + size * 0.52,
      size * 0.56
    );
    glow.addColorStop(0, `${options.accentColor}30`);
    glow.addColorStop(0.65, 'rgba(56, 189, 248, 0.10)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - size * 0.08, y - size * 0.08, size * 1.16, size * 1.16);
  }

  // Tactile 3D sticker lift shadow calibrated for light vs dark artwork backgrounds
  ctx.shadowColor = options.isLightSurface
    ? 'rgba(15, 23, 42, 0.28)'
    : 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = Math.max(8, Math.round(size * 0.11));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(3, Math.round(size * 0.04));

  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

export interface CreativeAnimationFrameState {
  /** Overall normalized progress 0..1 across the Reels duration */
  progress: number;
  /** Active slide index (0..slideCount-1) */
  slideIndex: number;
  /** Total slides in the Reels sequence */
  slideCount?: number;
  /** Progress within the current slide 0..1 */
  slideProgress: number;
  /** Resolved photo index in assets.photos (0 in single-photo mode) */
  photoIndex?: number;
  /** Next photo index during transitions */
  nextPhotoIndex?: number;
  /** Normalized eased transition factor 0..1 */
  transitionProgress?: number;
  /** Transition style between photos */
  transitionType?: ReelsTransitionId;
  /** Camera motion style */
  motionType?: ReelsMotionId;
  /** Typography animation choreography style */
  textAnim?: ReelsTextAnimId;
  /** Whether to draw specular light sweeps and ambient showroom flares */
  showReflections?: boolean;
  /** Optional scene caption override for Reels overlay */
  sceneCaption?: string;
  /** Optional photo counter badge text (e.g. "Foto 2/5") */
  photoCounterLabel?: string;
  /** Whether to draw Reels/Status safe zone guide (preview only) */
  drawSafeZoneGuide?: boolean;
}

export interface ReelsPlaybackState {
  progress: number;
  slideCount: number;
  slideIndex: number;
  slideProgress: number;
  photoIndex: number;
  nextPhotoIndex: number;
  transitionProgress: number;
  transitionType: ReelsTransitionId;
  motionType: ReelsMotionId;
  textAnim: ReelsTextAnimId;
  showReflections: boolean;
  sceneCaption?: string;
  photoCounterLabel?: string;
}

function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

/**
 * Pure deterministic playback calculator shared by the live Reels preview,
 * storyboard scrubber, and 30fps MediaRecorder video exporter.
 */
export function computeReelsPlaybackState(
  rawProgress: number,
  config: Pick<
    CreativeStudioConfig,
    | 'reelsPhotoMode'
    | 'reelsTransition'
    | 'reelsMotion'
    | 'reelsShowSceneCaption'
    | 'reelsShowPhotoCounter'
    | 'reelsScenes'
    | 'headline'
  > & {
    reelsTextAnim?: ReelsTextAnimId;
    reelsShowReflections?: boolean;
  },
  loadedPhotoCount: number
): ReelsPlaybackState {
  const progress = Math.max(0, Math.min(1, Number.isFinite(rawProgress) ? rawProgress : 0));
  const transitionType: ReelsTransitionId = config.reelsTransition || 'fade';
  const motionType: ReelsMotionId = config.reelsMotion || 'ken-burns';
  const textAnim: ReelsTextAnimId = config.reelsTextAnim || 'dinamico';
  const showReflections = config.reelsShowReflections !== false;
  const showCaption = config.reelsShowSceneCaption !== false;
  const showCounter = config.reelsShowPhotoCounter !== false;
  const effectivePhotos = Math.max(0, Math.min(MAX_CREATIVE_PHOTOS, Math.floor(loadedPhotoCount)));
  const photoMode: ReelsPhotoMode =
    config.reelsPhotoMode === 'single' || effectivePhotos <= 1 ? 'single' : 'multi';

  const cleanedScenes = (config.reelsScenes || [])
    .map((line) => (typeof line === 'string' ? line.trim() : ''))
    .filter(Boolean);

  if (photoMode === 'single') {
    const slideCount = showCaption && cleanedScenes.length > 1 ? cleanedScenes.length : 1;
    const slideFloat = progress * slideCount;
    const slideIndex = Math.min(slideCount - 1, Math.floor(slideFloat));
    const slideProgress = progress >= 1 ? 1 : Math.min(1, slideFloat - slideIndex);
    const sceneCaption = showCaption ? cleanedScenes[slideIndex] || config.headline : undefined;

    return {
      progress,
      slideCount,
      slideIndex,
      slideProgress,
      photoIndex: 0,
      nextPhotoIndex: 0,
      transitionProgress: 0,
      transitionType,
      motionType,
      textAnim,
      showReflections,
      sceneCaption,
      photoCounterLabel: undefined,
    };
  }

  const slideCount = effectivePhotos;
  const slideFloat = progress * slideCount;
  const slideIndex = Math.min(slideCount - 1, Math.floor(slideFloat));
  const slideProgress = progress >= 1 ? 1 : Math.min(1, slideFloat - slideIndex);
  const photoIndex = slideIndex;
  const hasNext = slideIndex < slideCount - 1;
  const nextPhotoIndex = hasNext ? slideIndex + 1 : slideIndex;
  const transitionWindowStart = 0.82;
  const transitionProgress =
    hasNext && slideProgress > transitionWindowStart
      ? easeInOutCubic((slideProgress - transitionWindowStart) / (1 - transitionWindowStart))
      : 0;

  const directCaption = (config.reelsScenes?.[slideIndex] || '').trim();
  const fallbackCaption =
    cleanedScenes.length > 0 ? cleanedScenes[slideIndex % cleanedScenes.length] : config.headline;
  const sceneCaption = showCaption ? directCaption || fallbackCaption : undefined;
  const photoCounterLabel = showCounter ? `Foto ${photoIndex + 1}/${slideCount}` : undefined;

  return {
    progress,
    slideCount,
    slideIndex,
    slideProgress,
    photoIndex,
    nextPhotoIndex,
    transitionProgress,
    transitionType,
    motionType,
    textAnim,
    showReflections,
    sceneCaption,
    photoCounterLabel,
  };
}

/**
 * Draws an animated angled glass/metallic specular light sweep across any clipped banner,
 * price ribbon, or CTA button during Reels playback.
 */
function drawDiagonalSheen(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  sweepPhase: number,
  opacity = 0.45,
  tint = '255, 255, 255'
) {
  // sweepPhase in 0..1 sweeps cleanly across and rests softly between sweeps
  const cycle = ((sweepPhase % 1) + 1) % 1;
  if (cycle > 0.62) return;
  const norm = cycle / 0.62;
  const bandW = Math.max(40, w * 0.28);
  const cx = x - bandW + norm * (w + bandW * 2);

  ctx.save();
  const grad = ctx.createLinearGradient(cx - bandW * 0.5, y, cx + bandW * 0.5, y + h);
  grad.addColorStop(0, `rgba(${tint}, 0)`);
  grad.addColorStop(0.45, `rgba(${tint}, ${opacity})`);
  grad.addColorStop(0.55, `rgba(${tint}, ${Math.min(0.85, opacity * 1.25)})`);
  grad.addColorStop(1, `rgba(${tint}, 0)`);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - bandW * 0.3, y - 4);
  ctx.lineTo(cx + bandW * 0.55, y - 4);
  ctx.lineTo(cx + bandW * 0.15, y + h + 4);
  ctx.lineTo(cx - bandW * 0.7, y + h + 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws subtle, high-craft floating metallic bokeh glints & showroom lens reflection
 * during Reels playback without distracting from the truck photography or text.
 */
function drawShowroomLightFlares(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  accentHex: string,
  photoTopY: number,
  photoH: number
) {
  ctx.save();
  // Soft diagonal showroom light beam sweeping lazily across the truck photo
  const beamPhase = (progress * 1.65) % 1;
  const beamX = -width * 0.35 + beamPhase * (width * 1.7);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, photoTopY, width, photoH);
  ctx.clip();
  const beamGrad = ctx.createLinearGradient(beamX - width * 0.18, photoTopY, beamX + width * 0.18, photoTopY + photoH);
  beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  beamGrad.addColorStop(0.5, 'rgba(255, 248, 220, 0.13)');
  beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(0, photoTopY, width, photoH);
  ctx.restore();

  // Gentle drifting specular sparkles / bokeh glints (6 subtle points)
  const sparkles = [
    { x0: 0.12, y0: 0.18, r: 0.009, speed: 1.1, phase: 0.1 },
    { x0: 0.84, y0: 0.24, r: 0.011, speed: 1.4, phase: 0.35 },
    { x0: 0.76, y0: 0.52, r: 0.008, speed: 1.25, phase: 0.62 },
    { x0: 0.18, y0: 0.56, r: 0.007, speed: 0.95, phase: 0.8 },
    { x0: 0.91, y0: 0.74, r: 0.010, speed: 1.35, phase: 0.22 },
    { x0: 0.08, y0: 0.83, r: 0.008, speed: 1.15, phase: 0.5 },
  ];

  sparkles.forEach((sp) => {
    const twinkle = Math.max(0, Math.sin((progress * sp.speed * 3.2 + sp.phase) * Math.PI * 2));
    if (twinkle < 0.05) return;
    const sx = width * (sp.x0 + Math.sin((progress + sp.phase) * Math.PI * 2) * 0.025);
    const sy = height * (sp.y0 - ((progress * 0.08 + sp.phase) % 0.14));
    const rad = Math.max(4, width * sp.r * (0.7 + twinkle * 0.55));

    const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 2.2);
    rg.addColorStop(0, `rgba(255, 255, 255, ${(0.55 * twinkle).toFixed(3)})`);
    rg.addColorStop(0.45, `${accentHex}44`);
    rg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(sx, sy, rad * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle 4-point star glint peak
    if (twinkle > 0.65) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.48 * twinkle).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, width * 0.0018);
      ctx.beginPath();
      ctx.moveTo(sx - rad * 1.4, sy);
      ctx.lineTo(sx + rad * 1.4, sy);
      ctx.moveTo(sx, sy - rad * 1.4);
      ctx.lineTo(sx, sy + rad * 1.4);
      ctx.stroke();
    }
  });
  ctx.restore();
}

function drawAnimatedPhotoStage(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  assets: CreativeRenderAssets,
  anim: CreativeAnimationFrameState | undefined,
  options: {
    useSmartFraming: boolean;
    zoomAmplitude: number;
    staticZoom: number;
    placeholderTop?: string;
    placeholderBottom?: string;
  }
) {
  const photoCount = assets.photos.length;
  if (photoCount === 0) {
    const phGrad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
    phGrad.addColorStop(0, options.placeholderTop || '#1e293b');
    phGrad.addColorStop(1, options.placeholderBottom || '#0f172a');
    ctx.fillStyle = phGrad;
    ctx.fillRect(rx, ry, rw, rh);
    return;
  }

  const primaryIdx = anim
    ? typeof anim.photoIndex === 'number'
      ? Math.max(0, Math.min(photoCount - 1, anim.photoIndex))
      : anim.slideIndex % photoCount
    : 0;
  const nextIdx = anim
    ? typeof anim.nextPhotoIndex === 'number'
      ? Math.max(0, Math.min(photoCount - 1, anim.nextPhotoIndex))
      : photoCount > 1
        ? (primaryIdx + 1) % photoCount
        : primaryIdx
    : primaryIdx;

  const heroPhoto = assets.photos[primaryIdx] || assets.photos[0];
  const nextPhoto = assets.photos[nextIdx] || heroPhoto;
  const motionType: ReelsMotionId = anim?.motionType || 'ken-burns';
  const transitionType: ReelsTransitionId = anim?.transitionType || 'fade';
  const slideProgress = anim ? anim.slideProgress : 0;
  const t =
    anim && nextPhoto !== heroPhoto
      ? typeof anim.transitionProgress === 'number'
        ? anim.transitionProgress
        : slideProgress > 0.84
          ? Math.min(1, (slideProgress - 0.84) / 0.16)
          : 0
      : 0;

  const panDir = primaryIdx % 2 === 0 ? 1 : -1;
  let zoom = options.staticZoom;
  let panX = 0;

  if (anim) {
    if (motionType === 'static') {
      zoom = 1.0;
      panX = 0;
    } else if (motionType === 'zoom-out') {
      zoom = 1.0 + (1 - slideProgress) * options.zoomAmplitude;
      panX = (0.5 - slideProgress) * panDir * 0.45;
    } else if (motionType === 'pan') {
      zoom = 1.0 + Math.max(0.055, options.zoomAmplitude * 0.8);
      panX = (slideProgress * 2 - 1) * panDir;
    } else {
      // ken-burns
      zoom = 1.0 + slideProgress * options.zoomAmplitude;
      panX = (slideProgress - 0.5) * panDir * 0.65;
    }
  }

  const drawSingle = (
    img: HTMLImageElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    z: number,
    px: number
  ) => {
    if (options.useSmartFraming) {
      drawSmartPhotoFramed(ctx, img, dx, dy, dw, dh, z, px);
    } else {
      drawCoverZoomed(ctx, img, dx, dy, dw, dh, z, px, 0);
    }
  };

  if (t <= 0.001 || nextPhoto === heroPhoto) {
    drawSingle(heroPhoto, rx, ry, rw, rh, zoom, panX);
    return;
  }

  if (transitionType === 'slide-left') {
    const outShift = -Math.round(rw * 0.35 * t);
    const inShift = Math.round(rw * (1 - t));
    drawSingle(heroPhoto, rx + outShift, ry, rw, rh, zoom, panX);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx + inShift, ry, rw, rh);
    ctx.clip();
    drawSingle(nextPhoto, rx + inShift, ry, rw, rh, motionType === 'static' ? 1.0 : 1.02, -panDir * 0.3);
    ctx.restore();
    // Subtle dark seam shadow on incoming edge
    const seamGrad = ctx.createLinearGradient(rx + inShift - 24, ry, rx + inShift, ry);
    seamGrad.addColorStop(0, 'rgba(2, 8, 22, 0)');
    seamGrad.addColorStop(1, 'rgba(2, 8, 22, 0.55)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(rx + inShift - 24, ry, 24, rh);
    return;
  }

  if (transitionType === 'zoom-cut') {
    const outZoom = zoom + t * 0.14;
    const inZoom = (motionType === 'static' ? 1.0 : 1.02) + (1 - t) * 0.12;
    drawSingle(heroPhoto, rx, ry, rw, rh, outZoom, panX);
    ctx.save();
    ctx.globalAlpha = t;
    drawSingle(nextPhoto, rx, ry, rw, rh, inZoom, -panDir * 0.25);
    ctx.restore();
    return;
  }

  if (transitionType === 'wipe') {
    const wipeW = Math.round(rw * t);
    drawSingle(heroPhoto, rx, ry, rw, rh, zoom, panX);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, wipeW, rh);
    ctx.clip();
    drawSingle(nextPhoto, rx, ry, rw, rh, motionType === 'static' ? 1.0 : 1.02, -panDir * 0.2);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.fillRect(rx + wipeW - 2, ry, 4, rh);
    ctx.restore();
    return;
  }

  // Default: smooth crossfade ('fade')
  drawSingle(heroPhoto, rx, ry, rw, rh, zoom, panX);
  ctx.save();
  ctx.globalAlpha = t;
  drawSingle(nextPhoto, rx, ry, rw, rh, motionType === 'static' ? 1.0 : 1.0, -panDir * 0.35);
  ctx.restore();
}

function drawPhotoCounterBadge(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  topY: number,
  s: (n: number) => number,
  label: string,
  accent: string,
  fontDisplay: string
) {
  ctx.save();
  ctx.font = `800 ${s(22)}px ${fontDisplay}`;
  const textW = ctx.measureText(label).width;
  const padX = s(18);
  const bh = s(44);
  const bw = textW + padX * 2 + s(16);
  const bx = rightX - bw;
  const by = topY;

  drawRoundedRect(ctx, bx, by, bw, bh, bh / 2);
  ctx.fillStyle = 'rgba(4, 12, 30, 0.82)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = Math.max(1.5, s(2));
  ctx.stroke();

  // Accent indicator dot
  ctx.beginPath();
  ctx.arc(bx + s(18), by + bh / 2, s(5), 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, bx + s(30), by + bh / 2 + s(1));
  ctx.restore();
}

const THEME_SHARED_HELPERS: ThemeSharedHelpers = {
  dedupeSpecs: dedupePosterSpecItems,
  splitHeadline: splitImpactHeadline,
  splitWordmark: splitBrandWordmark,
  splitPrice: splitPriceDisplay,
  parseSpec: parseSpecCardItem,
  drawAnimatedStage: drawAnimatedPhotoStage,
  drawStickerLogo: drawAdaptiveStickerLogo,
  drawSpecIcon: drawSpecVectorIcon,
  drawSheen: drawDiagonalSheen,
  drawFlares: drawShowroomLightFlares,
  drawPhotoCounter: drawPhotoCounterBadge,
  drawReelsGuides: drawReelsProgressAndGuides,
  getContrastColor: getContrastingTextColor,
};

/**
 * Draws any of the 4 formats (9:16, 1:1, 4:5, 16:9) in any of the 6 distinct visual identities
 * onto the given Canvas 2D context. Supports both static PNG export and live 30fps Reels frames.
 */
export function drawCreativeFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  anim?: CreativeAnimationFrameState
): void {
  const theme = getThemeSpec(config.theme);
  const isStaticVitrine =
    config.theme === 'concessionaria-ouro' && !anim && !(width > height * 1.25);

  activePhotoRenderStyle = {
    filterCss: computeTruckPhotoFilterCss(config.photoEnhancement),
    zoom: clampPhotoZoom(config.photoZoom),
    offsetX: clampPhotoOffset(config.photoOffsetX),
    offsetY: clampPhotoOffset(config.photoOffsetY),
  };

  try {
    switch (config.theme) {
      case 'concessionaria-ouro':
        drawConcessionariaOuroFrame(ctx, width, height, config, assets, anim);
        break;
      case 'showroom-obsidian':
        drawShowroomObsidianFrame(ctx, width, height, config, assets, theme, THEME_SHARED_HELPERS, anim);
        break;
      case 'oferta-whatsapp':
        drawFeiraoOfertaFrame(ctx, width, height, config, assets, theme, THEME_SHARED_HELPERS, anim);
        break;
      case 'vitrine-clara':
        drawVitrineClaraFrame(ctx, width, height, config, assets, theme, THEME_SHARED_HELPERS, anim);
        break;
      case 'cinema-full':
        drawCinemaFullFrame(ctx, width, height, config, assets, theme, THEME_SHARED_HELPERS, anim);
        break;
      case 'catalogo-mosaico':
        drawCatalogoMosaicoFrame(ctx, width, height, config, assets, theme, THEME_SHARED_HELPERS, anim);
        break;
      default:
        drawConcessionariaOuroFrame(ctx, width, height, config, assets, anim);
        break;
    }

    // Draw top-right high-conversion attention badge on non-vitrine themes and Reels frames
    if (!isStaticVitrine && config.attentionBadge && config.attentionBadge !== 'none') {
      const topOffset = Math.round(height * (height > width * 1.45 ? 0.135 : 0.145));
      drawAttentionRibbonBadge(ctx, width, height, config.attentionBadge, topOffset);
    }
  } finally {
    activePhotoRenderStyle = DEFAULT_PHOTO_RENDER_STYLE;
  }
}

function drawReelsProgressAndGuides(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  s: (n: number) => number,
  accent: string,
  anim?: CreativeAnimationFrameState
) {
  // Animated top progress bar during Reels playback/recording (segmented per slide in multi-slide mode)
  if (anim) {
    const barY = s(22);
    const barH = s(6);
    const barX = s(36);
    const barW = width - s(72);
    const segments = Math.max(1, anim.slideCount || 1);

    if (segments > 1) {
      const gap = s(8);
      const segW = (barW - gap * (segments - 1)) / segments;
      for (let i = 0; i < segments; i++) {
        const sx = barX + i * (segW + gap);
        drawRoundedRect(ctx, sx, barY, segW, barH, s(3));
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        ctx.fill();

        const fillRatio =
          i < anim.slideIndex ? 1 : i === anim.slideIndex ? Math.max(0.06, anim.slideProgress) : 0;
        if (fillRatio > 0) {
          drawRoundedRect(ctx, sx, barY, Math.max(s(6), segW * fillRatio), barH, s(3));
          ctx.fillStyle = accent;
          ctx.fill();
        }
      }
    } else {
      drawRoundedRect(ctx, barX, barY, barW, barH, s(3));
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fill();
      drawRoundedRect(ctx, barX, barY, Math.max(s(8), barW * anim.progress), barH, s(3));
      ctx.fillStyle = accent;
      ctx.fill();
    }
  }

  // Optional Safe-Zone preview overlay for 9:16 Reels / WhatsApp Status
  if (anim?.drawSafeZoneGuide && height > width * 1.35) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = s(3);
    ctx.setLineDash([s(14), s(10)]);
    // Top UI margin (10%) & Bottom UI margin (15%) & Right Reels icons strip
    const topY = Math.round(height * 0.08);
    const botY = Math.round(height * 0.85);
    const rightX = Math.round(width * 0.86);
    ctx.strokeRect(s(36), topY, rightX - s(36), botY - topY);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.9)';
    ctx.font = `700 ${s(20)}px sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText('Zona segura Reels / Status', s(48), topY + s(12));
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// Concessionária Premium (concessionaria-ouro) Pure Parsers & Vector Renderer
// ---------------------------------------------------------------------------

export type SpecIconKind = TruckSpecIconKind;

export interface ParsedSpecCardItem {
  icon: SpecIconKind;
  label?: string;
  value: string;
}

export interface ImpactHeadlineParts {
  brandLine: string;
  modelHighlight: string;
  tractionSuffix: string;
  yearLine: string;
}

export function splitBrandWordmark(brandName: string): { line1: string; line2: string } {
  const clean = (brandName || 'Caminhões à Venda').trim().replace(/\s+/g, ' ');
  if (/^caminh[oõ]es\s+[àa]\s+venda$/i.test(clean)) {
    return { line1: 'Caminhões', line2: 'à Venda' };
  }
  const oficialMatch = clean.match(/^(caminh[oõ]es)\s+([àa]\s+venda\b.*)$/i);
  if (oficialMatch) {
    return { line1: oficialMatch[1], line2: oficialMatch[2] };
  }
  const words = clean.split(' ');
  if (words.length <= 1) {
    return { line1: clean, line2: '' };
  }
  let splitAt = words.length === 2 ? 1 : Math.ceil(words.length / 2);
  // Avoid stranding Portuguese connectors/prepositions at the end of line 1
  const trailingWord = (words[splitAt - 1] || '').toLowerCase();
  if (splitAt > 1 && ['à', 'a', 'de', 'da', 'do', 'das', 'dos', 'e', 'em'].includes(trailingWord)) {
    splitAt -= 1;
  }
  return {
    line1: words.slice(0, splitAt).join(' '),
    line2: words.slice(splitAt).join(' '),
  };
}

/**
 * Removes spec items that duplicate information already prominently displayed in the poster's
 * left title block (year badge, traction suffix, or duplicate labels) and keeps up to 4
 * genuinely distinct, useful attributes.
 */
export function dedupePosterSpecItems(
  specItems: readonly string[],
  headlineParts: ImpactHeadlineParts
): string[] {
  const norm = (str: string) =>
    str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  const shownYearDigits = (headlineParts.yearLine || '').match(/\d{4}/g) || [];
  const shownTraction = norm(headlineParts.tractionSuffix || '');
  const seen = new Set<string>();
  const filtered: string[] = [];

  for (const raw of specItems) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = norm(clean);
    if (!key || seen.has(key)) continue;

    // Drop repeated Year if already shown in the yellow Ano badge
    if (
      shownYearDigits.length > 0 &&
      (/^ano\b/i.test(clean) || /^(?:19|20)\d{2}(?:\s*\/\s*(?:19|20)?\d{2})?$/.test(clean)) &&
      shownYearDigits.some((y) => clean.includes(y))
    ) {
      continue;
    }

    // Drop repeated Traction if already shown next to the model (e.g. "4x2" + "Tração 4X2")
    if (
      shownTraction &&
      (/^(?:tra[çc][ãa]o\s+)?\d\s*x\s*\d$/i.test(clean) || norm(clean) === `tracao${shownTraction}`)
    ) {
      continue;
    }

    seen.add(key);
    filtered.push(clean);
    if (filtered.length >= 4) break;
  }

  // Always guarantee Diesel (or explicit fuel) is present in the poster spec bar
  if (!filtered.some((item) => isFuelSpecText(item))) {
    const insertAt = filtered.length > 0 && classifyImplementIcon(filtered[0]) ? 1 : 0;
    if (filtered.length < 4) {
      filtered.splice(insertAt, 0, 'Diesel');
    } else {
      // Preserve implement and location while inserting Diesel
      const locIdx = filtered.findIndex((item) => /\/[A-Z]{2}$/i.test(item));
      const replaceIdx =
        locIdx === filtered.length - 1 ? Math.max(1, filtered.length - 2) : filtered.length - 1;
      filtered.splice(replaceIdx, 1);
      filtered.splice(Math.min(insertAt, filtered.length), 0, 'Diesel');
    }
    seen.add('diesel');
  }

  // Ensure balanced 3-4 informative, non-repeating columns when listing has sparse metadata
  const nonRepeatingFallbacks = ['Doc. em Dia', 'Pronto p/ Uso'];
  for (const fb of nonRepeatingFallbacks) {
    if (filtered.length >= 3) break;
    const fbKey = norm(fb);
    if (!seen.has(fbKey)) {
      seen.add(fbKey);
      filtered.push(fb);
    }
  }

  return filtered.slice(0, 4);
}

export function splitHeadlineAndYear(
  headline: string,
  specItems: string[]
): { mainTitle: string; yearLine: string } {
  const clean = (headline || '').trim();
  const yearMatch = clean.match(
    /(?:[\s–—-]+)?(?:ano\s*)?((?:19|20)\d{2}(?:\s*\/\s*(?:19|20)?\d{2})?)\s*$/i
  );
  if (yearMatch && yearMatch.index !== undefined && yearMatch.index > 3) {
    const mainTitle = clean.slice(0, yearMatch.index).replace(/[\s–—•-]+$/, '').trim();
    const yearValue = yearMatch[1].replace(/\s+/g, '');
    if (mainTitle.length >= 3) {
      return { mainTitle, yearLine: `Ano ${yearValue}` };
    }
  }

  const specYear = specItems.find((item) => /^ano\s+\d{4}/i.test(item.trim()));
  if (specYear) {
    return { mainTitle: clean, yearLine: specYear.trim() };
  }

  return { mainTitle: clean, yearLine: '' };
}

export function splitImpactHeadline(
  headline: string,
  specItems: string[]
): ImpactHeadlineParts {
  const { mainTitle, yearLine } = splitHeadlineAndYear(headline, specItems);
  let working = mainTitle.trim();

  // Extract trailing drivetrain token like "4x2", "6x2", "6x4", "8x2", "8x4", "4x4"
  let tractionSuffix = '';
  const tractionMatch = working.match(/\b(\d\s*x\s*\d)\s*$/i);
  if (tractionMatch && tractionMatch.index !== undefined && tractionMatch.index > 2) {
    tractionSuffix = tractionMatch[1].replace(/\s+/g, '').toLowerCase();
    working = working.slice(0, tractionMatch.index).trim();
  }

  // Known multi-word brands first
  const multiBrandMatch = working.match(/^(Mercedes-Benz|Mercedes\s+Benz|Agrale\s+Marru[aá])\s+(.+)$/i);
  if (multiBrandMatch) {
    return {
      brandLine: multiBrandMatch[1].trim(),
      modelHighlight: multiBrandMatch[2].trim(),
      tractionSuffix,
      yearLine,
    };
  }

  const words = working.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return {
      brandLine: words[0],
      modelHighlight: words.slice(1).join(' '),
      tractionSuffix,
      yearLine,
    };
  }

  return {
    brandLine: '',
    modelHighlight: working || mainTitle,
    tractionSuffix,
    yearLine,
  };
}

export function parseSpecCardItem(raw: string): ParsedSpecCardItem {
  const text = (raw || '').trim();

  const motorMatch = text.match(/^motor\s+(.+)$/i);
  if (motorMatch) {
    return { icon: 'engine', label: 'Motor', value: motorMatch[1].trim() };
  }
  if (/(cummins|mwm|scania\s*dc|d13|om\s*\d|cv\b|pot[êe]ncia)/i.test(text)) {
    const parts = text.split(/\s+/);
    return parts.length >= 2
      ? { icon: 'engine', label: parts[0], value: parts.slice(1).join(' ') }
      : { icon: 'engine', value: text };
  }

  const anoMatch = text.match(/^ano\s+(.+)$/i);
  if (anoMatch) {
    return { icon: 'calendar', label: 'Ano', value: anoMatch[1].trim() };
  }

  const tracaoMatch = text.match(/^tra[çc][ãa]o\s+(.+)$/i);
  if (tracaoMatch) {
    return { icon: 'gear', label: 'Tração', value: tracaoMatch[1].trim() };
  }
  if (/^\d\s*x\s*\d$/i.test(text)) {
    return { icon: 'gear', label: 'Tração', value: text.replace(/\s+/g, '') };
  }

  if (/^(c[âa]mbio\s+)?(manual|autom[áa]tic[oa]|automatizad[oa]|i-shift|opticruise)/i.test(text)) {
    const cleaned = text.replace(/^c[âa]mbio\s+/i, '').trim();
    return { icon: 'axle', value: cleaned || text };
  }

  if (/\bkm\b/i.test(text)) {
    const val = text.replace(/\s*km\s*/i, '').trim();
    return { icon: 'speed', label: 'KM', value: val || text };
  }

  if (/\/[A-Z]{2}$/i.test(text) || /,\s*[A-Z]{2}$/i.test(text)) {
    const locMatch = text.match(/^(.+?)\s*[/,]\s*([A-Za-z]{2})$/);
    if (locMatch) {
      const formattedCity = titleCaseCityPt(locMatch[1]);
      return { icon: 'location', label: formattedCity, value: locMatch[2].toUpperCase() };
    }
    return { icon: 'location', value: text };
  }

  const implementIcon = classifyImplementIcon(text);
  if (implementIcon) {
    const words = text.split(/\s+/);
    if (words.length >= 2) {
      return { icon: implementIcon, label: words[0], value: words.slice(1).join(' ') };
    }
    return { icon: implementIcon, value: text };
  }

  if (isFuelSpecText(text)) {
    const words = text.split(/\s+/);
    if (words.length >= 2) {
      return { icon: 'fuel', label: words[0], value: words.slice(1).join(' ') };
    }
    return { icon: 'fuel', value: text };
  }

  const words = text.split(/\s+/);
  if (words.length === 2 && words[0].length <= 10 && words[1].length <= 12) {
    return { icon: 'check', label: words[0], value: words[1] };
  }

  return { icon: 'check', value: text };
}

export function splitPriceDisplay(priceText: string): { prefix: string; amount: string } {
  const clean = (priceText || '').trim();
  const match = clean.match(/^R\$\s*(.+)$/i);
  if (match) {
    return { prefix: 'R$', amount: match[1].trim() };
  }
  return { prefix: '', amount: clean || 'Sob consulta' };
}

function drawSmartPhotoFramed(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1,
  panX = 0
) {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const imgAspect = iw / ih;
  const boxAspect = dw / dh;
  const ratioMismatch = Math.max(imgAspect / boxAspect, boxAspect / imgAspect);

  if (ratioMismatch > 1.75) {
    ctx.save();
    ctx.filter = 'blur(14px) brightness(0.45)';
    drawCoverZoomed(ctx, img, dx - 16, dy - 16, dw + 32, dh + 32, 1.08, 0, 0);
    ctx.restore();

    const fitScale = Math.min(dw / iw, dh / ih) * Math.max(1, zoom * activePhotoRenderStyle.zoom);
    const rw = iw * fitScale;
    const rh = ih * fitScale;
    const rx = dx + (dw - rw) / 2 + dw * activePhotoRenderStyle.offsetX * 0.4;
    const ry = dy + (dh - rh) / 2 + dh * activePhotoRenderStyle.offsetY * 0.4;
    ctx.save();
    if (activePhotoRenderStyle.filterCss && activePhotoRenderStyle.filterCss !== 'none') {
      ctx.filter = activePhotoRenderStyle.filterCss;
    }
    ctx.drawImage(img, rx, ry, rw, rh);
    ctx.restore();
    return;
  }

  drawCoverZoomed(ctx, img, dx, dy, dw, dh, zoom, panX, 0);
}

function drawVectorTruckLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  goldLight: string,
  goldDeep: string
) {
  ctx.save();
  const unit = size / 100;
  ctx.translate(x, y);

  // Sweeping golden speed arc above the truck cab
  const arcGrad = ctx.createLinearGradient(0, 22 * unit, 96 * unit, 6 * unit);
  arcGrad.addColorStop(0, goldDeep);
  arcGrad.addColorStop(0.55, goldLight);
  arcGrad.addColorStop(1, '#fef08a');
  ctx.strokeStyle = arcGrad;
  ctx.lineWidth = 6 * unit;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4 * unit, 56 * unit);
  ctx.quadraticCurveTo(22 * unit, 4 * unit, 94 * unit, 10 * unit);
  ctx.stroke();

  // Rear flatbed / trailer line
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 14 * unit, 56 * unit, 36 * unit, 15 * unit, 3 * unit);
  ctx.fill();
  ctx.fillStyle = '#071c44';
  ctx.fillRect(18 * unit, 60 * unit, 28 * unit, 4 * unit);

  // Modern cab-over heavy truck body
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(46 * unit, 28 * unit);
  ctx.lineTo(84 * unit, 28 * unit);
  ctx.quadraticCurveTo(92 * unit, 28 * unit, 94 * unit, 38 * unit);
  ctx.lineTo(96 * unit, 73 * unit);
  ctx.quadraticCurveTo(96 * unit, 79 * unit, 88 * unit, 79 * unit);
  ctx.lineTo(44 * unit, 79 * unit);
  ctx.lineTo(44 * unit, 34 * unit);
  ctx.quadraticCurveTo(44 * unit, 28 * unit, 46 * unit, 28 * unit);
  ctx.closePath();
  ctx.fill();

  // Windshield cutout
  ctx.fillStyle = '#06183b';
  ctx.beginPath();
  ctx.moveTo(52 * unit, 35 * unit);
  ctx.lineTo(83 * unit, 35 * unit);
  ctx.lineTo(87 * unit, 50 * unit);
  ctx.lineTo(52 * unit, 50 * unit);
  ctx.closePath();
  ctx.fill();

  // Grille horizontal bars
  ctx.fillStyle = '#06183b';
  ctx.fillRect(60 * unit, 56 * unit, 28 * unit, 3.8 * unit);
  ctx.fillRect(62 * unit, 62 * unit, 26 * unit, 3.8 * unit);
  ctx.fillRect(64 * unit, 68 * unit, 24 * unit, 3.4 * unit);

  // Wheels
  const drawWheel = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#041029';
    ctx.fill();
    ctx.lineWidth = 3.2 * unit;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  };
  drawWheel(24 * unit, 77 * unit, 8 * unit);
  drawWheel(39 * unit, 77 * unit, 8 * unit);
  drawWheel(56 * unit, 79 * unit, 9 * unit);

  ctx.restore();
}

function drawCheckCircleIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  circleColor: string,
  checkColor: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = circleColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx - r * 0.42, cy + r * 0.04);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.36);
  ctx.lineTo(cx + r * 0.46, cy - r * 0.3);
  ctx.strokeStyle = checkColor;
  ctx.lineWidth = Math.max(2, r * 0.24);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawShieldCheckIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  fill: string | null,
  stroke: string,
  checkColor: string
) {
  ctx.save();
  const h = size;
  const w = size * 0.86;
  const top = cy - h * 0.5;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.lineTo(cx + w * 0.5, top + h * 0.16);
  ctx.lineTo(cx + w * 0.46, top + h * 0.54);
  ctx.quadraticCurveTo(cx + w * 0.34, top + h * 0.86, cx, top + h);
  ctx.quadraticCurveTo(cx - w * 0.34, top + h * 0.86, cx - w * 0.46, top + h * 0.54);
  ctx.lineTo(cx - w * 0.5, top + h * 0.16);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2, size * 0.095);
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - w * 0.24, cy + h * 0.02);
  ctx.lineTo(cx - w * 0.05, cy + h * 0.2);
  ctx.lineTo(cx + w * 0.26, cy - h * 0.16);
  ctx.strokeStyle = checkColor;
  ctx.lineWidth = Math.max(2, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawMapPinIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  const r = size * 0.34;
  const topY = cy - size * 0.12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, topY, r, Math.PI * 0.88, Math.PI * 2.12, false);
  ctx.lineTo(cx, cy + size * 0.48);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, topY, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = '#030d24';
  ctx.fill();

  // Base horizontal underline
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.85, cy + size * 0.48);
  ctx.lineTo(cx + r * 0.85, cy + size * 0.48);
  ctx.stroke();
  ctx.restore();
}

function drawSpecVectorIcon(
  ctx: CanvasRenderingContext2D,
  kind: SpecIconKind,
  cx: number,
  cy: number,
  size: number,
  color: string,
  innerBg = '#04122d'
) {
  drawTruckSpecVectorIcon(ctx, kind, cx, cy, size, color, innerBg);
}

function drawWhatsAppBubbleIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI * 0.82, Math.PI * 2.58, false);
  ctx.lineTo(cx - r * 0.96, cy + r * 0.96);
  ctx.closePath();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(3, r * 0.17);
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.34, cy - r * 0.36);
  ctx.quadraticCurveTo(cx - r * 0.46, cy - r * 0.22, cx - r * 0.32, cy + r * 0.04);
  ctx.quadraticCurveTo(cx - r * 0.14, cy + r * 0.32, cx + r * 0.18, cy + r * 0.42);
  ctx.quadraticCurveTo(cx + r * 0.38, cy + r * 0.46, cx + r * 0.46, cy + r * 0.3);
  ctx.lineTo(cx + r * 0.44, cy + r * 0.18);
  ctx.lineTo(cx + r * 0.24, cy + r * 0.1);
  ctx.lineTo(cx + r * 0.14, cy + r * 0.2);
  ctx.quadraticCurveTo(cx - r * 0.04, cy + r * 0.14, cx - r * 0.16, cy - r * 0.04);
  ctx.lineTo(cx - r * 0.08, cy - r * 0.16);
  ctx.lineTo(cx - r * 0.18, cy - r * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHandshakeIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  const r = size * 0.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.09);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.92, cy - r * 0.16);
  ctx.lineTo(cx - r * 0.42, cy - r * 0.46);
  ctx.lineTo(cx + r * 0.08, cy - r * 0.14);
  ctx.lineTo(cx + r * 0.44, cy - r * 0.46);
  ctx.lineTo(cx + r * 0.92, cy - r * 0.12);
  ctx.lineTo(cx + r * 0.48, cy + r * 0.48);
  ctx.lineTo(cx - r * 0.14, cy + r * 0.52);
  ctx.lineTo(cx - r * 0.64, cy + r * 0.24);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - r * 0.18, cy + r * 0.06);
  ctx.lineTo(cx + r * 0.26, cy + r * 0.24);
  ctx.stroke();
  ctx.restore();
}

function drawQrSparkRays(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  centerY: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, size * 0.095);
  ctx.lineCap = 'round';
  const rays = [
    { angle: -0.58, inner: 0.12, outer: 0.48 },
    { angle: -0.18, inner: 0.14, outer: 0.55 },
    { angle: 0.22, inner: 0.14, outer: 0.52 },
    { angle: 0.62, inner: 0.12, outer: 0.44 },
  ];
  rays.forEach(({ angle, inner, outer }) => {
    ctx.beginPath();
    ctx.moveTo(rightX + Math.cos(angle) * (size * inner), centerY + Math.sin(angle) * (size * inner));
    ctx.lineTo(rightX + Math.cos(angle) * (size * outer), centerY + Math.sin(angle) * (size * outer));
    ctx.stroke();
  });
  ctx.restore();
}

function drawConcessionariaOuroFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  anim?: CreativeAnimationFrameState
): void {
  const isVertical = height > width * 1.35; // 9:16
  const isWide = width > height * 1.3; // 16:9
  const isPortraitFeed = height > width * 1.1 && !isVertical; // 4:5
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const fontDisplay = '"Plus Jakarta Sans", "Outfit", system-ui, -apple-system, sans-serif';
  const isDefaultGold =
    !config.accentColor ||
    config.accentColor.toLowerCase() === '#eab308' ||
    config.accentColor.toLowerCase() === '#facc15';
  const goldLight = isDefaultGold ? '#facc15' : config.accentColor;
  const goldDeep = isDefaultGold ? '#f59e0b' : config.accentColor;
  const accentFg = getContrastingTextColor(goldLight);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const wordmark = splitBrandWordmark(config.brandName);
  const headlineParts = splitImpactHeadline(config.headline, config.specItems);
  const priceParts = splitPriceDisplay(config.priceText);

  // Render the flagship VW 17250 Concessionária Vitrine poster across 1:1, 4:5, and 9:16
  // in BOTH Multi-Photo (hero + up to 3 smart-centered thumbnails) AND Single-Photo (full-stage hero) modes!
  if (!anim && !isWide) {
    const showThumbs = Boolean(config.showMosaic && assets.photos.length >= 2);
    const dedupedSpecs = dedupePosterSpecItems(config.specItems, headlineParts);
    const vitrineSpecs: VitrineSpecEntry[] = dedupedSpecs.map((raw) => {
      const parsed = parseSpecCardItem(raw);
      let icon: VitrineSpecEntry['icon'] = parsed.icon;
      if (
        (parsed.icon === 'gear' || parsed.icon === 'axle') &&
        parsed.value &&
        /^\d\s*x\s*\d$/i.test(parsed.value)
      ) {
        icon = 'axle';
      }

      if (parsed.icon === 'location' && parsed.label && parsed.value) {
        return { icon: 'location', text: parsed.label, subtext: parsed.value };
      }
      if (parsed.icon === 'speed' && parsed.value) {
        return { icon: 'speed', text: `${parsed.value} km` };
      }
      return { icon, text: raw };
    });

    const taglineLines: [string, string, string] | undefined =
      config.fipeCompareText && /fipe/i.test(config.fipeCompareText)
        ? ['Oportunidade', config.fipeCompareText.slice(0, 22), 'aproveite agora!']
        : undefined;

    drawConcessionariaVitrinePoster(ctx, width, height, {
      heroPhoto: assets.photos[0] || null,
      extraPhotos: showThumbs ? assets.photos.slice(1, 4) : [],
      brandLogoImg: assets.defaultBrandLogo || null,
      customLogoImg: assets.logo || null,
      qrImage: assets.qrImage || null,
      wordmark,
      headlineParts,
      specs: vitrineSpecs,
      pricePrefix: priceParts.prefix,
      priceAmount: priceParts.amount,
      badgeText: config.kicker || 'PRONTO PARA RODAR',
      whatsappText: config.whatsapp || '',
      taglineLines,
      showPrice: config.showPrice,
      showBadge: Boolean(config.kicker?.trim()),
      showWhatsapp: true,
      showThumbnails: showThumbs,
      showQrCode: Boolean(config.showQrCode && assets.qrImage),
      accentColor: config.accentColor,
      visibilityMode: config.visibilityMode,
      photoEnhancement: config.photoEnhancement,
      attentionBadge: config.attentionBadge,
      photoZoom: config.photoZoom,
      photoOffsetX: config.photoOffsetX,
      photoOffsetY: config.photoOffsetY,
    });
    ctx.restore();
    return;
  }

  // Reusable helpers for the signature elements of this layout
  const drawSlantedKickerRibbon = (rx: number, ry: number, rh: number, textScale = 1) => {
    if (!config.kicker) return;
    const rawKicker = config.kicker.toUpperCase().trim();
    const words = rawKicker.split(/\s+/).filter(Boolean);
    let line1 = rawKicker;
    let line2 = '';
    if (words.length >= 2) {
      if (words[0].length <= 8) {
        line1 = words[0];
        line2 = words.slice(1).join(' ');
      } else {
        const mid = Math.ceil(words.length / 2);
        line1 = words.slice(0, mid).join(' ');
        line2 = words.slice(mid).join(' ');
      }
    }

    const kFont = Math.round(rh * (line2 ? 0.30 : 0.34) * textScale);
    ctx.font = `italic 900 ${kFont}px ${fontDisplay}`;
    const maxTextW = Math.max(ctx.measureText(line1).width, line2 ? ctx.measureText(line2).width : 0);
    const circleR = Math.round(rh * 0.28);
    const padL = Math.round(rh * 0.36);
    const slant = Math.round(rh * 0.42);
    const ribbonW = Math.min(width * 0.56, padL + circleR * 2 + Math.round(rh * 0.26) + maxTextW + slant + Math.round(rh * 0.28));

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = s(18);
    ctx.shadowOffsetY = s(6);
    const grad = ctx.createLinearGradient(rx, ry, rx + ribbonW, ry + rh);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(0.55, goldLight);
    grad.addColorStop(1, goldDeep);

    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + ribbonW - slant, ry - Math.round(rh * 0.1));
    ctx.lineTo(rx + ribbonW, ry + rh - Math.round(rh * 0.1));
    ctx.lineTo(rx, ry + rh);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Specular metallic reflection gliding across the yellow ribbon in Reels
    if (anim?.showReflections) {
      ctx.save();
      ctx.clip();
      const speed = anim.textAnim === 'urgencia' ? 4.4 : 2.8;
      drawDiagonalSheen(ctx, rx, ry - Math.round(rh * 0.1), ribbonW, rh * 1.15, anim.progress * speed + 0.15, 0.55);
      ctx.restore();
    }
    ctx.restore();

    const cx = rx + padL + circleR;
    const cy = ry + rh * 0.5;
    drawCheckCircleIcon(ctx, cx, cy, circleR, '#04122d', goldLight);

    const textX = cx + circleR + Math.round(rh * 0.2);
    ctx.fillStyle = isDefaultGold ? '#04122d' : accentFg;
    ctx.font = `italic 900 ${kFont}px ${fontDisplay}`;
    ctx.textBaseline = 'middle';
    if (line2) {
      ctx.fillText(line1, textX, ry + rh * 0.33);
      ctx.fillText(line2, textX, ry + rh * 0.67);
    } else {
      ctx.fillText(line1, textX, ry + rh * 0.5);
    }
  };

  const drawVerticalSpecStrip = (
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    specs: string[],
    drawLeadingDivider = true
  ) => {
    const list = specs.slice(0, 4);
    if (list.length === 0) return;
    const colW = sw / list.length;

    if (drawLeadingDivider) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = Math.max(1.5, s(2));
      ctx.beginPath();
      ctx.moveTo(sx + s(6), sy + sh * 0.04);
      ctx.lineTo(sx - s(4), sy + sh * 0.96);
      ctx.stroke();
      ctx.restore();
    }

    list.forEach((raw, idx) => {
      const colX = sx + idx * colW;
      const centerX = colX + colW / 2;
      const parsed = parseSpecCardItem(raw);

      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(Math.round(colX), Math.round(sy + sh * 0.12), Math.max(1, s(1.6)), Math.round(sh * 0.78));
      }

      const iconSize = Math.round(Math.min(colW * 0.48, sh * 0.34));
      drawSpecVectorIcon(ctx, parsed.icon, centerX, sy + sh * 0.32, iconSize, '#ffffff');

      const maxTextW = colW - s(10);
      const baseFont = Math.max(13, Math.round(sh * 0.145));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8fafc';

      if (parsed.label) {
        if (parsed.icon === 'location') {
          // Wrap long Brazilian city names cleanly across up to 2 crisp lines + bold UF underneath
          const cityFont = Math.max(13, Math.round(baseFont * 0.86));
          ctx.font = `600 ${cityFont}px ${fontDisplay}`;
          const cityLines = wrapLines(ctx, parsed.label, maxTextW, 2);
          if (cityLines.length === 2) {
            ctx.fillText(cityLines[0], centerX, sy + sh * 0.59);
            ctx.fillText(cityLines[1], centerX, sy + sh * 0.72);
          } else {
            let f1 = baseFont;
            ctx.font = `600 ${f1}px ${fontDisplay}`;
            while (f1 > 12 && ctx.measureText(cityLines[0] || parsed.label).width > maxTextW) {
              f1 -= 1;
              ctx.font = `600 ${f1}px ${fontDisplay}`;
            }
            ctx.fillText(cityLines[0] || parsed.label, centerX, sy + sh * 0.65);
          }
          ctx.fillStyle = goldLight;
          ctx.font = `900 ${Math.round(baseFont * 1.02)}px ${fontDisplay}`;
          ctx.fillText(parsed.value, centerX, sy + sh * 0.89);
        } else {
          let f1 = baseFont;
          ctx.font = `600 ${f1}px ${fontDisplay}`;
          while (f1 > 12 && ctx.measureText(parsed.label).width > maxTextW) {
            f1 -= 1;
            ctx.font = `600 ${f1}px ${fontDisplay}`;
          }
          ctx.fillText(parsed.label, centerX, sy + sh * 0.66);

          let f2 = Math.round(baseFont * 1.02);
          ctx.font = `800 ${f2}px ${fontDisplay}`;
          while (f2 > 12 && ctx.measureText(parsed.value).width > maxTextW) {
            f2 -= 1;
            ctx.font = `800 ${f2}px ${fontDisplay}`;
          }
          ctx.fillText(parsed.value, centerX, sy + sh * 0.86);
        }
      } else {
        const valFont = Math.max(13, Math.round(baseFont * 0.98));
        ctx.font = `700 ${valFont}px ${fontDisplay}`;
        const valLines = wrapLines(ctx, parsed.value, maxTextW, 2);
        if (valLines.length === 2) {
          ctx.fillText(valLines[0], centerX, sy + sh * 0.66);
          ctx.fillText(valLines[1], centerX, sy + sh * 0.84);
        } else {
          let f = valFont;
          while (f > 12 && ctx.measureText(valLines[0] || parsed.value).width > maxTextW) {
            f -= 1;
            ctx.font = `700 ${f}px ${fontDisplay}`;
          }
          ctx.fillText(valLines[0] || parsed.value, centerX, sy + sh * 0.72);
        }
      }
    });
    ctx.textAlign = 'left';
  };

  const drawFoldedYellowPriceRibbon = (px: number, py: number, pw: number, ph: number) => {
    const slant = Math.round(ph * 0.16);
    const radius = Math.min(s(22), Math.round(ph * 0.14));

    // Warm golden ambient glow behind ribbon
    ctx.save();
    ctx.shadowColor = 'rgba(250, 204, 21, 0.38)';
    ctx.shadowBlur = s(28);
    ctx.shadowOffsetY = s(8);

    const ribGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    ribGrad.addColorStop(0, '#fef08a');
    ribGrad.addColorStop(0.35, goldLight);
    ribGrad.addColorStop(1, goldDeep);

    ctx.beginPath();
    ctx.moveTo(px + slant + radius, py);
    ctx.lineTo(px + pw - radius, py);
    ctx.quadraticCurveTo(px + pw, py, px + pw - s(4), py + radius);
    ctx.lineTo(px + pw - slant, py + ph - radius);
    ctx.quadraticCurveTo(px + pw - slant - s(4), py + ph, px + pw - slant - radius, py + ph);
    ctx.lineTo(px + radius, py + ph);
    ctx.quadraticCurveTo(px, py + ph, px + s(4), py + ph - radius);
    ctx.lineTo(px + slant, py + radius);
    ctx.quadraticCurveTo(px + slant + s(4), py, px + slant + radius, py);
    ctx.closePath();
    ctx.fillStyle = ribGrad;
    ctx.fill();

    // Animated glossy metallic gold sheen gliding over the price ribbon
    if (anim?.showReflections) {
      ctx.save();
      ctx.clip();
      const speed = anim.textAnim === 'urgencia' ? 4.8 : 3.1;
      drawDiagonalSheen(ctx, px, py, pw, ph, anim.progress * speed + 0.35, 0.58);
      ctx.restore();
    }
    ctx.restore();

    // Subtle folded-ribbon ear accents (bottom-left & top-right)
    ctx.save();
    ctx.fillStyle = isDefaultGold ? 'rgba(180, 118, 6, 0.42)' : 'rgba(0, 0, 0, 0.18)';
    // Bottom-left fold
    ctx.beginPath();
    ctx.moveTo(px + s(6), py + ph - s(28));
    ctx.lineTo(px + s(34), py + ph);
    ctx.lineTo(px + s(8), py + ph);
    ctx.closePath();
    ctx.fill();
    // Top-right fold
    ctx.beginPath();
    ctx.moveTo(px + pw - s(38), py);
    ctx.lineTo(px + pw - s(4), py + s(28));
    ctx.lineTo(px + pw - s(38), py + s(28));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Crisp top specular highlight line
    ctx.save();
    const hiGrad = ctx.createLinearGradient(px + slant, py, px + pw, py);
    hiGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hiGrad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    hiGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hiGrad;
    ctx.fillRect(px + slant + s(24), py + s(2), pw - slant - s(64), Math.max(2, s(3)));
    ctx.restore();

    // Price typography inside ribbon (massive dark-navy bold italic)
    const inkColor = isDefaultGold ? '#04122d' : accentFg;
    const innerPadL = slant + Math.round(ph * 0.14);
    const innerMaxW = pw - slant * 2 - Math.round(ph * 0.24);

    if (config.showPrice) {
      const prefixFont = Math.round(ph * 0.30);
      let amountFont = Math.round(ph * 0.62);
      const baselineY = py + Math.round(ph * 0.72);

      if (priceParts.prefix) {
        ctx.font = `italic 900 ${prefixFont}px ${fontDisplay}`;
        const prefW = ctx.measureText(`${priceParts.prefix} `).width;
        ctx.font = `italic 900 ${amountFont}px ${fontDisplay}`;
        while (amountFont > s(28) && ctx.measureText(priceParts.amount).width > innerMaxW - prefW) {
          amountFont -= 2;
          ctx.font = `italic 900 ${amountFont}px ${fontDisplay}`;
        }
        const totalTextW = prefW + ctx.measureText(priceParts.amount).width;
        const startX = px + slant + Math.max(Math.round(ph * 0.12), (pw - slant * 2 - totalTextW) / 2);

        ctx.fillStyle = inkColor;
        ctx.textBaseline = 'alphabetic';
        ctx.font = `italic 900 ${prefixFont}px ${fontDisplay}`;
        ctx.fillText(priceParts.prefix, startX, baselineY - Math.round(amountFont * 0.14));

        ctx.font = `italic 900 ${amountFont}px ${fontDisplay}`;
        ctx.fillText(priceParts.amount, startX + prefW, baselineY);
      } else {
        ctx.font = `italic 900 ${amountFont}px ${fontDisplay}`;
        while (amountFont > s(24) && ctx.measureText(priceParts.amount).width > innerMaxW) {
          amountFont -= 2;
          ctx.font = `italic 900 ${amountFont}px ${fontDisplay}`;
        }
        ctx.fillStyle = inkColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(priceParts.amount, px + pw / 2, py + ph * 0.52);
        ctx.textAlign = 'left';
      }
    } else {
      ctx.fillStyle = inkColor;
      ctx.font = `italic 900 ${Math.round(ph * 0.28)}px ${fontDisplay}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Consulte condições especiais', px + innerPadL + innerMaxW / 2 - s(10), py + ph * 0.52);
      ctx.textAlign = 'left';
    }
  };

  const drawWhatsAppPillAndQr = (rx: number, ry: number, totalW: number, rowH: number) => {
    const showQr = Boolean(config.showQrCode && assets.qrImage);
    const sparkSpace = showQr ? s(30) : 0;
    const qrSize = showQr ? rowH : 0;
    const gap = showQr ? s(28) : 0;
    const btnW = showQr ? totalW - qrSize - gap - sparkSpace : totalW;
    const pillRadius = Math.round(rowH / 2);

    // Glossy emerald-green pill CTA
    ctx.save();
    ctx.shadowColor = 'rgba(22, 163, 74, 0.55)';
    ctx.shadowBlur = s(24);
    const waGrad = ctx.createLinearGradient(rx, ry, rx, ry + rowH);
    waGrad.addColorStop(0, '#2dd36f');
    waGrad.addColorStop(0.45, '#16a34a');
    waGrad.addColorStop(1, '#0f7a35');
    drawRoundedRect(ctx, rx, ry, btnW, rowH, pillRadius);
    ctx.fillStyle = waGrad;
    ctx.fill();
    ctx.restore();

    // Top specular glass highlight + animated diagonal reflection inside WhatsApp pill
    ctx.save();
    drawRoundedRect(ctx, rx, ry, btnW, rowH, pillRadius);
    ctx.clip();
    const gloss = ctx.createLinearGradient(rx, ry, rx, ry + rowH * 0.5);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(rx, ry, btnW, rowH * 0.5);
    if (anim?.showReflections) {
      const waSpeed = anim.textAnim === 'urgencia' ? 4.5 : 2.9;
      drawDiagonalSheen(ctx, rx, ry, btnW, rowH, anim.progress * waSpeed + 0.62, 0.52);
    }
    ctx.restore();

    // Bright luminous mint border
    drawRoundedRect(ctx, rx, ry, btnW, rowH, pillRadius);
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.85)';
    ctx.lineWidth = s(2.8);
    ctx.stroke();

    // WhatsApp vector bubble icon
    const waR = Math.round(rowH * 0.29);
    const waCx = rx + Math.round(rowH * 0.56);
    const waCy = ry + rowH / 2;
    drawWhatsAppBubbleIcon(ctx, waCx, waCy, waR);

    // Right chevron '>' inside pill
    const chevX = rx + btnW - Math.round(rowH * 0.36);
    const chevH = Math.round(rowH * 0.16);
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(3, Math.round(rowH * 0.04));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(chevX - chevH * 0.6, waCy - chevH);
    ctx.lineTo(chevX + chevH * 0.3, waCy);
    ctx.lineTo(chevX - chevH * 0.6, waCy + chevH);
    ctx.stroke();
    ctx.restore();

    // Two-line crisp bold white CTA text
    const textX = waCx + waR + Math.round(rowH * 0.22);
    const maxTextW = Math.max(s(120), chevX - chevH - textX - s(14));
    const ctaClean = (config.ctaText || '').trim();
    const isStandardDefault =
      !ctaClean || /^chame no whatsapp e agende sua visita$/i.test(ctaClean) || /^entre em contato pelo whatsapp$/i.test(ctaClean);
    let ctaLine1 = 'Entre em contato';
    let ctaLine2 = 'pelo WhatsApp';

    if (!isStandardDefault) {
      const words = ctaClean.split(/\s+/);
      if (words.length >= 3) {
        const splitAt = Math.ceil(words.length / 2);
        ctaLine1 = words.slice(0, splitAt).join(' ');
        ctaLine2 = words.slice(splitAt).join(' ');
      } else {
        ctaLine1 = ctaClean;
        ctaLine2 = config.whatsapp || 'Atendimento imediato';
      }
    }

    let fSize = Math.round(rowH * 0.265);
    ctx.font = `800 ${fSize}px ${fontDisplay}`;
    while (
      fSize > 13 &&
      (ctx.measureText(ctaLine1).width > maxTextW || ctx.measureText(ctaLine2).width > maxTextW)
    ) {
      fSize -= 1;
      ctx.font = `800 ${fSize}px ${fontDisplay}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(ctaLine1, textX, ry + rowH * 0.36);
    ctx.fillText(ctaLine2, textX, ry + rowH * 0.67);

    // White QR Code card + energetic golden spark rays on the right
    if (showQr && assets.qrImage) {
      const qx = rx + btnW + gap;
      const qrPad = Math.max(4, Math.round(qrSize * 0.08));
      drawRoundedRect(ctx, qx, ry, qrSize, qrSize, Math.min(s(22), Math.round(qrSize * 0.14)));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.drawImage(assets.qrImage, qx + qrPad, ry + qrPad, qrSize - qrPad * 2, qrSize - qrPad * 2);

      drawQrSparkRays(ctx, qx + qrSize + s(6), ry + qrSize * 0.34, Math.round(qrSize * 0.34), goldLight);

      if (config.whatsapp && rowH >= s(96)) {
        ctx.fillStyle = 'rgba(219, 234, 254, 0.88)';
        ctx.font = `700 ${Math.max(10, s(15))}px ${fontDisplay}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(config.whatsapp, qx + qrSize / 2, ry + qrSize + s(6));
        ctx.textAlign = 'left';
      }
    }
  };

  const drawTrustFooterWithGoldWave = (barH: number) => {
    const barY = height - barH;

    // Glowing ice-blue top hairline across footer
    const topLine = ctx.createLinearGradient(0, barY, width, barY);
    topLine.addColorStop(0, 'rgba(96, 165, 250, 0.3)');
    topLine.addColorStop(0.5, 'rgba(191, 219, 254, 0.72)');
    topLine.addColorStop(1, 'rgba(96, 165, 250, 0.3)');
    ctx.fillStyle = topLine;
    ctx.fillRect(0, barY, width, Math.max(1.5, s(2)));

    // Sweeping golden-yellow curved wave rising cleanly along far bottom-right (never collides with text)
    ctx.save();
    const waveGrad = ctx.createLinearGradient(width * 0.68, height, width, barY + barH * 0.2);
    waveGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
    waveGrad.addColorStop(0.28, goldDeep);
    waveGrad.addColorStop(0.75, goldLight);
    waveGrad.addColorStop(1, '#fde047');
    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.62, height);
    ctx.quadraticCurveTo(width * 0.84, height - barH * 0.06, width, barY + barH * 0.14);
    ctx.lineTo(width, barY + barH * 0.44);
    ctx.quadraticCurveTo(width * 0.87, height - barH * 0.02, width * 0.74, height);
    ctx.closePath();
    ctx.fill();

    // Secondary soft cobalt wave underneath gold ribbon at far bottom-right
    const blueWave = ctx.createLinearGradient(width * 0.78, height, width, barY + barH * 0.5);
    blueWave.addColorStop(0, 'rgba(30, 64, 175, 0)');
    blueWave.addColorStop(1, 'rgba(37, 99, 235, 0.55)');
    ctx.fillStyle = blueWave;
    ctx.beginPath();
    ctx.moveTo(width * 0.76, height);
    ctx.quadraticCurveTo(width * 0.9, height - barH * 0.1, width, barY + barH * 0.52);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 3 Trust Pillars cleanly contained left of the bottom-right golden wave
    const cy = barY + Math.round(barH * 0.46);
    const iconSize = Math.round(barH * 0.4);
    const labelFont = Math.max(11, Math.round(barH * 0.175));
    const usableW = Math.round(width * 0.74);
    const startX = s(28);
    const pillars = [
      { kind: 'handshake' as const, l1: 'Negociação', l2: 'Segura' },
      { kind: 'shield' as const, l1: 'Veículos', l2: 'Revisados' },
      { kind: 'pin' as const, l1: 'Atendimento', l2: 'Todo o Brasil' },
    ];
    const colW = usableW / pillars.length;

    pillars.forEach((p, idx) => {
      const x0 = startX + idx * colW;
      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.fillRect(Math.round(x0 - s(10)), Math.round(barY + barH * 0.2), Math.max(1, s(1.8)), Math.round(barH * 0.52));
      }

      const icx = x0 + iconSize * 0.5;
      if (p.kind === 'handshake') {
        drawHandshakeIcon(ctx, icx, cy, iconSize * 1.08, '#ffffff');
      } else if (p.kind === 'shield') {
        drawShieldCheckIcon(ctx, icx, cy, iconSize * 0.94, null, '#ffffff', '#ffffff');
      } else {
        drawMapPinIcon(ctx, icx, cy, iconSize * 0.94, '#ffffff');
      }

      const tx = x0 + iconSize + s(10);
      ctx.fillStyle = '#f8fafc';
      ctx.font = `600 ${labelFont}px ${fontDisplay}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(p.l1, tx, cy - Math.round(labelFont * 0.58));
      ctx.fillText(p.l2, tx, cy + Math.round(labelFont * 0.58));
    });
  };

  // =========================================================================
  // 16:9 WIDE COMMERCIAL BANNER (Full-Bleed Split Diagonal)
  // =========================================================================
  if (isWide) {
    const footerH = s(58);
    const bodyH = height - footerH;
    const splitX = Math.round(width * 0.53);

    // Base dark navy canvas
    const wideBg = ctx.createLinearGradient(0, 0, width, height);
    wideBg.addColorStop(0, '#02091c');
    wideBg.addColorStop(0.5, '#071f52');
    wideBg.addColorStop(1, '#020817');
    ctx.fillStyle = wideBg;
    ctx.fillRect(0, 0, width, height);

    // Left full-bleed photo with subtle right diagonal cut
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(splitX + s(26), 0);
    ctx.lineTo(splitX - s(16), bodyH);
    ctx.lineTo(0, bodyH);
    ctx.closePath();
    ctx.clip();
    drawAnimatedPhotoStage(ctx, 0, 0, splitX + s(28), bodyH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.065,
      staticZoom: 1.0,
      placeholderTop: '#0c234d',
      placeholderBottom: '#071530',
    });
    ctx.restore();

    // Diagonal golden accent separator along the photo edge
    ctx.save();
    const diagGrad = ctx.createLinearGradient(splitX + s(26), 0, splitX - s(16), bodyH);
    diagGrad.addColorStop(0, goldLight);
    diagGrad.addColorStop(0.55, goldDeep);
    diagGrad.addColorStop(1, '#fde047');
    ctx.strokeStyle = diagGrad;
    ctx.lineWidth = s(7);
    ctx.beginPath();
    ctx.moveTo(splitX + s(26), 0);
    ctx.lineTo(splitX - s(16), bodyH);
    ctx.stroke();
    ctx.restore();

    // Compact dark curved brand header over top-left of photo
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(splitX + s(26), 0);
    ctx.lineTo(splitX + s(18), s(84));
    ctx.quadraticCurveTo(splitX * 0.45, s(106), 0, s(96));
    ctx.closePath();
    ctx.fillStyle = 'rgba(3, 12, 34, 0.94)';
    ctx.fill();

    ctx.strokeStyle = goldLight;
    ctx.lineWidth = s(5);
    ctx.beginPath();
    ctx.moveTo(0, s(96));
    ctx.quadraticCurveTo(splitX * 0.45, s(106), splitX + s(18), s(84));
    ctx.stroke();
    ctx.restore();

    // Brand 3D die-cut truck + Brazil map sticker + metallic stacked wordmark in top-left header
    const wLogo = s(86);
    if (assets.logo) {
      ctx.save();
      drawRoundedRect(ctx, s(18), s(8), wLogo - s(10), wLogo - s(10), s(12));
      ctx.clip();
      drawCoverZoomed(ctx, assets.logo, s(18), s(8), wLogo - s(10), wLogo - s(10), 1);
      ctx.restore();
    } else if (assets.defaultBrandLogo) {
      drawAdaptiveStickerLogo(ctx, assets.defaultBrandLogo, s(12), s(3), wLogo, {
        isLightSurface: false,
        accentColor: goldLight,
        animProgress: anim?.progress,
        enableMotion: Boolean(anim?.showReflections),
      });
    } else {
      drawVectorTruckLogo(ctx, s(18), s(10), s(72), goldLight, goldDeep);
    }
    const bX = s(18) + wLogo;
    const bMaxW = Math.max(s(120), splitX - bX - s(8));
    let wFont1 = s(28);
    let wFont2 = s(26);
    ctx.save();
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = s(8);
    ctx.shadowOffsetY = s(2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 900 ${wFont1}px ${fontDisplay}`;
    while (wFont1 > s(16) && ctx.measureText(wordmark.line1).width > bMaxW) {
      wFont1 -= 1;
      ctx.font = `italic 900 ${wFont1}px ${fontDisplay}`;
    }
    ctx.fillText(wordmark.line1, bX, s(10));
    if (wordmark.line2) {
      const wGoldGrad = ctx.createLinearGradient(bX, s(38), bX, s(38) + wFont2);
      wGoldGrad.addColorStop(0, '#fef08a');
      wGoldGrad.addColorStop(0.5, goldLight);
      wGoldGrad.addColorStop(1, goldDeep);
      ctx.fillStyle = wGoldGrad;
      ctx.font = `italic 900 ${wFont2}px ${fontDisplay}`;
      while (wFont2 > s(15) && ctx.measureText(wordmark.line2).width > bMaxW) {
        wFont2 -= 1;
        ctx.font = `italic 900 ${wFont2}px ${fontDisplay}`;
      }
      ctx.fillText(wordmark.line2, bX, s(38));
    }
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `italic 700 ${s(13)}px ${fontDisplay}`;
    ctx.fillText('Compra • Venda • Troca', bX, s(68));
    ctx.restore();

    // Slanted yellow PRONTO PARA RODAR ribbon at bottom-left of photo
    drawSlantedKickerRibbon(0, bodyH - s(88), s(72), 0.92);

    // Right commercial column
    const rx = splitX + s(28);
    const rw = width - rx - s(24);
    let ry = s(18);

    // Top-right tagline "As melhores ofertas do Brasil!"
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 800 ${s(16)}px ${fontDisplay}`;
    ctx.fillText('As melhores', width - s(24), ry);
    ctx.fillStyle = goldLight;
    ctx.font = `italic 900 ${s(18)}px ${fontDisplay}`;
    ctx.fillText('ofertas do Brasil!', width - s(24), ry + s(18));
    ctx.textAlign = 'left';

    // Brand + Giant Gold Model + White Traction + Yellow Year Badge
    if (headlineParts.brandLine) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${s(32)}px ${fontDisplay}`;
      ctx.fillText(headlineParts.brandLine, rx, ry);
      ry += s(34);
    }

    let modelSize = s(46);
    const tractSize = s(36);
    ctx.font = `italic 900 ${modelSize}px ${fontDisplay}`;
    const tractW = headlineParts.tractionSuffix
      ? (() => {
          ctx.font = `italic 900 ${tractSize}px ${fontDisplay}`;
          return ctx.measureText(` ${headlineParts.tractionSuffix}`).width;
        })()
      : 0;
    ctx.font = `italic 900 ${modelSize}px ${fontDisplay}`;
    while (modelSize > s(24) && ctx.measureText(headlineParts.modelHighlight).width > rw - tractW - s(8)) {
      modelSize -= 2;
      ctx.font = `italic 900 ${modelSize}px ${fontDisplay}`;
    }
    ctx.fillStyle = goldLight;
    ctx.fillText(headlineParts.modelHighlight, rx, ry);
    if (headlineParts.tractionSuffix) {
      const mW = ctx.measureText(headlineParts.modelHighlight).width;
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${tractSize}px ${fontDisplay}`;
      ctx.fillText(` ${headlineParts.tractionSuffix}`, rx + mW, ry + Math.round((modelSize - tractSize) * 0.72));
    }
    ry += modelSize + s(6);

    // Slanted Yellow Year Badge
    if (headlineParts.yearLine) {
      const yFont = s(22);
      ctx.font = `italic 900 ${yFont}px ${fontDisplay}`;
      const yBadgeW = ctx.measureText(headlineParts.yearLine).width + s(38);
      const yBadgeH = s(36);
      ctx.beginPath();
      ctx.moveTo(rx + s(10), ry);
      ctx.lineTo(rx + yBadgeW, ry);
      ctx.lineTo(rx + yBadgeW - s(10), ry + yBadgeH);
      ctx.lineTo(rx, ry + yBadgeH);
      ctx.closePath();
      ctx.fillStyle = goldLight;
      ctx.fill();
      ctx.fillStyle = isDefaultGold ? '#04122d' : accentFg;
      ctx.textBaseline = 'middle';
      ctx.fillText(headlineParts.yearLine, rx + s(18), ry + yBadgeH / 2 + s(1));
      ry += yBadgeH + s(12);
    }

    // 4 Vertical-divider icon specs (strictly deduplicated against headline + year badge)
    const specH = s(92);
    const uniqueSpecsWide = dedupePosterSpecItems(config.specItems, headlineParts);
    drawVerticalSpecStrip(rx, ry, rw, specH, uniqueSpecsWide, false);

    // Bottom-anchored Price Ribbon + Emerald WhatsApp Pill & QR
    const waH = s(78);
    const priceH = s(94);
    const waY = bodyH - waH - s(16);
    const priceY = waY - priceH - s(14);
    drawFoldedYellowPriceRibbon(rx - s(6), priceY, rw + s(6), priceH);
    drawWhatsAppPillAndQr(rx, waY, rw, waH);

    drawTrustFooterWithGoldWave(footerH);
    ctx.restore();
    return;
  }

  // =========================================================================
  // VERTICAL 9:16, FEED PORTRAIT 4:5 & SQUARE 1:1 FULL-BLEED POSTER
  // =========================================================================
  const pad = s(30);
  const contentW = width - pad * 2;

  // Calibrated section heights across 9:16 (1080×1920), 4:5 (1080×1350), 1:1 (1080×1080)
  const headerLeftY = isVertical ? s(248) : isPortraitFeed ? s(176) : s(140);
  const headerRightY = isVertical ? s(192) : isPortraitFeed ? s(138) : s(112);
  const footerH = isVertical ? s(132) : isPortraitFeed ? s(96) : s(80);
  const ctaH = isVertical ? s(172) : isPortraitFeed ? s(120) : s(98);
  const priceH = isVertical ? s(192) : isPortraitFeed ? s(132) : s(108);
  const infoRowH = isVertical ? s(262) : isPortraitFeed ? s(188) : s(152);

  const ctaY = height - footerH - (isVertical ? s(36) : s(20)) - ctaH;
  const priceY = ctaY - (isVertical ? s(34) : s(20)) - priceH;
  const infoRowY = priceY - (isVertical ? s(34) : s(18)) - infoRowH;
  const lowerPanelTopY = infoRowY - (isVertical ? s(32) : s(20));

  // 1. Base Midnight-Navy Background (visible in lower info panel & behind curves)
  const bgGrad = ctx.createLinearGradient(0, lowerPanelTopY, width * 0.6, height);
  bgGrad.addColorStop(0, '#041230');
  bgGrad.addColorStop(0.45, '#072054');
  bgGrad.addColorStop(1, '#020816');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Atmospheric radial cobalt flares in lower half
  const lowerGlow = ctx.createRadialGradient(
    width * 0.78,
    priceY + priceH * 0.5,
    0,
    width * 0.78,
    priceY + priceH * 0.5,
    width * 0.55
  );
  lowerGlow.addColorStop(0, 'rgba(37, 99, 235, 0.32)');
  lowerGlow.addColorStop(1, 'rgba(2, 8, 22, 0)');
  ctx.fillStyle = lowerGlow;
  ctx.fillRect(0, lowerPanelTopY, width, height - lowerPanelTopY);

  // 2. Full-Bleed Edge-to-Edge Truck Photo Stage
  const photoTopY = Math.round(headerRightY - s(16));
  const photoBottomY = Math.round(lowerPanelTopY + s(34));
  const photoH = Math.max(s(260), photoBottomY - photoTopY);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, photoTopY, width, photoH);
  ctx.clip();
  drawAnimatedPhotoStage(ctx, 0, photoTopY, width, photoH, assets, anim, {
    useSmartFraming: true,
    zoomAmplitude: 0.065,
    staticZoom: 1.0,
    placeholderTop: '#102957',
    placeholderBottom: '#071530',
  });
  ctx.restore();

  // 3. Curved Top Dealership Header Overlapping Top of Photo
  ctx.save();
  const headerGrad = ctx.createLinearGradient(0, 0, width, headerLeftY);
  headerGrad.addColorStop(0, '#02091c');
  headerGrad.addColorStop(0.5, '#071c48');
  headerGrad.addColorStop(1, '#030d26');

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, headerRightY);
  ctx.quadraticCurveTo(width * 0.56, headerLeftY - s(6), 0, headerLeftY);
  ctx.closePath();
  ctx.fillStyle = headerGrad;
  ctx.fill();

  // Top-right metallic blue diagonal corner panel ("As melhores ofertas do Brasil!")
  const slashTopX = Math.round(width * 0.72);
  const slashBotX = Math.round(width * 0.625);
  const slashBotY = Math.round(headerLeftY - s(24));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(slashTopX, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, headerRightY);
  ctx.lineTo(slashBotX, slashBotY);
  ctx.closePath();
  const cornerGrad = ctx.createLinearGradient(slashBotX, 0, width, headerRightY);
  cornerGrad.addColorStop(0, '#0a2661');
  cornerGrad.addColorStop(1, '#051538');
  ctx.fillStyle = cornerGrad;
  ctx.fill();
  ctx.restore();

  // Sweeping golden curved bottom ribbon + sharp diagonal golden slash
  const ribbonGrad = ctx.createLinearGradient(0, headerLeftY, width * 0.74, 0);
  ribbonGrad.addColorStop(0, '#fde047');
  ribbonGrad.addColorStop(0.45, goldLight);
  ribbonGrad.addColorStop(1, goldDeep);
  ctx.fillStyle = ribbonGrad;

  // Bottom golden curve on left-to-center
  const ribThick = isVertical ? s(20) : s(14);
  ctx.beginPath();
  ctx.moveTo(0, headerLeftY - ribThick * 0.4);
  ctx.quadraticCurveTo(width * 0.34, headerLeftY - ribThick * 1.15, slashBotX + s(14), slashBotY - s(6));
  ctx.lineTo(slashBotX, slashBotY + s(8));
  ctx.quadraticCurveTo(width * 0.32, headerLeftY - s(2), 0, headerLeftY + ribThick * 0.75);
  ctx.closePath();
  ctx.fill();

  // Sharp golden diagonal slash rising to top edge
  ctx.beginPath();
  ctx.moveTo(slashTopX, 0);
  ctx.lineTo(slashTopX + s(12), 0);
  ctx.lineTo(slashBotX + s(26), slashBotY);
  ctx.lineTo(slashBotX - s(4), slashBotY + s(8));
  ctx.closePath();
  ctx.fill();

  // Subtle cobalt-white border glow along the right bottom curve of header
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = s(2.5);
  ctx.beginPath();
  ctx.moveTo(slashBotX + s(12), slashBotY);
  ctx.lineTo(width, headerRightY);
  ctx.stroke();
  ctx.restore();

  // Header Left Content: 3D Die-Cut Truck + Brazil Map Sticker Logo + Metallic Brand Wordmark
  const logoSize = isVertical ? s(206) : isPortraitFeed ? s(150) : s(120);
  const logoX = s(18);
  const logoY = isVertical ? s(14) : s(8);

  if (assets.logo) {
    const customBox = Math.round(logoSize * 0.86);
    const customY = logoY + Math.round((logoSize - customBox) / 2);
    ctx.save();
    drawRoundedRect(ctx, logoX + s(8), customY, customBox, customBox, s(20));
    ctx.clip();
    drawCoverZoomed(ctx, assets.logo, logoX + s(8), customY, customBox, customBox, 1);
    ctx.restore();
    drawRoundedRect(ctx, logoX + s(8), customY, customBox, customBox, s(20));
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = s(2);
    ctx.stroke();
  } else if (assets.defaultBrandLogo) {
    drawAdaptiveStickerLogo(ctx, assets.defaultBrandLogo, logoX, logoY, logoSize, {
      isLightSurface: false,
      accentColor: goldLight,
      animProgress: anim?.progress,
      enableMotion: Boolean(anim?.showReflections),
    });
  } else {
    drawVectorTruckLogo(ctx, logoX + s(8), logoY + s(8), Math.round(logoSize * 0.86), goldLight, goldDeep);
  }

  const wmX = logoX + logoSize + s(10);
  const wmMaxW = Math.max(s(200), slashBotX - wmX - s(14));
  let wmFont1 = isVertical ? s(62) : isPortraitFeed ? s(46) : s(37);
  let wmFont2 = isVertical ? s(62) : isPortraitFeed ? s(46) : s(37);
  const subFont = isVertical ? s(25) : isPortraitFeed ? s(19) : s(15);
  const wmTopY = isVertical ? s(26) : isPortraitFeed ? s(18) : s(13);

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = s(12);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = s(4);

  // Line 1: Crisp studio-white italic display lettering
  const l1Grad = ctx.createLinearGradient(wmX, wmTopY, wmX, wmTopY + wmFont1);
  l1Grad.addColorStop(0, '#ffffff');
  l1Grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = l1Grad;
  ctx.font = `italic 900 ${wmFont1}px ${fontDisplay}`;
  while (wmFont1 > s(24) && ctx.measureText(wordmark.line1).width > wmMaxW) {
    wmFont1 -= 2;
    ctx.font = `italic 900 ${wmFont1}px ${fontDisplay}`;
  }
  ctx.fillText(wordmark.line1, wmX, wmTopY);

  // Line 2: Sculpted metallic gold gradient display lettering
  if (wordmark.line2) {
    const l2Y = wmTopY + wmFont1 + s(3);
    ctx.font = `italic 900 ${wmFont2}px ${fontDisplay}`;
    while (wmFont2 > s(22) && ctx.measureText(wordmark.line2).width > wmMaxW) {
      wmFont2 -= 2;
      ctx.font = `italic 900 ${wmFont2}px ${fontDisplay}`;
    }
    const l2Grad = ctx.createLinearGradient(wmX, l2Y, wmX, l2Y + wmFont2);
    l2Grad.addColorStop(0, '#fef08a');
    l2Grad.addColorStop(0.5, goldLight);
    l2Grad.addColorStop(1, goldDeep);
    ctx.fillStyle = l2Grad;
    ctx.fillText(wordmark.line2, wmX, l2Y);
  }

  ctx.shadowBlur = s(6);
  ctx.shadowOffsetY = s(2);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `italic 700 ${subFont}px ${fontDisplay}`;
  const subTagY = wmTopY + (wordmark.line2 ? wmFont1 + wmFont2 + s(12) : wmFont1 + s(18));
  ctx.fillText('Compra • Venda • Troca', wmX + s(4), subTagY);
  ctx.restore();

  // Header Top-Right Content: "As melhores ofertas do Brasil!" + golden swoosh
  const trCenterX = Math.round(width * 0.845);
  const trFont1 = isVertical ? s(32) : isPortraitFeed ? s(24) : s(20);
  const trFont2 = isVertical ? s(34) : isPortraitFeed ? s(25) : s(21);
  const trTopY = isVertical ? s(42) : isPortraitFeed ? s(28) : s(20);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 800 ${trFont1}px ${fontDisplay}`;
  ctx.fillText('As melhores', trCenterX, trTopY);
  ctx.fillStyle = goldLight;
  ctx.font = `italic 900 ${trFont2}px ${fontDisplay}`;
  ctx.fillText('ofertas do Brasil!', trCenterX, trTopY + trFont1 + s(4));
  ctx.textAlign = 'left';

  // Golden swoosh under "ofertas do Brasil!"
  const trSwY = trTopY + trFont1 + trFont2 + s(18);
  ctx.save();
  const trSwGrad = ctx.createLinearGradient(width * 0.72, trSwY, width * 0.96, trSwY - s(10));
  trSwGrad.addColorStop(0, goldDeep);
  trSwGrad.addColorStop(0.55, goldLight);
  trSwGrad.addColorStop(1, '#fef08a');
  ctx.strokeStyle = trSwGrad;
  ctx.lineWidth = Math.max(2.5, s(5.5));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(width * 0.72, trSwY + s(6));
  ctx.quadraticCurveTo(width * 0.84, trSwY - s(10), width * 0.96, trSwY - s(6));
  ctx.stroke();
  ctx.restore();

  // 4. Lower Dark-Navy Panel Overlapping Bottom of Photo with Curved Horizon Glow
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, lowerPanelTopY - s(24));
  ctx.quadraticCurveTo(width * 0.48, lowerPanelTopY + s(18), width, lowerPanelTopY + s(6));
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Glowing electric-blue curve accent separating photo & info panel
  const curveGlow = ctx.createLinearGradient(0, lowerPanelTopY, width, lowerPanelTopY);
  curveGlow.addColorStop(0, 'rgba(56, 189, 248, 0.75)');
  curveGlow.addColorStop(0.5, 'rgba(96, 165, 250, 0.9)');
  curveGlow.addColorStop(1, 'rgba(37, 99, 235, 0.65)');
  ctx.strokeStyle = curveGlow;
  ctx.lineWidth = s(4);
  ctx.beginPath();
  ctx.moveTo(0, lowerPanelTopY - s(24));
  ctx.quadraticCurveTo(width * 0.48, lowerPanelTopY + s(18), width, lowerPanelTopY + s(6));
  ctx.stroke();
  ctx.restore();

  // Re-apply soft cobalt radial glow in lower section
  ctx.fillStyle = lowerGlow;
  ctx.fillRect(0, lowerPanelTopY, width, height - lowerPanelTopY);

  // Kinetic choreography parameters for Concessionária Premium Reels
  const textAnimMode: ReelsTextAnimId = anim?.textAnim || 'dinamico';
  const hasKineticText = Boolean(anim && textAnimMode !== 'fixo');
  const pAnim = anim ? anim.progress : 1;
  const kickerEnter = hasKineticText ? easeOutCubic(Math.min(1, pAnim * 8.5)) : 1;
  const titleEnter = hasKineticText ? easeOutCubic(Math.min(1, Math.max(0, (pAnim - 0.02) * 7.5))) : 1;
  const specEnter = hasKineticText ? easeOutCubic(Math.min(1, Math.max(0, (pAnim - 0.06) * 7.0))) : 1;
  const priceEnter = hasKineticText
    ? textAnimMode === 'suave'
      ? easeOutCubic(Math.min(1, Math.max(0, (pAnim - 0.09) * 6.5)))
      : easeOutBack(Math.min(1, Math.max(0, (pAnim - 0.08) * 6.5)))
    : 1;
  const pricePulse =
    hasKineticText && textAnimMode === 'urgencia'
      ? 1 + Math.sin(pAnim * Math.PI * 10) * 0.026
      : hasKineticText && textAnimMode === 'dinamico'
        ? 1 + Math.sin(pAnim * Math.PI * 6) * 0.012
        : 1;
  const ctaEnter = hasKineticText ? easeOutCubic(Math.min(1, Math.max(0, (pAnim - 0.12) * 6.5))) : 1;
  const ctaPulse =
    hasKineticText && textAnimMode === 'urgencia'
      ? 1 + Math.sin(pAnim * Math.PI * 10 + 1.4) * 0.018
      : hasKineticText && textAnimMode === 'dinamico'
        ? 1 + Math.sin(pAnim * Math.PI * 6 + 1.4) * 0.008
        : 1;

  // 5. Slanted Yellow "PRONTO PARA RODAR" Ribbon Overlapping Bottom-Left of Photo
  const kickerH = isVertical ? s(106) : isPortraitFeed ? s(78) : s(64);
  const kickerSlideX = hasKineticText ? Math.round(-(1 - kickerEnter) * s(180)) : 0;
  ctx.save();
  ctx.globalAlpha = hasKineticText ? Math.max(0.1, kickerEnter) : 1;
  drawSlantedKickerRibbon(
    kickerSlideX,
    lowerPanelTopY - kickerH - (isVertical ? s(44) : s(28)),
    kickerH,
    1
  );
  ctx.restore();

  // Optional Reels photo counter badge (top-right inside photo stage below curved header)
  if (anim?.photoCounterLabel) {
    drawPhotoCounterBadge(
      ctx,
      width - s(28),
      headerRightY + s(20),
      s,
      anim.photoCounterLabel,
      goldLight,
      fontDisplay
    );
  }

  // Animated Reels kinetic caption pill inside photo (bottom-right of photo)
  if (anim?.sceneCaption) {
    const capH = s(64);
    const capY = lowerPanelTopY - capH - s(36);
    const capX = Math.round(width * 0.44);
    const capW = width - capX - pad;
    const slideIn =
      textAnimMode === 'fixo' ? 1 : easeOutCubic(Math.min(1, anim.slideProgress / 0.18));
    ctx.save();
    ctx.globalAlpha = slideIn;
    const offsetY = (1 - slideIn) * s(20);
    drawRoundedRect(ctx, capX, capY + offsetY, capW, capH, s(16));
    ctx.fillStyle = 'rgba(4, 14, 36, 0.90)';
    ctx.fill();
    if (anim.showReflections) {
      ctx.save();
      ctx.clip();
      drawDiagonalSheen(ctx, capX, capY + offsetY, capW, capH, anim.slideProgress * 1.4, 0.25, '250, 204, 21');
      ctx.restore();
    }
    ctx.strokeStyle = goldLight;
    ctx.lineWidth = s(2.5);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${s(22)}px ${fontDisplay}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(anim.sceneCaption.slice(0, 32), capX + s(20), capY + offsetY + capH / 2);
    ctx.restore();
  }

  // 6. Upper Split Row: Bold Italic Title + Yellow Year Badge (Left) | 4 Vertical-Divider Icon Specs (Right)
  const leftTitleW = Math.round(contentW * 0.475);
  const specStripX = pad + leftTitleW + s(20);
  const specStripW = width - pad - specStripX;

  const titleOffsetY = hasKineticText ? Math.round((1 - titleEnter) * s(30)) : 0;
  let ty = infoRowY + s(6) + titleOffsetY;
  const brandFont = isVertical ? s(68) : isPortraitFeed ? s(50) : s(40);
  let modelFont = isVertical ? s(90) : isPortraitFeed ? s(66) : s(52);
  const tractFont = isVertical ? s(68) : isPortraitFeed ? s(50) : s(40);

  ctx.save();
  ctx.globalAlpha = hasKineticText ? Math.max(0.12, titleEnter) : 1;
  ctx.textBaseline = 'top';
  if (headlineParts.brandLine) {
    let bf = brandFont;
    ctx.font = `italic 900 ${bf}px ${fontDisplay}`;
    while (bf > s(28) && ctx.measureText(headlineParts.brandLine).width > leftTitleW) {
      bf -= 2;
      ctx.font = `italic 900 ${bf}px ${fontDisplay}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(headlineParts.brandLine, pad + s(4), ty);
    ty += Math.round(bf * 1.02);
  }

  // Model (Giant Gold Italic) + Traction Suffix (Bold White Italic)
  const tractW = headlineParts.tractionSuffix
    ? (() => {
        ctx.font = `italic 900 ${tractFont}px ${fontDisplay}`;
        return ctx.measureText(` ${headlineParts.tractionSuffix}`).width;
      })()
    : 0;
  ctx.font = `italic 900 ${modelFont}px ${fontDisplay}`;
  while (
    modelFont > s(34) &&
    ctx.measureText(headlineParts.modelHighlight).width > leftTitleW - tractW - s(6)
  ) {
    modelFont -= 2;
    ctx.font = `italic 900 ${modelFont}px ${fontDisplay}`;
  }
  ctx.fillStyle = goldLight;
  ctx.fillText(headlineParts.modelHighlight, pad + s(2), ty);

  if (headlineParts.tractionSuffix) {
    const mW = ctx.measureText(headlineParts.modelHighlight).width;
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 900 ${tractFont}px ${fontDisplay}`;
    ctx.fillText(
      ` ${headlineParts.tractionSuffix}`,
      pad + s(2) + mW,
      ty + Math.round((modelFont - tractFont) * 0.72)
    );
  }
  ty += Math.round(modelFont * 1.06);

  // Slanted Yellow "Ano 2012" Parallelogram Badge
  if (headlineParts.yearLine) {
    const yBadgeH = isVertical ? s(64) : isPortraitFeed ? s(48) : s(40);
    const yFont = isVertical ? s(40) : isPortraitFeed ? s(30) : s(24);
    ctx.font = `italic 900 ${yFont}px ${fontDisplay}`;
    const yTextW = ctx.measureText(headlineParts.yearLine).width;
    const ySlant = Math.round(yBadgeH * 0.28);
    const yBadgeW = Math.min(leftTitleW, yTextW + ySlant * 2 + s(32));
    const ybx = pad + s(4);
    const yby = ty + s(4);

    const yGrad = ctx.createLinearGradient(ybx, yby, ybx + yBadgeW, yby + yBadgeH);
    yGrad.addColorStop(0, '#fde047');
    yGrad.addColorStop(1, goldDeep);
    ctx.beginPath();
    ctx.moveTo(ybx + ySlant, yby);
    ctx.lineTo(ybx + yBadgeW, yby);
    ctx.lineTo(ybx + yBadgeW - ySlant, yby + yBadgeH);
    ctx.lineTo(ybx, yby + yBadgeH);
    ctx.closePath();
    ctx.fillStyle = yGrad;
    ctx.fill();
    if (anim?.showReflections) {
      ctx.save();
      ctx.clip();
      drawDiagonalSheen(ctx, ybx, yby, yBadgeW, yBadgeH, anim.progress * 3.2 + 0.08, 0.55);
      ctx.restore();
    }

    ctx.fillStyle = isDefaultGold ? '#04122d' : accentFg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(headlineParts.yearLine, ybx + yBadgeW / 2, yby + yBadgeH / 2 + s(1));
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Right 4 Vertical-Divider Icon Specs (strictly deduplicated against left title/year + kinetic slide-in)
  const uniqueSpecsPoster = dedupePosterSpecItems(config.specItems, headlineParts);
  ctx.save();
  ctx.globalAlpha = hasKineticText ? Math.max(0.1, specEnter) : 1;
  drawVerticalSpecStrip(
    specStripX + (hasKineticText ? Math.round((1 - specEnter) * s(26)) : 0),
    infoRowY + Math.round(infoRowH * 0.1),
    specStripW,
    Math.round(infoRowH * 0.8),
    uniqueSpecsPoster,
    true
  );
  ctx.restore();

  // Subtle horizontal divider below title + specs row
  const midDivY = priceY - (isVertical ? s(18) : s(10));
  const midLine = ctx.createLinearGradient(pad, midDivY, width - pad, midDivY);
  midLine.addColorStop(0, 'rgba(96, 165, 250, 0.08)');
  midLine.addColorStop(0.5, 'rgba(147, 197, 253, 0.35)');
  midLine.addColorStop(1, 'rgba(96, 165, 250, 0.08)');
  ctx.fillStyle = midLine;
  ctx.fillRect(pad, midDivY, contentW, Math.max(1, s(1.8)));

  // 7. Giant Folded Yellow Price Ribbon (Left) + Motivational Tagline & Gold Swoosh (Right)
  const priceRibbonW = Math.round(contentW * 0.69);
  ctx.save();
  const priceScale = (hasKineticText ? 0.88 + priceEnter * 0.12 : 1) * pricePulse;
  if (priceScale !== 1) {
    const pcx = pad - s(4) + priceRibbonW / 2;
    const pcy = priceY + priceH / 2;
    ctx.translate(pcx, pcy);
    ctx.scale(priceScale, priceScale);
    ctx.translate(-pcx, -pcy);
  }
  ctx.globalAlpha = hasKineticText ? Math.max(0.15, Math.min(1, priceEnter)) : 1;
  drawFoldedYellowPriceRibbon(pad - s(4), priceY, priceRibbonW, priceH);
  ctx.restore();

  const tagLeftX = pad + priceRibbonW + s(14);
  const tagCenterX = tagLeftX + Math.round((width - pad - tagLeftX) / 2);
  const tagFont = isVertical ? s(34) : isPortraitFeed ? s(24) : s(20);
  const tagLines =
    config.fipeCompareText && /fipe/i.test(config.fipeCompareText)
      ? ['Oportunidade', config.fipeCompareText.slice(0, 22), 'aproveite agora!']
      : ['Qualidade e', 'procedência em', 'um só lugar!'];

  ctx.save();
  ctx.globalAlpha = hasKineticText ? Math.max(0.15, Math.min(1, priceEnter)) : 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 800 ${tagFont}px ${fontDisplay}`;
  ctx.fillText(tagLines[0], tagCenterX, priceY + Math.round(priceH * 0.24));
  ctx.fillText(tagLines[1], tagCenterX, priceY + Math.round(priceH * 0.46));
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${Math.round(tagFont * 1.03)}px ${fontDisplay}`;
  ctx.fillText(tagLines[2], tagCenterX, priceY + Math.round(priceH * 0.68));
  ctx.textAlign = 'left';

  // Golden swoosh under tagline
  const swY = priceY + Math.round(priceH * 0.88);
  const swStartX = tagLeftX + s(12);
  const swEndX = width - pad - s(8);
  const swGrad = ctx.createLinearGradient(swStartX, swY, swEndX, swY - s(14));
  swGrad.addColorStop(0, goldDeep);
  swGrad.addColorStop(0.55, goldLight);
  swGrad.addColorStop(1, '#fef08a');
  ctx.strokeStyle = swGrad;
  ctx.lineWidth = Math.max(2.5, s(5.5));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(swStartX, swY + s(4));
  ctx.quadraticCurveTo((swStartX + swEndX) / 2, swY - s(14), swEndX, swY - s(8));
  ctx.stroke();
  ctx.restore();

  // 8. Glossy Pill-Shaped Emerald WhatsApp CTA + White QR Box with Golden Spark Rays
  ctx.save();
  const ctaDy = hasKineticText ? Math.round((1 - ctaEnter) * s(24)) : 0;
  ctx.globalAlpha = hasKineticText ? Math.max(0.15, ctaEnter) : 1;
  if (ctaPulse !== 1) {
    const ccx = pad + contentW / 2;
    const ccy = ctaY + ctaDy + ctaH / 2;
    ctx.translate(ccx, ccy);
    ctx.scale(ctaPulse, ctaPulse);
    ctx.translate(-ccx, -ccy);
  }
  drawWhatsAppPillAndQr(pad, ctaY + ctaDy, contentW, ctaH);
  ctx.restore();

  // 9. Bottom 3-Pillar Trust Bar + Sweeping Curved Golden-Blue Wave
  drawTrustFooterWithGoldWave(footerH);

  // 9.5 Ambient Showroom Light Flares & Metallic Sparkles during Reels
  if (anim?.showReflections) {
    drawShowroomLightFlares(ctx, width, height, anim.progress, goldLight, photoTopY, photoH);
  }

  // 10. Animated Reels progress & Safe-Zone Guides
  drawReelsProgressAndGuides(ctx, width, height, s, goldLight, anim);

  ctx.restore();
}

export async function exportCreativePngBlob(
  config: CreativeStudioConfig,
  assets?: CreativeRenderAssets
): Promise<{ blob: Blob; dataUrl: string; width: number; height: number }> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }
  const spec = getFormatSpec(config.format);
  const resolvedAssets = assets || (await preloadCreativeAssets(config));
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto Canvas 2D indisponível neste navegador.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawCreativeFrame(ctx, spec.width, spec.height, config, resolvedAssets);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao exportar imagem PNG.'))),
      'image/png',
      1.0
    );
  });
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  return { blob, dataUrl, width: spec.width, height: spec.height };
}

/**
 * Exports a high-definition 30fps animated vertical Reels/Status video (Full HD 1080×1920 default)
 * directly in the browser with high-profile codec selection, crisp high-quality scaling,
 * steady 30fps frame pacing, and EBML WebM duration patching for Instagram/WhatsApp/Meta compatibility.
 */
export async function exportAnimatedReelsVideo(
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  onProgress?: (pct: number) => void
): Promise<{
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  durationSec: number;
  width: number;
  height: number;
}> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Seu navegador não suporta gravação de vídeo (MediaRecorder).');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const qualitySpec =
    REELS_QUALITIES.find((q) => q.id === (config.reelsQuality || 'fullhd')) || REELS_QUALITIES[0];
  const width = qualitySpec.width;
  const height = qualitySpec.height;
  const fps = 30;
  const frameIntervalMs = 1000 / fps;
  const durationSec = config.reelsDurationSec || 9;
  const durationMs = durationSec * 1000;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas 2D indisponível para renderizar o Reels.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Prefer High-Profile H.264 MP4 -> VP9 WebM -> H.264 Baseline -> VP8 WebM for maximum visual sharpness
  const preferredMimes = [
    'video/mp4;codecs=avc1.640028',
    'video/mp4;codecs=avc1.4D4028',
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const chosenMime =
    preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const reelsConfig: CreativeStudioConfig = {
    ...config,
    format: 'status-reels',
    showSafeZone: false,
  };

  // Pre-render frame 0 before starting MediaRecorder so the video opens cleanly with zero blank frames
  const initialPlayback = computeReelsPlaybackState(0, reelsConfig, assets.photos.length);
  drawCreativeFrame(ctx, width, height, reelsConfig, assets, {
    ...initialPlayback,
    drawSafeZoneGuide: false,
  });

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: chosenMime,
    videoBitsPerSecond: qualitySpec.bitrate,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Erro durante a gravação do vídeo Reels.'));
    recorder.onstop = async () => {
      const ext: 'mp4' | 'webm' = chosenMime.includes('mp4') ? 'mp4' : 'webm';
      const rawBlob = new Blob(chunks, { type: chosenMime });
      const finalBlob =
        ext === 'webm' ? await patchWebmDurationBlob(rawBlob, durationMs) : rawBlob;
      onProgress?.(100);
      resolve({
        blob: finalBlob,
        mimeType: chosenMime,
        extension: ext,
        durationSec,
        width,
        height,
      });
    };

    recorder.start(250);
    const startTime = performance.now();
    let lastDrawTime = startTime - frameIntervalMs;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);

      // Pace drawing cleanly to 30fps so 60-144Hz monitors don't starve the video encoder
      if (now - lastDrawTime >= frameIntervalMs * 0.9 || elapsed >= durationMs) {
        lastDrawTime = now;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const playback = computeReelsPlaybackState(progress, reelsConfig, assets.photos.length);
        drawCreativeFrame(ctx, width, height, reelsConfig, assets, {
          ...playback,
          drawSafeZoneGuide: false,
        });
        onProgress?.(Math.min(99, Math.round(progress * 100)));
      }

      if (elapsed < durationMs) {
        requestAnimationFrame(step);
      } else {
        recorder.stop();
        stream.getTracks().forEach((t) => t.stop());
      }
    };

    requestAnimationFrame(step);
  });
}
