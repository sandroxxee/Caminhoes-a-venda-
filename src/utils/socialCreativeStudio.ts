import QRCode from 'qrcode';
import type { TruckItem } from '../types';
import { formatBRL } from './massBroadcast';
import { patchWebmDurationBlob } from './videoContainerFixer';
import {
  drawMinimalistPremiumPoster,
  hitTestMinimalistElement as hitTestAnuncioOficialElement,
  getLastRenderedMinimalistBounds as getLastRenderedAnuncioElementBounds,
  type MinimalistThemeId,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
} from './themes/minimalistPremiumRenderer';
import {
  classifyImplementIcon,
  drawTruckSpecVectorIcon,
  inferImplementFromTruckText,
  isFuelSpecText,
  type TruckSpecIconKind,
} from './truckSpecIcons';
import { drawSmartCenteredPhoto } from './smartPhotoFraming';
import {
  estimateImageDepthMap,
  getCachedDepthMap,
  drawDepthParallaxStage,
  type ReelsAspectFillMode,
} from '../services/localDepthService';

import {
  PREMIUM_THEMES,
  getPremiumTheme,
  computeMinimalistLayoutMetrics,
  type PremiumTheme,
} from '../creative/minimalistLayoutEngine';
import {
  SOCIAL_EXPORT_PRESETS,
  getSocialExportPreset,
  resolveSocialExportPresetForFormat,
  resolveEffectiveExportDimensions,
  computeAutoCropAdjustment,
  computeSafeZoneGeometry,
  drawSocialSafeZoneOverlay,
  buildSocialExportFilename,
  type SocialExportPresetId,
  type SocialExportPresetSpec,
} from '../creative/socialExportFormats';

export {
  hitTestAnuncioOficialElement,
  getLastRenderedAnuncioElementBounds,
  PREMIUM_THEMES,
  getPremiumTheme,
  computeMinimalistLayoutMetrics,
  SOCIAL_EXPORT_PRESETS,
  getSocialExportPreset,
  resolveSocialExportPresetForFormat,
  resolveEffectiveExportDimensions,
  computeAutoCropAdjustment,
  computeSafeZoneGeometry,
  drawSocialSafeZoneOverlay,
  buildSocialExportFilename,
  type PremiumTheme,
  type SocialExportPresetId,
  type SocialExportPresetSpec,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
  type ReelsAspectFillMode,
};
import {
  FONT_BODY,
  FONT_DISPLAY_HEAVY,
  FONT_MONO,
  allocateHorizontalSlot,
  computeProportionalColWidths,
  fitTextSize,
  fitTextWithEllipsis,
  wrapBalancedTwoLines,
} from './canvasThemePrimitives';
import {
  computeTruckPhotoFilterCss,
  clampPhotoZoom,
  clampPhotoOffset,
  sanitizePhotoAdjustment,
  DEFAULT_PHOTO_FRAME_ADJUSTMENT,
  drawAttentionRibbonBadge,
  getAttentionBadgeSpec,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
  type PhotoFrameAdjustment,
} from '../creative/truckVisibilityEnhance';
import {
  resolveUnifiedArtPipeline,
  type CinematicColorGradeId,
  type UnifiedArtProfileId,
  type UnifiedReflectionMode,
} from '../creative/unifiedArtEngine';

export type CreativeFormatId =
  | 'status-reels'
  | 'insta-square'
  | 'insta-portrait'
  | 'whatsapp-wide';

export type CreativeThemeId = MinimalistThemeId;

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

export const CREATIVE_THEMES: readonly CreativeThemeSpec[] = PREMIUM_THEMES.map((theme) => ({
  id: theme.id,
  label: theme.label,
  description: theme.description,
  bgPrimary: theme.palette.canvasBg,
  bgSecondary: theme.palette.secondaryBg,
  surface: theme.palette.surface,
  textPrimary: theme.palette.inkPrimary,
  textMuted: theme.palette.inkMuted,
  defaultAccent: theme.palette.defaultAccent,
  isLight: theme.isLight,
}));

export const CREATIVE_ACCENT_SWATCHES = [
  { hex: '#d4af37', label: 'Ouro Champagne' },
  { hex: '#f8fafc', label: 'Branco Puro' },
  { hex: '#0f172a', label: 'Obsidian' },
  { hex: '#10b981', label: 'Esmeralda' },
  { hex: '#2563eb', label: 'Cobalto' },
  { hex: '#dc2626', label: 'Carmim Editorial' },
  { hex: '#ea580c', label: 'Cobre' },
  { hex: '#64748b', label: 'Titânio' },
] as const;

export const CREATIVE_OBJECTIVES: Record<
  CreativeObjectiveId,
  { label: string; description: string; defaultKicker: string }
> = {
  'venda-rapida': {
    label: 'Destaque Rápido',
    description: 'Foco em visibilidade do anúncio e contato direto com o anunciante',
    defaultKicker: 'VEÍCULO ANUNCIADO',
  },
  'abaixo-fipe': {
    label: 'Oportunidade / FIPE',
    description: 'Destaque comercial para valor anunciado abaixo da referência FIPE',
    defaultKicker: 'ABAIXO DA FIPE',
  },
  'revenda-premium': {
    label: 'Apresentação & Loja',
    description: 'Posicionamento consultivo destacando transparência e negociação direta',
    defaultKicker: 'DESTAQUE DO PORTAL',
  },
  financiamento: {
    label: 'Condições & Troca',
    description: 'Chamada voltada a consulta direta de condições e eventual troca',
    defaultKicker: 'CONSULTE CONDIÇÕES',
  },
};

export const MAX_CREATIVE_PHOTOS = 8;

export type ReelsPhotoMode = 'multi' | 'single';
export type ReelsTransitionId = 'fade' | 'slide-left' | 'zoom-cut' | 'wipe';
export type ReelsMotionId = 'ken-burns' | 'zoom-out' | 'pan' | 'static' | 'parallax-3d';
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
  { id: 'parallax-3d', label: 'Profundidade 3D (Parallax 2.5D)' },
] as const;

export const REELS_TEXT_ANIMS: readonly { id: ReelsTextAnimId; label: string }[] = [
  { id: 'dinamico', label: 'Dinâmico' },
  { id: 'suave', label: 'Elegante' },
  { id: 'urgencia', label: 'Oferta Turbo' },
  { id: 'fixo', label: 'Texto Fixo' },
] as const;

export const REELS_ASPECT_FILL_MODES: readonly {
  id: ReelsAspectFillMode;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'depth-3d-smart',
    label: 'Profundidade 3D Sem Cortar Caminhão (Padrão)',
    shortLabel: 'Profundidade 3D (Inteiro)',
    description:
      'Cria palco 3D em camadas para fotos horizontais: caminhão 100% inteiro em 1º plano + fundo 3D desfocado + sombra no chão',
  },
  {
    id: 'cover-crop',
    label: 'Preencher Tela 9:16 (Cortar Laterais)',
    shortLabel: 'Preencher 9:16 (Zoom)',
    description: 'Preenche 100% da altura vertical aproximando o centro da foto',
  },
  {
    id: 'contain-clean',
    label: 'Enquadramento Inteiro Centralizado',
    shortLabel: 'Inteiro Limpo',
    description: 'Mantém a foto inteira centralizada com fundo suave',
  },
] as const;

export const CREATIVE_DRAGGABLE_ELEMENTS: readonly {
  id: CreativeDraggableElementId;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'photo', label: 'Foto do Caminhão', shortLabel: 'Foto' },
  { id: 'hero3dText', label: 'Título / Modelo', shortLabel: 'Modelo' },
  { id: 'priceBlock', label: 'Preço', shortLabel: 'Preço' },
  { id: 'whatsappBar', label: 'WhatsApp', shortLabel: 'WhatsApp' },
  { id: 'headerLogo', label: 'Logo da Loja', shortLabel: 'Logo' },
  { id: 'headerTitle', label: 'Nome da Loja', shortLabel: 'Loja' },
  { id: 'yearBadge', label: 'Ano / Destaque', shortLabel: 'Ano' },
  { id: 'qrCode', label: 'QR Code', shortLabel: 'QR Code' },
  { id: 'customText', label: 'Texto Livre', shortLabel: 'Texto Livre' },
  { id: 'sticker', label: 'Selo PNG', shortLabel: 'Selo PNG' },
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

export type CreativeStageLayoutMode = 'foco-caminhao-3d' | 'imagem-limpa-3d' | 'so-caminhao';
export type CreativeBrandIconId =
  | 'auto'
  | 'vw'
  | 'scania'
  | 'volvo'
  | 'mercedes'
  | 'ford'
  | 'iveco'
  | 'man'
  | 'daf'
  | 'custom'
  | 'oculto';
export type CreativeStickerPositionId =
  | 'topo-direita'
  | 'centro-direita'
  | 'inferior-esquerdo'
  | 'tela-inteira';

export const CREATIVE_STAGE_LAYOUT_MODES: readonly {
  id: CreativeStageLayoutMode;
  label: string;
  description: string;
}[] = [
  {
    id: 'foco-caminhao-3d',
    label: 'Editorial Padrão',
    description: 'Composição minimalista completa com hierarquia limpa e foco total no veículo',
  },
  {
    id: 'imagem-limpa-3d',
    label: 'Foto + Texto Livre',
    description: 'Foto em tela cheia com blocos mínimos flutuantes posicionáveis',
  },
  {
    id: 'so-caminhao',
    label: '100% Foto Limpa',
    description: 'Exporta apenas a foto/vídeo tratado (e logo opcional) sem nenhum texto',
  },
] as const;

export const CREATIVE_BRAND_ICON_OPTIONS: readonly {
  id: CreativeBrandIconId;
  label: string;
}[] = [
  { id: 'auto', label: 'Automático (Detectar)' },
  { id: 'vw', label: 'Volkswagen (VW 3D)' },
  { id: 'scania', label: 'Scania (3D)' },
  { id: 'volvo', label: 'Volvo (Iron Mark 3D)' },
  { id: 'mercedes', label: 'Mercedes-Benz (Estrela 3D)' },
  { id: 'ford', label: 'Ford Cargo (Oval 3D)' },
  { id: 'iveco', label: 'Iveco (3D)' },
  { id: 'man', label: 'MAN (3D)' },
  { id: 'daf', label: 'DAF (3D)' },
  { id: 'custom', label: 'Usar Ícone PNG Enviado' },
  { id: 'oculto', label: 'Ocultar Emblema' },
] as const;

export const CREATIVE_BUILTIN_FONTS: readonly {
  id: string;
  label: string;
  family: string;
}[] = [
  {
    id: 'display-heavy',
    label: 'Display Heavy 3D (Padrão)',
    family: '"Plus Jakarta Sans", "Montserrat", "Arial Black", sans-serif',
  },
  {
    id: 'impact-turbo',
    label: 'Impact Turbo Industrial',
    family: 'Impact, "Arial Black", "Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'euro-condensed',
    label: 'Euro Truck Condensada',
    family: '"Arial Narrow", "Roboto Condensed", "Plus Jakarta Sans", sans-serif',
  },
  {
    id: 'executivo-serif',
    label: 'Clássico Executivo Serif',
    family: 'Georgia, "Times New Roman", serif',
  },
] as const;

/**
 * Dynamically installs a user-uploaded font file (.ttf, .otf, .woff, .woff2) into document.fonts
 * so it can be immediately rendered in 3D onto the HTML5 Canvas and WebM/MP4 Reels exporter.
 */
export async function installCustomCreativeFont(
  file: File
): Promise<{ fontFamily: string; displayName: string }> {
  const cleanBase = file.name
    .replace(/\.(ttf|otf|woff2?|ttc)$/i, '')
    .replace(/[^a-zA-Z0-9_-]/g, ' ')
    .trim();
  const displayName = cleanBase || 'Fonte Personalizada';
  const uniqueFamily = `CustomTruckFont_${Date.now().toString(36)}`;
  const buffer = await file.arrayBuffer();
  const fontFace = new FontFace(uniqueFamily, buffer, {
    weight: '900',
    style: 'normal',
  });
  const loadedFace = await fontFace.load();
  document.fonts.add(loadedFace);
  return {
    fontFamily: `"${uniqueFamily}", "Plus Jakarta Sans", sans-serif`,
    displayName,
  };
}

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
  socialExportPreset?: SocialExportPresetId;
  autoCropEnabled?: boolean;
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
  customBrandIconDataUrl?: string;
  customStickerDataUrl?: string;
  customStickerPosition?: CreativeStickerPositionId;
  brandIconOverride?: CreativeBrandIconId;
  stageLayoutMode?: CreativeStageLayoutMode;
  showHeaderLayer?: boolean;
  showYearStatusBadges?: boolean;
  show3dHeroText?: boolean;
  showModelBarLayer?: boolean;
  showSpecsLayer?: boolean;
  showFooterLayer?: boolean;
  customFontFamily?: string;
  customFontName?: string;
  visibilityMode?: TruckVisibilityMode;
  photoEnhancement?: PhotoEnhancementPreset;
  attentionBadge?: AttentionBadgeId;
  photoZoom?: number;
  photoOffsetX?: number;
  photoOffsetY?: number;
  photoAdjustments?: Record<string, PhotoFrameAdjustment>;
  reelsAspectFillMode?: ReelsAspectFillMode;
  customOverlayText?: string;
  elementTransforms?: Partial<Record<CreativeDraggableElementId, CreativeElementTransform>>;
  selectedElementId?: CreativeDraggableElementId | null;
  unifiedProfileId?: UnifiedArtProfileId;
  cinematicColorGrade?: CinematicColorGradeId;
  reflectionMode?: UnifiedReflectionMode;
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
  const digits = (raw || '').replace(/\D/g, '');
  const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return (raw || '').trim();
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
        ? 'Cadastro conferido'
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
  const cleanCity = truck.cidade?.trim() ? titleCaseCityPt(truck.cidade) : '';
  const cleanUf = truck.estado?.trim() ? truck.estado.trim().toUpperCase() : '';
  const cleanLocation =
    cleanCity && cleanUf ? `${cleanCity}/${cleanUf}` : cleanCity || cleanUf;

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
    truck.ano_modelo ? `Ano ${truck.ano_modelo}` : null,
  ].filter((v): v is string => Boolean(v));

  return {
    format: 'status-reels',
    socialExportPreset: 'instagram-reels',
    autoCropEnabled: true,
    theme: 'showroom-obsidian',
    accentColor: '#d4af37',
    kicker: truck.abaixo_fipe ? 'ABAIXO DA FIPE' : '',
    headline,
    subheadline: subParts.join(' · '),
    priceText,
    fipeCompareText,
    specItems: specItems.length > 0 ? specItems : [cleanLocation || 'Brasil', 'Disponível'],
    ctaText: whatsappDisplay ? 'Chame no WhatsApp e agende sua visita' : 'Consulte detalhes e envie sua proposta',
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
      fipeCompareText || 'Confira os detalhes e fotos reais no pátio',
      'Veículo disponível para avaliação e negociação',
      cleanLocation ? `Localizado em ${cleanLocation}` : 'Atendimento direto com o anunciante',
      whatsappDisplay ? `Chame no WhatsApp ${whatsappDisplay}` : 'Consulte os canais de contato no anúncio',
    ],
    selectedPhotoUrls: photos.slice(0, 4),
    visibilityMode: 'equilibrado',
    photoEnhancement: 'showroom',
    unifiedProfileId: 'showroom-cinema',
    cinematicColorGrade: 'showroom',
    reflectionMode: 'showroom',
    attentionBadge: 'none',
    photoZoom: 1,
    photoOffsetX: 0,
    photoOffsetY: 0,
    photoAdjustments: {},
    reelsAspectFillMode: 'depth-3d-smart',
    customOverlayText: '',
    elementTransforms: {},
    selectedElementId: null,
  };
}

export function getPhotoAdjustment(
  config: Pick<CreativeStudioConfig, 'photoAdjustments' | 'photoZoom' | 'photoOffsetX' | 'photoOffsetY' | 'selectedPhotoUrls'>,
  photoUrl?: string,
  index = 0
): PhotoFrameAdjustment {
  const key = photoUrl || config.selectedPhotoUrls?.[index];
  if (key && config.photoAdjustments && config.photoAdjustments[key]) {
    return sanitizePhotoAdjustment(config.photoAdjustments[key]);
  }
  if (index === 0) {
    return sanitizePhotoAdjustment({
      zoom: config.photoZoom,
      offsetX: config.photoOffsetX,
      offsetY: config.photoOffsetY,
    });
  }
  return { ...DEFAULT_PHOTO_FRAME_ADJUSTMENT };
}

export function withUpdatedPhotoAdjustment(
  config: CreativeStudioConfig,
  photoUrl: string,
  patch: Partial<PhotoFrameAdjustment>
): CreativeStudioConfig {
  const idx = config.selectedPhotoUrls.indexOf(photoUrl);
  const current = getPhotoAdjustment(config, photoUrl, idx >= 0 ? idx : 0);
  const nextAdj = sanitizePhotoAdjustment({ ...current, ...patch });
  const nextMap: Record<string, PhotoFrameAdjustment> = {
    ...(config.photoAdjustments || {}),
    [photoUrl]: nextAdj,
  };
  const isCover = idx === 0 || (idx === -1 && config.selectedPhotoUrls.length === 0);
  return {
    ...config,
    photoAdjustments: nextMap,
    ...(isCover
      ? {
          photoZoom: nextAdj.zoom,
          photoOffsetX: nextAdj.offsetX,
          photoOffsetY: nextAdj.offsetY,
        }
      : {}),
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
  if (src === DEFAULT_BRAND_STICKER_LOGO_URL) {
    const webpLogo = await loadImgElement('/assets/brand-logo-3d-sticker.webp', false);
    if (webpLogo) return webpLogo;
  }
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
  aspectFillMode: ReelsAspectFillMode;
  perPhotoAdjustments: PhotoFrameAdjustment[];
}

const DEFAULT_PHOTO_RENDER_STYLE: ActivePhotoRenderStyle = {
  filterCss: 'none',
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  aspectFillMode: 'depth-3d-smart',
  perPhotoAdjustments: [],
};

let activePhotoRenderStyle: ActivePhotoRenderStyle = DEFAULT_PHOTO_RENDER_STYLE;

function getActivePhotoStyleForIndex(index = 0): PhotoFrameAdjustment {
  return (
    activePhotoRenderStyle.perPhotoAdjustments[index] || {
      zoom: activePhotoRenderStyle.zoom,
      offsetX: activePhotoRenderStyle.offsetX,
      offsetY: activePhotoRenderStyle.offsetY,
    }
  );
}

function drawCoverZoomed(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1,
  panX = 0,
  panY = 0,
  adjOverride?: PhotoFrameAdjustment
) {
  const adj = adjOverride || activePhotoRenderStyle;
  const effZoom = Math.max(0.65, Math.min(2.2, zoom * adj.zoom));
  drawSmartCenteredPhoto(ctx, img, dx, dy, dw, dh, {
    role: 'hero',
    zoom: effZoom,
    nudgeX: adj.offsetX - panX * 0.14,
    nudgeY: adj.offsetY - panY * 0.1,
    containThreshold: 99, // cover unless user explicitly zoomed out < 1
    filterCss: activePhotoRenderStyle.filterCss,
  });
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
  customBrandIcon?: HTMLImageElement | null;
  customSticker?: HTMLImageElement | null;
  qrImage: HTMLImageElement | null;
}

export async function preloadCreativeAssets(
  config: CreativeStudioConfig
): Promise<CreativeRenderAssets> {
  const urls = config.selectedPhotoUrls.slice(0, MAX_CREATIVE_PHOTOS);
  const [loadedPhotosRaw, logo, defaultBrandLogo, customBrandIcon, customSticker] =
    await Promise.all([
      Promise.all(urls.map((u) => loadCreativeImage(u))),
      config.brandLogoDataUrl ? loadCreativeImage(config.brandLogoDataUrl) : Promise.resolve(null),
      loadCreativeImage(DEFAULT_BRAND_STICKER_LOGO_URL),
      config.customBrandIconDataUrl
        ? loadCreativeImage(config.customBrandIconDataUrl)
        : Promise.resolve(null),
      config.customStickerDataUrl
        ? loadCreativeImage(config.customStickerDataUrl)
        : Promise.resolve(null),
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

  return {
    photos: loadedPhotos,
    logo,
    defaultBrandLogo,
    customBrandIcon,
    customSticker,
    qrImage,
  };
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

function easeOutElastic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped === 0) return 0;
  if (clamped === 1) return 1;
  return Math.pow(2, -10 * clamped) * Math.sin((clamped * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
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
  const isParallax3D = motionType === 'parallax-3d';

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
    } else if (isParallax3D) {
      zoom = 1.06 + slideProgress * (options.zoomAmplitude * 0.9);
      panX = (slideProgress - 0.5) * panDir * 0.55;
    } else {
      // ken-burns
      zoom = 1.0 + slideProgress * options.zoomAmplitude;
      panX = (slideProgress - 0.5) * panDir * 0.65;
    }
  }

  const drawSingle2D = (
    img: HTMLImageElement,
    photoIdx: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    z: number,
    px: number
  ) => {
    const adj = getActivePhotoStyleForIndex(photoIdx);
    ctx.save();
    if (options.useSmartFraming) {
      drawSmartPhotoFramed(ctx, img, dx, dy, dw, dh, z, px, adj);
    } else {
      drawCoverZoomed(ctx, img, dx, dy, dw, dh, z, px, 0, adj);
    }
    ctx.restore();
  };

  const drawSingle = (
    img: HTMLImageElement,
    photoIdx: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    z: number,
    px: number
  ) => {
    if (anim && isParallax3D) {
      const cachedDepth = getCachedDepthMap(img);
      if (!cachedDepth) {
        // Trigger lazy on-demand depth map generation in background; falls back safely until ready
        void estimateImageDepthMap(img);
      }
      const photoOrbitDir = photoIdx % 2 === 0 ? 1 : -1;
      const adj = getActivePhotoStyleForIndex(photoIdx);
      drawDepthParallaxStage(ctx, img, dx, dy, dw, dh, slideProgress, photoOrbitDir, {
        depthMap: cachedDepth,
        aspectFillMode: activePhotoRenderStyle.aspectFillMode,
        userZoom: adj.zoom,
        userOffsetX: adj.offsetX,
        userOffsetY: adj.offsetY,
        filterCss: activePhotoRenderStyle.filterCss,
        fallbackDraw2D: () => drawSingle2D(img, photoIdx, dx, dy, dw, dh, z, px),
      });
      return;
    }
    drawSingle2D(img, photoIdx, dx, dy, dw, dh, z, px);
  };

  if (t <= 0.001 || nextPhoto === heroPhoto) {
    drawSingle(heroPhoto, primaryIdx, rx, ry, rw, rh, zoom, panX);
    return;
  }

  const elasticT = easeOutElastic(t);

  // Optical Flow & Morphing Shimmer during transition
  ctx.save();
  const flowAlpha = Math.sin(elasticT * Math.PI) * 0.22;
  ctx.globalCompositeOperation = 'screen';
  const flowGrad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
  flowGrad.addColorStop(0, `rgba(56, 189, 248, ${flowAlpha.toFixed(3)})`);
  flowGrad.addColorStop(0.5, `rgba(74, 222, 128, ${(flowAlpha * 0.75).toFixed(3)})`);
  flowGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = flowGrad;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.restore();

  if (transitionType === 'slide-left') {
    const outShift = -Math.round(rw * 0.35 * elasticT);
    const inShift = Math.round(rw * (1 - elasticT));
    drawSingle(heroPhoto, primaryIdx, rx + outShift, ry, rw, rh, zoom, panX);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx + inShift, ry, rw, rh);
    ctx.clip();
    drawSingle(nextPhoto, nextIdx, rx + inShift, ry, rw, rh, motionType === 'static' ? 1.0 : 1.02, -panDir * 0.3);
    ctx.restore();
    const seamGrad = ctx.createLinearGradient(rx + inShift - 24, ry, rx + inShift, ry);
    seamGrad.addColorStop(0, 'rgba(2, 8, 22, 0)');
    seamGrad.addColorStop(1, 'rgba(2, 8, 22, 0.55)');
    ctx.fillStyle = seamGrad;
    ctx.fillRect(rx + inShift - 24, ry, 24, rh);
    return;
  }

  if (transitionType === 'zoom-cut') {
    const outZoom = zoom + elasticT * 0.14;
    const inZoom = (motionType === 'static' ? 1.0 : 1.02) + (1 - elasticT) * 0.12;
    drawSingle(heroPhoto, primaryIdx, rx, ry, rw, rh, outZoom, panX);
    ctx.save();
    ctx.globalAlpha = elasticT;
    drawSingle(nextPhoto, nextIdx, rx, ry, rw, rh, inZoom, -panDir * 0.25);
    ctx.restore();
    return;
  }

  if (transitionType === 'wipe') {
    const wipeW = Math.round(rw * elasticT);
    drawSingle(heroPhoto, primaryIdx, rx, ry, rw, rh, zoom, panX);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, wipeW, rh);
    ctx.clip();
    drawSingle(nextPhoto, nextIdx, rx, ry, rw, rh, motionType === 'static' ? 1.0 : 1.02, -panDir * 0.2);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.fillRect(rx + wipeW - 2, ry, 4, rh);
    ctx.restore();
    return;
  }

  // Default: smooth crossfade ('fade' with elastic physics)
  drawSingle(heroPhoto, primaryIdx, rx, ry, rw, rh, zoom, panX);
  ctx.save();
  ctx.globalAlpha = elasticT;
  drawSingle(nextPhoto, nextIdx, rx, ry, rw, rh, motionType === 'static' ? 1.0 : 1.0, -panDir * 0.35);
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

/**
 * Draws any of the 4 formats (9:16, 1:1, 4:5, 16:9) in any of the 4 Minimalist Premium themes
 * onto the given Canvas 2D context. Supports both static PNG export and live 30fps Reels frames.
 */
export function drawCreativeFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: CreativeStudioConfig,
  assets: CreativeRenderAssets,
  anim?: CreativeAnimationFrameState,
  renderOptions?: { showSafeZoneOverlay?: boolean; forExport?: boolean }
): void {
  const theme = getThemeSpec(config.theme);
  const activePreset = config.socialExportPreset
    ? getSocialExportPreset(config.socialExportPreset)
    : resolveSocialExportPresetForFormat(config.format);
  const autoCropEnabled = config.autoCropEnabled !== false;
  const effectiveAspectFillMode: ReelsAspectFillMode =
    activePreset.baseFormat === 'status-reels'
      ? config.reelsAspectFillMode || activePreset.autoCrop.aspectFillMode
      : autoCropEnabled
        ? activePreset.autoCrop.aspectFillMode
        : config.reelsAspectFillMode || 'cover-crop';

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const perPhotoAdjustments = config.selectedPhotoUrls
    .slice(0, MAX_CREATIVE_PHOTOS)
    .map((url, idx) =>
      computeAutoCropAdjustment(activePreset, getPhotoAdjustment(config, url, idx), autoCropEnabled)
    );

  const rootEffectiveAdj = computeAutoCropAdjustment(
    activePreset,
    {
      zoom: clampPhotoZoom(config.photoZoom),
      offsetX: clampPhotoOffset(config.photoOffsetX),
      offsetY: clampPhotoOffset(config.photoOffsetY),
    },
    autoCropEnabled
  );

  const unifiedPipeline = resolveUnifiedArtPipeline(config);

  activePhotoRenderStyle = {
    filterCss: unifiedPipeline.combinedCssFilter,
    zoom: clampPhotoZoom(rootEffectiveAdj.zoom),
    offsetX: clampPhotoOffset(rootEffectiveAdj.offsetX),
    offsetY: clampPhotoOffset(rootEffectiveAdj.offsetY),
    aspectFillMode: effectiveAspectFillMode,
    perPhotoAdjustments,
  };

  try {
    const headlineParts = splitImpactHeadline(config.headline, config.specItems);
    const dedupedSpecs = dedupePosterSpecItems(config.specItems, headlineParts);
    const showThumbs = Boolean(!anim && config.showMosaic && assets.photos.length >= 2);
    const activePhotoIdx = anim
      ? Math.min(Math.max(0, anim.photoIndex ?? anim.slideIndex ?? 0), Math.max(0, assets.photos.length - 1))
      : 0;
    const activePhotoUrl = config.selectedPhotoUrls[activePhotoIdx] || config.selectedPhotoUrls[0];
    const heroAdj = computeAutoCropAdjustment(
      activePreset,
      getPhotoAdjustment(config, activePhotoUrl, activePhotoIdx),
      autoCropEnabled
    );
    const extraAdj = config.selectedPhotoUrls
      .slice(1, 4)
      .map((u, i) => getPhotoAdjustment(config, u, i + 1));

    const scale = width > height * 1.25 ? height / 675 : width / 1080;
    const s = (n: number) => Math.round(n * scale);
    const accentHex = config.accentColor || theme.defaultAccent;
    const shouldDrawSafeZone = Boolean(
      renderOptions?.showSafeZoneOverlay ?? anim?.drawSafeZoneGuide
    );

    drawMinimalistPremiumPoster(ctx, width, height, {
      theme: theme.id,
      heroPhoto: assets.photos[activePhotoIdx] || assets.photos[0] || null,
      extraPhotos: showThumbs ? assets.photos.slice(1, 4) : [],
      brandLogoImg: assets.defaultBrandLogo || null,
      customLogoImg: assets.logo || null,
      customStickerImg: assets.customSticker || null,
      qrImage: assets.qrImage || null,
      brandName: config.brandName || 'Caminhões à Venda',
      headlineParts,
      fullHeadline: config.headline,
      specs: dedupedSpecs,
      priceText: config.priceText,
      badgeText: config.kicker || '',
      whatsappText: config.whatsapp || '',
      customOverlayText: config.customOverlayText,
      customFontFamily: config.customFontFamily,
      accentColor: accentHex,
      showPrice: config.showPrice,
      showBadge: Boolean(config.kicker?.trim()),
      showWhatsapp: true,
      showThumbnails: showThumbs,
      showQrCode: config.showQrCode,
      visibilityMode: config.visibilityMode,
      photoEnhancement: config.photoEnhancement,
      attentionBadge: config.attentionBadge,
      heroAdjustment: heroAdj,
      heroAspectFillMode: effectiveAspectFillMode,
      extraPhotoAdjustments: extraAdj,
      elementTransforms: config.elementTransforms,
      selectedElementId:
        renderOptions?.forExport || anim?.drawSafeZoneGuide === false
          ? null
          : config.selectedElementId,
      stageCleanPhotoOnly: config.stageLayoutMode === 'so-caminhao',
      photoFilterCssOverride: unifiedPipeline.combinedCssFilter,
      unifiedPipeline,
      animHooks: anim
        ? {
            progress: anim.progress,
            slideIndex: anim.slideIndex,
            slideCount: anim.slideCount ?? 1,
            slideProgress: anim.slideProgress,
            photoCounterLabel: anim.photoCounterLabel,
            drawSafeZoneGuide: anim.drawSafeZoneGuide,
            renderAnimatedStage: (rx, ry, rw, rh) => {
              drawAnimatedPhotoStage(ctx, rx, ry, rw, rh, assets, anim, {
                useSmartFraming: true,
                zoomAmplitude: 0.065,
                staticZoom: 1.0,
              });
              if (anim.photoCounterLabel && config.stageLayoutMode !== 'so-caminhao') {
                drawPhotoCounterBadge(
                  ctx,
                  width - s(32),
                  ry + s(112),
                  s,
                  anim.photoCounterLabel,
                  accentHex,
                  config.customFontFamily || FONT_DISPLAY_HEAVY
                );
              }
            },
            drawReelsGuides: () =>
              drawReelsProgressAndGuides(ctx, width, height, s, accentHex, anim),
          }
        : undefined,
    });

    if (shouldDrawSafeZone) {
      drawSocialSafeZoneOverlay(ctx, width, height, activePreset);
    }
  } finally {
    activePhotoRenderStyle = DEFAULT_PHOTO_RENDER_STYLE;
  }
}

function drawReelsProgressAndGuides(
  ctx: CanvasRenderingContext2D,
  width: number,
  _height: number,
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
}

// ---------------------------------------------------------------------------
// Minimalist Premium Headline, Spec & Price Pure Parsers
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

  if (/^\s*[/,]\s*[A-Za-z]{2}\s*$/.test(text)) {
    const ufOnly = text.replace(/^\s*[/,]\s*/, '').trim().toUpperCase();
    return { icon: 'location', value: ufOnly };
  }

  if (/\/[A-Z]{2}$/i.test(text) || /,\s*[A-Z]{2}$/i.test(text)) {
    const locMatch = text.match(/^(.+?)\s*[/,]\s*([A-Za-z]{2})$/);
    if (locMatch) {
      const formattedCity = titleCaseCityPt(locMatch[1]);
      return { icon: 'location', label: formattedCity, value: locMatch[2].toUpperCase() };
    }
    return { icon: 'location', value: text.replace(/^\s*[/,]\s*/, '').trim() };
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
  panX = 0,
  adjOverride?: PhotoFrameAdjustment
) {
  const adj = adjOverride || activePhotoRenderStyle;
  const effZoom = Math.max(0.65, Math.min(2.2, zoom * adj.zoom));
  drawSmartCenteredPhoto(ctx, img, dx, dy, dw, dh, {
    role: 'hero',
    zoom: effZoom,
    nudgeX: adj.offsetX - panX * 0.12,
    nudgeY: adj.offsetY,
    aspectFillMode: activePhotoRenderStyle.aspectFillMode,
    containThreshold: 1.72,
    filterCss: activePhotoRenderStyle.filterCss,
  });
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
  const effectiveDims = resolveEffectiveExportDimensions(
    config.format,
    config.socialExportPreset
  );
  const resolvedAssets = assets || (await preloadCreativeAssets(config));
  const exportScale = 2;
  const exportW = Math.round(effectiveDims.width * exportScale);
  const exportH = Math.round(effectiveDims.height * exportScale);
  const canvas = document.createElement('canvas');
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto Canvas 2D indisponível neste navegador.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawCreativeFrame(
    ctx,
    exportW,
    exportH,
    { ...config, selectedElementId: null, showSafeZone: false },
    resolvedAssets,
    undefined,
    { showSafeZoneOverlay: false, forExport: true }
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao exportar imagem PNG.'))),
      'image/png',
      1.0
    );
  });
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  return { blob, dataUrl, width: exportW, height: exportH };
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
    selectedElementId: null,
  };

  if (reelsConfig.reelsMotion === 'parallax-3d') {
    try {
      await Promise.all(assets.photos.map((img) => estimateImageDepthMap(img)));
    } catch {
      // Automatic fallback to 2D or heuristic depth map is handled inside localDepthService
    }
  }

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
