import QRCode from 'qrcode';
import type { TruckItem } from '../types';
import { formatBRL } from './massBroadcast';
import { patchWebmDurationBlob } from './videoContainerFixer';
import {
  drawConcessionariaVitrinePoster,
  type VitrineSpecEntry,
} from './concessionariaVitrineRenderer';
import { drawSupremoConcessionariaPoster } from './themes/themeSupremoConcessionaria';
import {
  drawAnuncioOficialPoster,
  hitTestAnuncioOficialElement,
  getLastRenderedAnuncioElementBounds,
  type AnuncioOficialSpecEntry,
  type CreativeDraggableElementId,
  type CreativeElementTransform,
} from './themes/themeAnuncioOficial';
import { drawVitrineClaraFrame } from './themes/theme04VitrineClara';
import type { ThemeSharedHelpers } from './themes/theme3dPrimitives';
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

export {
  hitTestAnuncioOficialElement,
  getLastRenderedAnuncioElementBounds,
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

export type CreativeFormatId =
  | 'status-reels'
  | 'insta-square'
  | 'insta-portrait'
  | 'whatsapp-wide';

export type CreativeThemeId =
  | 'concessionaria-ouro'
  | 'vitrine-clara'
  | 'supremo-concessionaria'
  | 'anuncio-oficial';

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
    id: 'supremo-concessionaria',
    label: 'Concessionária Supremo 2026',
    description: 'Visual 2026 de altíssimo padrão com duplo arco curvo, platina-ouro e galeria executiva',
    bgPrimary: '#020617',
    bgSecondary: '#051336',
    surface: '#0f296b',
    textPrimary: '#ffffff',
    textMuted: '#cbd5e1',
    defaultAccent: '#facc15',
    isLight: false,
  },
  {
    id: 'anuncio-oficial',
    label: 'Anúncio Oficial (Com Emblema de Marca em Vetor)',
    description: 'Padrão exato da referência: topo curvo laranja, selo de ano, emblema Volvo/Scania/VW em vetor e galeria 3 fotos',
    bgPrimary: '#020617',
    bgSecondary: '#07163b',
    surface: '#0a1d4f',
    textPrimary: '#ffffff',
    textMuted: '#cbd5e1',
    defaultAccent: '#f97316',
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
] as const;

export const CREATIVE_ACCENT_SWATCHES = [
  { hex: '#eab308', label: 'Ouro' },
  { hex: '#22c55e', label: 'Verde WhatsApp' },
  { hex: '#1877f2', label: 'Azul Portal' },
  { hex: '#f97316', label: 'Laranja Oferta' },
  { hex: '#38bdf8', label: 'Ciano Técnico' },
  { hex: '#ef4444', label: 'Vermelho Feirão' },
  { hex: '#dc2626', label: 'Vermelho Suíço' },
  { hex: '#14b8a6', label: 'Petróleo Bento' },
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
  { id: 'photo', label: 'Foto / Palco do Caminhão', shortLabel: 'Foto Caminhão' },
  { id: 'hero3dText', label: 'Texto 3D Principal (Marca / Modelo)', shortLabel: 'Texto 3D' },
  { id: 'customText', label: 'Texto Livre 3D (Fonte Instalada)', shortLabel: 'Texto Livre' },
  { id: 'headerLogo', label: 'Logo da Loja (Topo Esquerda)', shortLabel: 'Logo Loja' },
  { id: 'headerTitle', label: 'Nome da Loja (Topo)', shortLabel: 'Nome Loja' },
  { id: 'headerTagline', label: 'Frase / Slogan (Topo Direita)', shortLabel: 'Slogan Topo' },
  { id: 'yearBadge', label: 'Selo do Ano (Esquerda)', shortLabel: 'Selo Ano' },
  { id: 'statusBadge', label: 'Selo Pronto p/ Trabalhar (Direita)', shortLabel: 'Selo Status' },
  { id: 'modelBar', label: 'Barra Modelo & Tração (Ex: 17250 4x2)', shortLabel: 'Barra Modelo' },
  { id: 'brandEmblem', label: 'Ícone / Emblema 3D da Marca', shortLabel: 'Ícone Marca' },
  { id: 'balloon', label: 'Balão / Selo Flutuante 3D', shortLabel: 'Balão 3D' },
  { id: 'sticker', label: 'PNG Limpo / Adesivo Extra', shortLabel: 'PNG Limpo' },
  { id: 'specBar', label: 'Barra de Ficha Técnica', shortLabel: 'Ficha Técnica' },
  { id: 'pricePlaque', label: 'Placa de Preço 3D', shortLabel: 'Placa Preço' },
  { id: 'whatsappBtn', label: 'Botão WhatsApp + QR Code', shortLabel: 'Botão WhatsApp' },
  { id: 'footerBadge', label: 'Selo Rodapé (Caminhões em Oferta)', shortLabel: 'Selo Rodapé' },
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
export type CreativeText3dStyleId =
  | 'cromado-3d'
  | 'ouro-solar-3d'
  | 'neon-glow-3d'
  | 'carbono-3d'
  | 'minimal-clean';
export type CreativeCtaButtonStyleId =
  | 'esmeralda-3d'
  | 'vidro-neon'
  | 'ouro-imperial'
  | 'carbono-minimal'
  | 'oculto';
export type CreativeBalloonStyleId =
  | 'nenhum'
  | 'balao-fala-3d'
  | 'explosao-oferta'
  | 'capsula-neon'
  | 'etiqueta-3d';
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
    label: 'Foco no Caminhão + 3D',
    description: 'Palco amplo sem mosaico, letras 3D metálicas e emblema da marca',
  },
  {
    id: 'imagem-limpa-3d',
    label: 'Imagem Limpa + 3D Flutuante',
    description: 'Foto/vídeo 100% tela inteira sem caixas de fundo — só elementos 3D flutuantes',
  },
  {
    id: 'so-caminhao',
    label: '100% Imagem / Vídeo Limpo',
    description: 'Exporta apenas a foto/vídeo tratado (e logo/PNG opcional) sem nenhum texto fixo',
  },
] as const;

export const CREATIVE_TEXT_3D_STYLES: readonly {
  id: CreativeText3dStyleId;
  label: string;
}[] = [
  { id: 'cromado-3d', label: 'Cromado Metálico 3D' },
  { id: 'ouro-solar-3d', label: 'Ouro Solar 3D' },
  { id: 'neon-glow-3d', label: 'Neon Glow 3D' },
  { id: 'carbono-3d', label: 'Titânio Carbono 3D' },
  { id: 'minimal-clean', label: 'Clean Flat Moderno' },
] as const;

export const CREATIVE_CTA_BUTTON_STYLES: readonly {
  id: CreativeCtaButtonStyleId;
  label: string;
}[] = [
  { id: 'esmeralda-3d', label: 'WhatsApp Esmeralda 3D' },
  { id: 'vidro-neon', label: 'Vidro Neon Azul 3D' },
  { id: 'ouro-imperial', label: 'Ouro Imperial 3D' },
  { id: 'carbono-minimal', label: 'Carbono Dark Stealth' },
  { id: 'oculto', label: 'Ocultar Botão CTA' },
] as const;

export const CREATIVE_BALLOON_STYLES: readonly {
  id: CreativeBalloonStyleId;
  label: string;
}[] = [
  { id: 'nenhum', label: 'Sem Balão Extra' },
  { id: 'explosao-oferta', label: 'Explosão de Oferta 3D' },
  { id: 'balao-fala-3d', label: 'Balão de Destaque 3D' },
  { id: 'capsula-neon', label: 'Cápsula Neon Glow' },
  { id: 'etiqueta-3d', label: 'Etiqueta Metálica 3D' },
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
  text3dStyle?: CreativeText3dStyleId;
  ctaButtonStyle?: CreativeCtaButtonStyleId;
  balloonStyle?: CreativeBalloonStyleId;
  balloonText?: string;
  visibilityMode?: TruckVisibilityMode;
  photoEnhancement?: PhotoEnhancementPreset;
  attentionBadge?: AttentionBadgeId;
  photoZoom?: number;
  photoOffsetX?: number;
  photoOffsetY?: number;
  photoAdjustments?: Record<string, PhotoFrameAdjustment>;
  reelsAspectFillMode?: ReelsAspectFillMode;
  customOverlayText?: string;
  headerLine1Override?: string;
  headerLine2Override?: string;
  headerRightTaglineOverride?: string;
  yearBadgeLabelOverride?: string;
  yearBadgeTextOverride?: string;
  hero3dLine1Override?: string;
  hero3dLine2Override?: string;
  hero3dLine3Override?: string;
  heroQuoteOverride?: string;
  modelBarTextOverride?: string;
  priceLabelOverride?: string;
  whatsappSubtextOverride?: string;
  footerBadgeLine1Override?: string;
  footerBadgeLine2Override?: string;
  elementTransforms?: Partial<Record<CreativeDraggableElementId, CreativeElementTransform>>;
  selectedElementId?: CreativeDraggableElementId | null;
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
  getPhotoAdj: (index: number) => ({
    ...getActivePhotoStyleForIndex(index),
    filterCss: activePhotoRenderStyle.filterCss,
  }),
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
  const placesAttentionBadgeOutsidePhoto = config.theme === 'concessionaria-ouro';

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const perPhotoAdjustments = config.selectedPhotoUrls
    .slice(0, MAX_CREATIVE_PHOTOS)
    .map((url, idx) => getPhotoAdjustment(config, url, idx));

  activePhotoRenderStyle = {
    filterCss: computeTruckPhotoFilterCss(config.photoEnhancement),
    zoom: clampPhotoZoom(config.photoZoom),
    offsetX: clampPhotoOffset(config.photoOffsetX),
    offsetY: clampPhotoOffset(config.photoOffsetY),
    aspectFillMode: config.reelsAspectFillMode || 'depth-3d-smart',
    perPhotoAdjustments,
  };

  try {
    const renderFullBleed3dPoster = (defaultBadgeText: string) => {
      const wordmark = splitBrandWordmark(config.brandName);
      const headlineParts = splitImpactHeadline(config.headline, config.specItems);
      const priceParts = splitPriceDisplay(config.priceText);
      const showThumbs = Boolean(!anim && config.showMosaic && assets.photos.length >= 2);
      const dedupedSpecs = dedupePosterSpecItems(config.specItems, headlineParts);
      const officialSpecs: AnuncioOficialSpecEntry[] = dedupedSpecs.map((raw) => {
        const parsed = parseSpecCardItem(raw);
        return { icon: parsed.icon, text: raw };
      });
      const heroAdj = getPhotoAdjustment(config, config.selectedPhotoUrls[0], 0);
      const extraAdj = config.selectedPhotoUrls
        .slice(1, 4)
        .map((u, i) => getPhotoAdjustment(config, u, i + 1));
      const scale = width > height * 1.25 ? height / 675 : width / 1080;
      const s = (n: number) => Math.round(n * scale);
      const accentHex = config.accentColor || '#f97316';

      drawAnuncioOficialPoster(ctx, width, height, {
        heroPhoto: assets.photos[0] || null,
        extraPhotos: showThumbs ? assets.photos.slice(1, 4) : [],
        brandLogoImg: assets.defaultBrandLogo || null,
        customLogoImg: assets.logo || null,
        qrImage: assets.qrImage || null,
        wordmark,
        headlineParts,
        fullHeadline: config.headline,
        specs: officialSpecs,
        pricePrefix: priceParts.prefix,
        priceAmount: priceParts.amount,
        badgeText: config.kicker || defaultBadgeText,
        whatsappText: config.whatsapp || '',
        showPrice: config.showPrice,
        showBadge: Boolean(config.kicker?.trim()),
        showWhatsapp: true,
        showThumbnails: showThumbs,
        showQrCode: config.showQrCode,
        accentColor: config.accentColor,
        visibilityMode: config.visibilityMode,
        photoEnhancement: config.photoEnhancement,
        attentionBadge: config.attentionBadge,
        heroAdjustment: heroAdj,
        extraPhotoAdjustments: extraAdj,
        stageLayoutMode: config.stageLayoutMode,
        showHeaderLayer: config.showHeaderLayer,
        showYearStatusBadges: config.showYearStatusBadges,
        show3dHeroText: config.show3dHeroText,
        showModelBarLayer: config.showModelBarLayer,
        showSpecsLayer: config.showSpecsLayer,
        showFooterLayer: config.showFooterLayer,
        customFontFamily: config.customFontFamily,
        text3dStyle: config.text3dStyle,
        ctaButtonStyle: config.ctaButtonStyle,
        balloonStyle: config.balloonStyle,
        balloonText: config.balloonText,
        brandIconOverride: config.brandIconOverride,
        customBrandIconImg: assets.customBrandIcon || null,
        customStickerImg: assets.customSticker || null,
        customStickerPosition: config.customStickerPosition,
        aspectFillMode: config.reelsAspectFillMode || 'depth-3d-smart',
        customOverlayText: config.customOverlayText,
        headerLine1Override: config.headerLine1Override,
        headerLine2Override: config.headerLine2Override,
        headerRightTaglineOverride: config.headerRightTaglineOverride,
        yearBadgeLabelOverride: config.yearBadgeLabelOverride,
        yearBadgeTextOverride: config.yearBadgeTextOverride,
        hero3dLine1Override: config.hero3dLine1Override,
        hero3dLine2Override: config.hero3dLine2Override,
        hero3dLine3Override: config.hero3dLine3Override,
        heroQuoteOverride: config.heroQuoteOverride,
        modelBarTextOverride: config.modelBarTextOverride,
        priceLabelOverride: config.priceLabelOverride,
        whatsappSubtextOverride: config.whatsappSubtextOverride,
        footerBadgeLine1Override: config.footerBadgeLine1Override,
        footerBadgeLine2Override: config.footerBadgeLine2Override,
        elementTransforms: config.elementTransforms,
        selectedElementId: anim?.drawSafeZoneGuide === false ? null : config.selectedElementId,
        animHooks: anim
          ? {
              progress: anim.progress,
              slideIndex: anim.slideIndex,
              slideCount: anim.slideCount,
              slideProgress: anim.slideProgress,
              textAnim: anim.textAnim,
              showReflections: anim.showReflections,
              sceneCaption: anim.sceneCaption,
              photoCounterLabel: anim.photoCounterLabel,
              drawSafeZoneGuide: anim.drawSafeZoneGuide,
              renderAnimatedStage: (rx, ry, rw, rh) => {
                drawAnimatedPhotoStage(ctx, rx, ry, rw, rh, assets, anim, {
                  useSmartFraming: true,
                  zoomAmplitude: 0.075,
                  staticZoom: 1.0,
                });
                if (anim.photoCounterLabel && config.stageLayoutMode !== 'so-caminhao') {
                  drawPhotoCounterBadge(
                    ctx,
                    width - s(28),
                    ry + s(160),
                    s,
                    anim.photoCounterLabel,
                    accentHex,
                    config.customFontFamily || FONT_DISPLAY_HEAVY
                  );
                }
              },
              drawSheen: (x, y, w, h, sweepPhase, opacity, tint) =>
                drawDiagonalSheen(ctx, x, y, w, h, sweepPhase, opacity, tint),
              drawFlares: (photoTopY, photoH) =>
                drawShowroomLightFlares(
                  ctx,
                  width,
                  height,
                  anim.progress,
                  accentHex,
                  photoTopY,
                  photoH
                ),
              drawReelsGuides: () =>
                drawReelsProgressAndGuides(ctx, width, height, s, accentHex, anim),
            }
          : undefined,
      });
    };

    const hasElementTransforms =
      config.elementTransforms && Object.keys(config.elementTransforms).length > 0;
    const hasTextOverrides = Boolean(
      config.customOverlayText?.trim() ||
        config.headerLine1Override?.trim() ||
        config.headerLine2Override?.trim() ||
        config.headerRightTaglineOverride?.trim() ||
        config.yearBadgeLabelOverride?.trim() ||
        config.yearBadgeTextOverride?.trim() ||
        config.hero3dLine1Override?.trim() ||
        config.hero3dLine2Override?.trim() ||
        config.hero3dLine3Override?.trim() ||
        config.heroQuoteOverride?.trim() ||
        config.modelBarTextOverride?.trim() ||
        config.priceLabelOverride?.trim() ||
        config.whatsappSubtextOverride?.trim() ||
        config.footerBadgeLine1Override?.trim() ||
        config.footerBadgeLine2Override?.trim()
    );

    const usesModular3dOrCleanStage =
      Boolean(anim) ||
      config.stageLayoutMode === 'imagem-limpa-3d' ||
      config.stageLayoutMode === 'so-caminhao' ||
      Boolean(config.customFontFamily) ||
      Boolean(config.text3dStyle && config.text3dStyle !== 'cromado-3d') ||
      Boolean(config.ctaButtonStyle && config.ctaButtonStyle !== 'esmeralda-3d') ||
      Boolean(config.balloonStyle && config.balloonStyle !== 'nenhum') ||
      Boolean(config.brandIconOverride && config.brandIconOverride !== 'auto') ||
      Boolean(config.customBrandIconDataUrl) ||
      Boolean(config.customStickerDataUrl) ||
      Boolean(hasElementTransforms) ||
      hasTextOverrides ||
      config.showHeaderLayer === false ||
      config.showYearStatusBadges === false ||
      config.show3dHeroText === false ||
      config.showModelBarLayer === false ||
      config.showSpecsLayer === false ||
      config.showFooterLayer === false;

    if (usesModular3dOrCleanStage) {
      renderFullBleed3dPoster('PRONTO PARA TRABALHAR!');
    } else {
      switch (config.theme) {
        case 'anuncio-oficial': {
          renderFullBleed3dPoster('PRONTO PARA TRABALHAR!');
          break;
        }
        case 'supremo-concessionaria': {
          const wordmark = splitBrandWordmark(config.brandName);
          const headlineParts = splitImpactHeadline(config.headline, config.specItems);
          const priceParts = splitPriceDisplay(config.priceText);
          const showThumbs = Boolean(config.showMosaic && assets.photos.length >= 2);
          const dedupedSpecs = dedupePosterSpecItems(config.specItems, headlineParts);
          const vitrineSpecs: VitrineSpecEntry[] = dedupedSpecs.map((raw) => {
            const parsed = parseSpecCardItem(raw);
            return { icon: parsed.icon, text: raw };
          });
          const heroAdj = getPhotoAdjustment(config, config.selectedPhotoUrls[0], 0);
          const extraAdj = config.selectedPhotoUrls
            .slice(1, 4)
            .map((u, i) => getPhotoAdjustment(config, u, i + 1));
          drawSupremoConcessionariaPoster(ctx, width, height, {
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
            showPrice: config.showPrice,
            showBadge: Boolean(config.kicker?.trim()),
            showWhatsapp: true,
            showThumbnails: showThumbs,
            showQrCode: config.showQrCode,
            accentColor: config.accentColor,
            visibilityMode: config.visibilityMode,
            photoEnhancement: config.photoEnhancement,
            attentionBadge: config.attentionBadge,
            heroAdjustment: heroAdj,
            extraPhotoAdjustments: extraAdj,
          });
          break;
        }
        case 'vitrine-clara':
          drawVitrineClaraFrame(
            ctx,
            width,
            height,
            config,
            assets,
            theme,
            THEME_SHARED_HELPERS,
            anim
          );
          break;
        case 'concessionaria-ouro':
        default:
          drawConcessionariaOuroFrame(ctx, width, height, config, assets, anim);
          break;
      }
    }

    // Draw top-right high-conversion attention badge only on legacy themes that overlay on photo
    if (!placesAttentionBadgeOutsidePhoto && config.attentionBadge && config.attentionBadge !== 'none') {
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
    ctx.font = `700 ${s(20)}px ${FONT_BODY}`;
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

  const fontHeavy = FONT_DISPLAY_HEAVY;
  const fontDisplay = FONT_BODY;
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

    const heroAdjustment = getPhotoAdjustment(config, config.selectedPhotoUrls[0], 0);
    const extraPhotoAdjustments = config.selectedPhotoUrls
      .slice(1, 4)
      .map((url, idx) => getPhotoAdjustment(config, url, idx + 1));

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
      photoZoom: heroAdjustment.zoom,
      photoOffsetX: heroAdjustment.offsetX,
      photoOffsetY: heroAdjustment.offsetY,
      heroAdjustment,
      extraPhotoAdjustments,
    });
    ctx.restore();
    return;
  }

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

    const parsedList = list.map((raw) => {
      const parsed = parseSpecCardItem(raw);
      return {
        raw,
        parsed,
        displayLen: parsed.label
          ? parsed.icon === 'location'
            ? `${parsed.label} ${parsed.value}`
            : `${parsed.label} ${parsed.value}`
          : parsed.value,
      };
    });
    const colWidths = computeProportionalColWidths(
      sw,
      parsedList.map((p) => p.displayLen),
      10,
      24
    );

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

    let colXCursor = sx;
    parsedList.forEach(({ parsed }, idx) => {
      const colW = colWidths[idx] ?? sw / parsedList.length;
      const colX = colXCursor;
      colXCursor += colW;
      const centerX = colX + colW / 2;

      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(Math.round(colX), Math.round(sy + sh * 0.12), Math.max(1, s(1.6)), Math.round(sh * 0.78));
      }

      const iconSize = Math.round(Math.min(colW * 0.44, sh * 0.34));
      drawSpecVectorIcon(ctx, parsed.icon, centerX, sy + sh * 0.31, iconSize, '#ffffff');

      const maxTextW = Math.max(s(36), colW - s(10));
      const baseFont = Math.max(11, Math.round(sh * 0.145));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8fafc';

      if (parsed.label) {
        if (parsed.icon === 'location') {
          const cityFont = Math.max(10.5, Math.round(baseFont * 0.88));
          ctx.font = `600 ${cityFont}px ${fontDisplay}`;
          const cityLines = wrapBalancedTwoLines(ctx, parsed.label, maxTextW);
          if (cityLines.length === 2) {
            const fit1 = fitTextWithEllipsis(ctx, cityLines[0], maxTextW, cityFont, Math.max(9.5, s(11)), 600, false, fontDisplay);
            const fit2 = fitTextWithEllipsis(ctx, cityLines[1], maxTextW, cityFont, Math.max(9.5, s(11)), 600, false, fontDisplay);
            const sz = Math.min(fit1.fontSize, fit2.fontSize);
            ctx.font = `600 ${sz}px ${fontDisplay}`;
            ctx.fillText(fit1.text, centerX, sy + sh * 0.58);
            ctx.fillText(fit2.text, centerX, sy + sh * 0.72);
          } else {
            const fitCity = fitTextWithEllipsis(ctx, cityLines[0] || parsed.label, maxTextW, baseFont, Math.max(9.5, s(11)), 600, false, fontDisplay);
            ctx.font = `600 ${fitCity.fontSize}px ${fontDisplay}`;
            ctx.fillText(fitCity.text, centerX, sy + sh * 0.65);
          }
          ctx.fillStyle = goldLight;
          const ufFont = fitTextSize(ctx, parsed.value, maxTextW, Math.round(baseFont * 1.02), Math.max(10, s(12)), 900, false, fontHeavy);
          ctx.font = `900 ${ufFont}px ${fontHeavy}`;
          ctx.fillText(parsed.value, centerX, sy + sh * 0.89);
        } else {
          const fitLbl = fitTextWithEllipsis(ctx, parsed.label, maxTextW, baseFont, Math.max(9.5, s(11)), 600, false, fontDisplay);
          ctx.font = `600 ${fitLbl.fontSize}px ${fontDisplay}`;
          ctx.fillText(fitLbl.text, centerX, sy + sh * 0.64);

          const fitVal = fitTextWithEllipsis(ctx, parsed.value, maxTextW, Math.round(baseFont * 1.02), Math.max(9.5, s(11)), 800, false, fontDisplay);
          ctx.font = `800 ${fitVal.fontSize}px ${fontDisplay}`;
          ctx.fillText(fitVal.text, centerX, sy + sh * 0.85);
        }
      } else {
        const valFont = Math.max(11, Math.round(baseFont * 0.96));
        ctx.font = `700 ${valFont}px ${fontDisplay}`;
        const valLines = wrapBalancedTwoLines(ctx, parsed.value, maxTextW);
        if (valLines.length === 2) {
          const f1 = fitTextWithEllipsis(ctx, valLines[0], maxTextW, valFont, Math.max(9.5, s(11)), 700, false, fontDisplay);
          const f2 = fitTextWithEllipsis(ctx, valLines[1], maxTextW, valFont, Math.max(9.5, s(11)), 700, false, fontDisplay);
          const sz = Math.min(f1.fontSize, f2.fontSize);
          ctx.font = `700 ${sz}px ${fontDisplay}`;
          ctx.fillText(f1.text, centerX, sy + sh * 0.65);
          ctx.fillText(f2.text, centerX, sy + sh * 0.84);
        } else {
          const fSingle = fitTextWithEllipsis(ctx, valLines[0] || parsed.value, maxTextW, valFont, Math.max(9.5, s(11)), 700, false, fontDisplay);
          ctx.font = `700 ${fSingle.fontSize}px ${fontDisplay}`;
          ctx.fillText(fSingle.text, centerX, sy + sh * 0.72);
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
        ctx.font = `italic 900 ${prefixFont}px ${fontHeavy}`;
        const prefW = ctx.measureText(`${priceParts.prefix} `).width;
        ctx.font = `italic 900 ${amountFont}px ${fontHeavy}`;
        while (amountFont > s(26) && ctx.measureText(priceParts.amount).width > innerMaxW - prefW) {
          amountFont -= 2;
          ctx.font = `italic 900 ${amountFont}px ${fontHeavy}`;
        }
        const totalTextW = prefW + ctx.measureText(priceParts.amount).width;
        const startX = px + slant + Math.max(Math.round(ph * 0.12), (pw - slant * 2 - totalTextW) / 2);

        ctx.fillStyle = inkColor;
        ctx.textBaseline = 'alphabetic';
        ctx.font = `italic 900 ${prefixFont}px ${fontHeavy}`;
        ctx.fillText(priceParts.prefix, startX, baselineY - Math.round(amountFont * 0.14));

        ctx.font = `italic 900 ${amountFont}px ${fontHeavy}`;
        ctx.fillText(priceParts.amount, startX + prefW, baselineY);
      } else {
        ctx.font = `italic 900 ${amountFont}px ${fontHeavy}`;
        while (amountFont > s(22) && ctx.measureText(priceParts.amount).width > innerMaxW) {
          amountFont -= 2;
          ctx.font = `italic 900 ${amountFont}px ${fontHeavy}`;
        }
        ctx.fillStyle = inkColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(priceParts.amount, px + pw / 2, py + ph * 0.52);
        ctx.textAlign = 'left';
      }
    } else {
      ctx.fillStyle = inkColor;
      const fallbackFont = fitTextSize(
        ctx,
        'Consulte condições especiais',
        innerMaxW,
        Math.round(ph * 0.28),
        s(16),
        900,
        true,
        fontHeavy
      );
      ctx.font = `italic 900 ${fallbackFont}px ${fontHeavy}`;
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

    // Two-line crisp bold white CTA text (fitted via primitives)
    const textX = waCx + waR + Math.round(rowH * 0.20);
    const maxTextW = Math.max(s(100), chevX - chevH - textX - s(14));
    const ctaClean = (config.ctaText || '').trim();
    const isStandardDefault =
      !ctaClean || /^chame no whatsapp e agende sua visita$/i.test(ctaClean) || /^entre em contato pelo whatsapp$/i.test(ctaClean);
    let ctaLine1 = 'Entre em contato';
    let ctaLine2 = 'pelo WhatsApp';

    if (!isStandardDefault) {
      ctx.font = `800 ${Math.round(rowH * 0.255)}px ${fontHeavy}`;
      const wrapped = wrapBalancedTwoLines(ctx, ctaClean, maxTextW);
      if (wrapped.length >= 2) {
        ctaLine1 = wrapped[0];
        ctaLine2 = wrapped[1];
      } else {
        ctaLine1 = wrapped[0] || ctaClean;
        ctaLine2 = config.whatsapp || 'Atendimento imediato';
      }
    } else if (rowH < s(96) && config.whatsapp) {
      ctaLine1 = 'Chame pelo WhatsApp';
      ctaLine2 = config.whatsapp;
    }

    const fit1 = fitTextWithEllipsis(ctx, ctaLine1, maxTextW, Math.round(rowH * 0.265), 11, 800, false, fontHeavy);
    const fit2 = fitTextWithEllipsis(ctx, ctaLine2, maxTextW, Math.round(rowH * 0.265), 11, 800, false, fontHeavy);
    const unifiedSize = Math.min(fit1.fontSize, fit2.fontSize);
    ctx.font = `800 ${unifiedSize}px ${fontHeavy}`;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit1.text, textX, ry + rowH * 0.36);
    ctx.fillText(fit2.text, textX, ry + rowH * 0.67);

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
  // 16:9 WIDE COMMERCIAL BANNER (100% Unobstructed Left Photo + Modern Editorial Panel)
  // =========================================================================
  if (isWide) {
    const footerH = s(54);
    const bodyH = height - footerH;
    const splitX = Math.round(width * 0.54);

    // Base dark architectural canvas
    const wideBg = ctx.createLinearGradient(0, 0, width, height);
    wideBg.addColorStop(0, '#040a18');
    wideBg.addColorStop(0.55, '#07142e');
    wideBg.addColorStop(1, '#030917');
    ctx.fillStyle = wideBg;
    ctx.fillRect(0, 0, width, height);

    // Left 100% unobstructed truck photo stage
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, bodyH);
    ctx.clip();
    drawAnimatedPhotoStage(ctx, 0, 0, splitX, bodyH, assets, anim, {
      useSmartFraming: true,
      zoomAmplitude: 0.065,
      staticZoom: 1.0,
      placeholderTop: '#0c234d',
      placeholderBottom: '#071530',
    });
    ctx.restore();

    // Crisp 3px vertical metallic gold-to-cyan divider separating photo & editorial column
    const splitGrad = ctx.createLinearGradient(splitX, 0, splitX, bodyH);
    splitGrad.addColorStop(0, goldLight);
    splitGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.72)');
    splitGrad.addColorStop(1, goldDeep);
    ctx.fillStyle = splitGrad;
    ctx.fillRect(splitX - s(2), 0, s(3), bodyH);

    // Right commercial column (everything lives cleanly outside the photo)
    const rx = splitX + s(24);
    const rw = width - rx - s(24);
    let ry = s(18);

    // 1. Modern Dealership Header Lockup inside Right Column
    const wLogo = s(58);
    if (assets.logo) {
      ctx.save();
      drawRoundedRect(ctx, rx, ry, wLogo, wLogo, s(10));
      ctx.clip();
      drawCoverZoomed(ctx, assets.logo, rx, ry, wLogo, wLogo, 1);
      ctx.restore();
    } else if (assets.defaultBrandLogo) {
      drawAdaptiveStickerLogo(ctx, assets.defaultBrandLogo, rx - s(4), ry - s(4), wLogo + s(8), {
        isLightSurface: false,
        accentColor: goldLight,
        animProgress: anim?.progress,
        enableMotion: Boolean(anim?.showReflections),
      });
    } else {
      drawVectorTruckLogo(ctx, rx, ry, wLogo, goldLight, goldDeep);
    }

    const bX = rx + wLogo + s(12);
    const bMaxW = Math.max(s(100), rw - wLogo - s(12));
    ctx.save();
    ctx.textBaseline = 'top';
    const wFit1 = fitTextWithEllipsis(ctx, wordmark.line1, bMaxW, s(22), s(13), 800, false, fontHeavy);
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 800 ${wFit1.fontSize}px ${fontHeavy}`;
    ctx.fillText(wFit1.text, bX, ry + s(2));
    if (wordmark.line2) {
      const wFit2 = fitTextWithEllipsis(ctx, wordmark.line2, bMaxW, s(20), s(12), 900, true, fontHeavy);
      ctx.fillStyle = goldLight;
      ctx.font = `italic 900 ${wFit2.fontSize}px ${fontHeavy}`;
      ctx.fillText(wFit2.text, bX, ry + s(25));
    }
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${s(11)}px ${fontDisplay}`;
    ctx.fillText('COMPRA · VENDA · TROCA', bX, ry + s(48));
    ctx.restore();
    ry += wLogo + s(14);

    // Thin hairline separator
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.fillRect(rx, ry, rw, 1.5);
    ry += s(12);

    // 2. Inline Status + Attention Badges + Year Pill (never covering truck!)
    let badgeCursorX = rx;
    const chipH = s(28);
    let yearW = 0;
    const yText = headlineParts.yearLine ? headlineParts.yearLine.toUpperCase() : '';
    if (yText) {
      ctx.font = `800 ${s(12.5)}px ${FONT_MONO}`;
      yearW = ctx.measureText(yText).width + s(20);
    }
    if (config.kicker?.trim()) {
      const kSlot = allocateHorizontalSlot(badgeCursorX, yearW, rx + rw, s(8));
      const kLabel = config.kicker.trim().toUpperCase();
      const kFit = fitTextWithEllipsis(ctx, kLabel, Math.min(rw * 0.54, Math.max(s(80), kSlot.availableWidth - s(22))), s(11.5), s(9.5), 800, false, fontHeavy);
      const kw = ctx.measureText(kFit.text).width + s(22);
      drawRoundedRect(ctx, badgeCursorX, ry, kw, chipH, s(7));
      ctx.fillStyle = goldLight;
      ctx.fill();
      ctx.fillStyle = '#04122d';
      ctx.font = `800 ${kFit.fontSize}px ${fontHeavy}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(kFit.text, badgeCursorX + s(11), ry + chipH / 2 + s(0.5));
      badgeCursorX += kw + s(8);
    }
    const wideAtt = getAttentionBadgeSpec(config.attentionBadge);
    if (wideAtt.id !== 'none' && wideAtt.ribbonText) {
      const attSlot = allocateHorizontalSlot(badgeCursorX, yearW, rx + rw, s(8));
      if (attSlot.fits) {
        const awFit = fitTextWithEllipsis(ctx, wideAtt.ribbonText, Math.min(rw * 0.40, attSlot.availableWidth - s(18)), s(11), s(9), 800, false, fontHeavy);
        const aw = ctx.measureText(awFit.text).width + s(18);
        drawRoundedRect(ctx, badgeCursorX, ry, aw, chipH, s(7));
        ctx.fillStyle = wideAtt.bgStart;
        ctx.fill();
        ctx.fillStyle = wideAtt.textColor;
        ctx.font = `800 ${awFit.fontSize}px ${fontHeavy}`;
        ctx.textBaseline = 'middle';
        ctx.fillText(awFit.text, badgeCursorX + s(9), ry + chipH / 2 + s(0.5));
      }
    }
    if (yText) {
      drawRoundedRect(ctx, rx + rw - yearW, ry, yearW, chipH, s(7));
      ctx.fillStyle = 'rgba(15, 35, 78, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = `800 ${s(12.5)}px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(yText, rx + rw - yearW / 2, ry + chipH / 2 + s(0.5));
      ctx.textAlign = 'left';
    }
    ry += chipH + s(12);

    // 3. Vehicle Headline (Brand Eyebrow + Bold Italic Gold Model + Traction)
    ctx.textBaseline = 'top';
    if (headlineParts.brandLine) {
      const bFit = fitTextWithEllipsis(ctx, headlineParts.brandLine.toUpperCase(), rw, s(18), s(12), 800, false, fontHeavy);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `800 ${bFit.fontSize}px ${fontHeavy}`;
      ctx.fillText(bFit.text, rx, ry);
      ry += s(22);
    }

    let modelSize = s(40);
    const tractSize = s(28);
    const tractW = headlineParts.tractionSuffix
      ? (() => {
          ctx.font = `italic 800 ${tractSize}px ${fontHeavy}`;
          return ctx.measureText(` ${headlineParts.tractionSuffix}`).width;
        })()
      : 0;
    const mFit = fitTextWithEllipsis(
      ctx,
      headlineParts.modelHighlight,
      Math.max(s(80), rw - tractW - s(8)),
      modelSize,
      s(20),
      900,
      true,
      fontHeavy
    );
    modelSize = mFit.fontSize;
    ctx.font = `italic 900 ${modelSize}px ${fontHeavy}`;
    ctx.fillStyle = goldLight;
    ctx.fillText(mFit.text, rx, ry);
    if (headlineParts.tractionSuffix) {
      const mW = ctx.measureText(mFit.text).width;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `italic 800 ${Math.round(modelSize * 0.7)}px ${fontHeavy}`;
      ctx.fillText(` ${headlineParts.tractionSuffix}`, rx + mW, ry + Math.round(modelSize * 0.24));
    }
    ry += modelSize + s(14);

    // 4. Specs Strip
    const specH = s(74);
    const uniqueSpecsWide = dedupePosterSpecItems(config.specItems, headlineParts);
    drawVerticalSpecStrip(rx, ry, rw, specH, uniqueSpecsWide, false);

    // 5. Bottom-anchored Price Ribbon + Emerald WhatsApp Pill & QR
    const waH = s(68);
    const priceH = s(82);
    const waY = bodyH - waH - s(14);
    const priceY = waY - priceH - s(12);
    drawFoldedYellowPriceRibbon(rx - s(4), priceY, rw + s(4), priceH);
    drawWhatsAppPillAndQr(rx, waY, rw, waH);

    // Clean full-width bottom bar
    drawTrustFooterWithGoldWave(footerH);
    ctx.restore();
    return;
  }

  // =========================================================================
  // VERTICAL 9:16, FEED PORTRAIT 4:5 & SQUARE 1:1 REELS & ANIMATED DOCK
  // (Modern Straight Header + 100% Unobstructed Photo Stage + Clean Lower Dock)
  // =========================================================================
  const pad = s(28);
  const contentW = width - pad * 2;

  const headerH = isVertical ? s(196) : isPortraitFeed ? s(148) : s(120);
  const topSegPad = isVertical ? s(34) : s(0);
  const footerH = isVertical ? s(112) : isPortraitFeed ? s(84) : s(70);
  const ctaH = isVertical ? s(134) : isPortraitFeed ? s(98) : s(78);
  const priceH = isVertical ? s(146) : isPortraitFeed ? s(108) : s(88);
  const infoRowH = isVertical ? s(226) : isPortraitFeed ? s(166) : s(136);
  const badgeRowH = isVertical ? s(50) : isPortraitFeed ? s(40) : s(34);

  const ctaY = height - footerH - (isVertical ? s(18) : s(12)) - ctaH;
  const priceY = ctaY - (isVertical ? s(18) : s(12)) - priceH;
  const infoRowY = priceY - (isVertical ? s(16) : s(10)) - infoRowH;
  const badgeRowY = infoRowY - (isVertical ? s(14) : s(8)) - badgeRowH;
  const lowerPanelTopY = badgeRowY - (isVertical ? s(14) : s(10));

  // 1. Flagship Deep Midnight-to-Cobalt Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#041436');
  bgGrad.addColorStop(0.52, '#061a45');
  bgGrad.addColorStop(1, '#020b1f');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Signature Curved Navy-to-Royal-Blue Header + Golden Rim Arc (matches static flagship!)
  const curveDrop = isVertical ? s(22) : s(16);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, headerH - curveDrop);
  ctx.quadraticCurveTo(width * 0.56, headerH + curveDrop * 1.15, 0, headerH - curveDrop * 0.45);
  ctx.closePath();

  const headerGrad = ctx.createLinearGradient(0, 0, width, headerH);
  headerGrad.addColorStop(0, '#030d24');
  headerGrad.addColorStop(0.52, '#0a2561');
  headerGrad.addColorStop(1, '#123e96');
  ctx.fillStyle = headerGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const sheenSpot = ctx.createRadialGradient(width * 0.72, headerH * 0.35, s(20), width * 0.72, headerH * 0.35, width * 0.48);
  sheenSpot.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
  sheenSpot.addColorStop(0.55, 'rgba(37, 99, 235, 0.10)');
  sheenSpot.addColorStop(1, 'rgba(3, 13, 36, 0)');
  ctx.fillStyle = sheenSpot;
  ctx.fillRect(0, 0, width, headerH + curveDrop);
  ctx.restore();

  // Golden curved lower rim
  ctx.beginPath();
  ctx.moveTo(0, headerH - curveDrop * 0.45);
  ctx.quadraticCurveTo(width * 0.56, headerH + curveDrop * 1.15, width, headerH - curveDrop);
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = Math.max(2, s(3.2));
  ctx.stroke();
  ctx.restore();

  // Header Left Content: Sticker / Custom Logo + Clean Modern Italic Wordmark
  const usableHeaderH = headerH - topSegPad;
  const logoSize = Math.round(usableHeaderH * 0.80);
  const logoX = pad;
  const logoY = topSegPad + Math.round((usableHeaderH - logoSize) * 0.44);

  if (assets.logo) {
    const customBox = Math.round(logoSize * 0.88);
    const customY = topSegPad + Math.round((usableHeaderH - customBox) * 0.44);
    ctx.save();
    drawRoundedRect(ctx, logoX, customY, customBox, customBox, s(14));
    ctx.clip();
    drawCoverZoomed(ctx, assets.logo, logoX, customY, customBox, customBox, 1);
    ctx.restore();
    drawRoundedRect(ctx, logoX, customY, customBox, customBox, s(14));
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
    drawVectorTruckLogo(ctx, logoX, logoY + s(4), Math.round(logoSize * 0.9), goldLight, goldDeep);
  }

  const wmX = logoX + logoSize + s(14);
  const rightClaimW = Math.round(width * 0.30);
  const wmSlot = allocateHorizontalSlot(wmX, rightClaimW, width - pad, s(12));
  const wmMaxW = Math.max(s(150), wmSlot.availableWidth);
  const wmBase1 = isVertical ? s(40) : isPortraitFeed ? s(32) : s(26);
  const wmBase2 = isVertical ? s(42) : isPortraitFeed ? s(33) : s(27);
  const subFont = isVertical ? s(15) : isPortraitFeed ? s(12.5) : s(10.5);
  const hasLine2 = Boolean(wordmark.line2?.trim());

  const w1Fit = fitTextWithEllipsis(ctx, wordmark.line1, wmMaxW, wmBase1, s(16), 900, true, fontHeavy);
  const w2Fit = hasLine2
    ? fitTextWithEllipsis(ctx, wordmark.line2, wmMaxW, wmBase2, s(16), 900, true, fontHeavy)
    : { text: '', fontSize: 0 };

  const blockH = hasLine2
    ? Math.round(w1Fit.fontSize * 0.98 + w2Fit.fontSize * 1.04 + subFont * 1.35)
    : Math.round(w1Fit.fontSize * 1.12 + subFont * 1.35);
  const wmTopY = topSegPad + Math.max(s(4), Math.round((usableHeaderH - blockH) / 2));

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${w1Fit.fontSize}px ${fontHeavy}`;
  ctx.fillText(w1Fit.text, wmX, wmTopY);

  if (hasLine2) {
    const l2Y = wmTopY + Math.round(w1Fit.fontSize * 0.98);
    ctx.font = `italic 900 ${w2Fit.fontSize}px ${fontHeavy}`;
    const l2Grad = ctx.createLinearGradient(wmX, l2Y, wmX, l2Y + w2Fit.fontSize);
    l2Grad.addColorStop(0, '#fef08a');
    l2Grad.addColorStop(0.55, goldLight);
    l2Grad.addColorStop(1, goldDeep);
    ctx.fillStyle = l2Grad;
    ctx.fillText(w2Fit.text, wmX, l2Y);
  }

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 ${subFont}px ${fontDisplay}`;
  const subTagY =
    wmTopY +
    (hasLine2 ? Math.round(w1Fit.fontSize * 0.98 + w2Fit.fontSize * 1.06) : Math.round(w1Fit.fontSize * 1.12));
  ctx.fillText('Compra  •  Venda  •  Troca', wmX, subTagY);
  ctx.restore();

  // Header Top-Right Angled Tagline + Curved Gold Underline (matches static poster!)
  {
    const rightPivotX = width - pad - s(10);
    const rightMidY = topSegPad + usableHeaderH * 0.48;
    const f1 = isVertical ? s(27) : isPortraitFeed ? s(22) : s(18);
    const f2 = isVertical ? s(25) : isPortraitFeed ? s(20) : s(16.5);
    ctx.save();
    ctx.translate(rightPivotX, rightMidY);
    ctx.rotate(-0.045);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 800 ${f1}px ${fontHeavy}`;
    ctx.fillText('As melhores', 0, -Math.round(f1 * 0.56));
    ctx.font = `italic 800 ${f2}px ${fontHeavy}`;
    ctx.fillText('ofertas do Brasil!', 0, Math.round(f2 * 0.44));
    // Curved golden brush stroke under the claim
    ctx.strokeStyle = goldLight;
    ctx.lineWidth = Math.max(2, s(3.2));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s(215), Math.round(f2 * 1.02));
    ctx.quadraticCurveTo(-s(100), Math.round(f2 * 0.80), -s(4), Math.round(f2 * 0.98));
    ctx.stroke();
    ctx.restore();
  }

  // 3. 100% Unobstructed Truck Photo Stage (headerH + 2 .. lowerPanelTopY - 2)
  const photoTopY = headerH + s(2);
  const photoBottomY = lowerPanelTopY - s(2);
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

  // Crisp 2px metallic hairline at bottom of photo stage
  const photoSepGrad = ctx.createLinearGradient(0, photoBottomY, width, photoBottomY);
  photoSepGrad.addColorStop(0, goldLight);
  photoSepGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.72)');
  photoSepGrad.addColorStop(1, 'rgba(37, 99, 235, 0.25)');
  ctx.fillStyle = photoSepGrad;
  ctx.fillRect(0, photoBottomY, width, Math.max(2, s(2.5)));

  // Ambient glow strictly behind lower dock
  const lowerGlow = ctx.createRadialGradient(
    width * 0.5,
    priceY + priceH * 0.4,
    s(30),
    width * 0.5,
    priceY + priceH * 0.4,
    width * 0.65
  );
  lowerGlow.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
  lowerGlow.addColorStop(1, 'rgba(3, 9, 23, 0)');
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
      ? 1 + Math.sin(pAnim * Math.PI * 10) * 0.024
      : hasKineticText && textAnimMode === 'dinamico'
        ? 1 + Math.sin(pAnim * Math.PI * 6) * 0.01
        : 1;
  const ctaEnter = hasKineticText ? easeOutCubic(Math.min(1, Math.max(0, (pAnim - 0.12) * 6.5))) : 1;
  const ctaPulse =
    hasKineticText && textAnimMode === 'urgencia'
      ? 1 + Math.sin(pAnim * Math.PI * 10 + 1.4) * 0.018
      : hasKineticText && textAnimMode === 'dinamico'
        ? 1 + Math.sin(pAnim * Math.PI * 6 + 1.4) * 0.008
        : 1;

  // 4. Dock Row 1: Inline Status Chip + Attention Chip + Scene Caption / Photo Counter (Strictly OUTSIDE Photo!)
  {
    let bx = pad;
    const chipFont = Math.max(s(13), Math.round(badgeRowH * 0.44));
    ctx.save();
    ctx.globalAlpha = hasKineticText ? Math.max(0.15, kickerEnter) : 1;

    if (config.kicker?.trim()) {
      const kTxt = config.kicker.trim().toUpperCase();
      ctx.font = `800 ${chipFont}px ${fontDisplay}`;
      const circleR = Math.round(badgeRowH * 0.30);
      const kw = Math.min(contentW * 0.46, circleR * 2 + ctx.measureText(kTxt).width + s(28));
      const kGrad = ctx.createLinearGradient(bx, badgeRowY, bx + kw, badgeRowY + badgeRowH);
      kGrad.addColorStop(0, '#fef08a');
      kGrad.addColorStop(1, goldDeep);
      drawRoundedRect(ctx, bx, badgeRowY, kw, badgeRowH, s(9));
      ctx.fillStyle = kGrad;
      ctx.fill();
      drawCheckCircleIcon(ctx, bx + s(10) + circleR, badgeRowY + badgeRowH / 2, circleR, '#04122d', '#fef08a');
      ctx.fillStyle = '#04122d';
      ctx.textBaseline = 'middle';
      ctx.fillText(kTxt, bx + s(18) + circleR * 2, badgeRowY + badgeRowH / 2 + s(0.5));
      bx += kw + s(10);
    }

    const attSpec = getAttentionBadgeSpec(config.attentionBadge);
    if (attSpec.id !== 'none' && attSpec.ribbonText) {
      ctx.font = `800 ${chipFont}px ${fontDisplay}`;
      const aw = Math.min(contentW * 0.32, ctx.measureText(attSpec.ribbonText).width + s(24));
      drawRoundedRect(ctx, bx, badgeRowY, aw, badgeRowH, s(9));
      ctx.fillStyle = attSpec.bgStart;
      ctx.fill();
      ctx.strokeStyle = attSpec.borderColor;
      ctx.lineWidth = s(1.5);
      ctx.stroke();
      ctx.fillStyle = attSpec.textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(attSpec.ribbonText, bx + aw / 2, badgeRowY + badgeRowH / 2 + s(0.5));
      ctx.textAlign = 'left';
      bx += aw + s(10);
    }

    // Right side of Dock Row 1: Photo counter + animated scene caption (outside photo!)
    let rightEnd = width - pad;
    if (anim?.photoCounterLabel) {
      ctx.font = `800 ${chipFont}px ${fontDisplay}`;
      const cTextW = ctx.measureText(anim.photoCounterLabel).width;
      const cw = cTextW + s(32);
      const cx = rightEnd - cw;
      drawRoundedRect(ctx, cx, badgeRowY, cw, badgeRowH, badgeRowH / 2);
      ctx.fillStyle = 'rgba(15, 35, 78, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.38)';
      ctx.lineWidth = s(1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + s(14), badgeRowY + badgeRowH / 2, s(4), 0, Math.PI * 2);
      ctx.fillStyle = goldLight;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(anim.photoCounterLabel, cx + s(24), badgeRowY + badgeRowH / 2 + s(0.5));
      rightEnd = cx - s(10);
    }

    if (anim?.sceneCaption && rightEnd - bx > s(160)) {
      const capW = rightEnd - bx;
      const capFont = Math.max(s(12), Math.round(badgeRowH * 0.4));
      ctx.font = `700 ${capFont}px ${fontDisplay}`;
      let txt = anim.sceneCaption.trim();
      while (txt.length > 6 && ctx.measureText(txt).width > capW - s(20)) {
        txt = `${txt.slice(0, -2)}…`;
      }
      drawRoundedRect(ctx, bx, badgeRowY, capW, badgeRowH, s(9));
      ctx.fillStyle = 'rgba(10, 25, 58, 0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = s(1.4);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, bx + s(12), badgeRowY + badgeRowH / 2 + s(0.5));
    }
    ctx.restore();
  }

  // 5. Dock Row 2: Clean Italic Model + Year Pill (Left) | 4 Vertical-Divider Icon Specs (Right)
  const leftTitleW = Math.round(contentW * 0.475);
  const specStripX = pad + leftTitleW + s(20);
  const specStripW = width - pad - specStripX;

  const titleOffsetY = hasKineticText ? Math.round((1 - titleEnter) * s(24)) : 0;
  let ty = infoRowY + s(4) + titleOffsetY;
  const brandFont = isVertical ? s(34) : isPortraitFeed ? s(26) : s(22);
  let modelFont = isVertical ? s(62) : isPortraitFeed ? s(46) : s(38);
  const tractFont = Math.round(modelFont * 0.68);

  ctx.save();
  ctx.globalAlpha = hasKineticText ? Math.max(0.12, titleEnter) : 1;
  ctx.textBaseline = 'top';
  if (headlineParts.brandLine) {
    const bfFit = fitTextWithEllipsis(ctx, headlineParts.brandLine.toUpperCase(), leftTitleW, brandFont, s(15), 800, false, fontHeavy);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `800 ${bfFit.fontSize}px ${fontHeavy}`;
    ctx.fillText(bfFit.text, pad, ty);
    ty += Math.round(bfFit.fontSize * 1.15);
  }

  const tractW = headlineParts.tractionSuffix
    ? (() => {
        ctx.font = `italic 800 ${tractFont}px ${fontHeavy}`;
        return ctx.measureText(` ${headlineParts.tractionSuffix}`).width;
      })()
    : 0;
  const modFit = fitTextWithEllipsis(
    ctx,
    headlineParts.modelHighlight,
    Math.max(s(80), leftTitleW - tractW - s(6)),
    modelFont,
    s(22),
    900,
    true,
    fontHeavy
  );
  modelFont = modFit.fontSize;
  ctx.font = `italic 900 ${modelFont}px ${fontHeavy}`;
  ctx.fillStyle = goldLight;
  ctx.fillText(modFit.text, pad, ty);

  if (headlineParts.tractionSuffix) {
    const mW = ctx.measureText(modFit.text).width;
    const fittedTf = Math.round(modelFont * 0.68);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `italic 800 ${fittedTf}px ${fontHeavy}`;
    ctx.fillText(
      ` ${headlineParts.tractionSuffix}`,
      pad + mW,
      ty + Math.round((modelFont - fittedTf) * 0.62)
    );
  }
  ty += Math.round(modelFont * 1.1);

  if (headlineParts.yearLine) {
    const yBadgeH = isVertical ? s(44) : isPortraitFeed ? s(34) : s(28);
    const yFont = isVertical ? s(24) : isPortraitFeed ? s(18) : s(15);
    ctx.font = `800 ${yFont}px ${FONT_MONO}`;
    const yText = headlineParts.yearLine.toUpperCase();
    const yBadgeW = Math.min(leftTitleW, ctx.measureText(yText).width + s(28));
    const ybx = pad;
    const yby = ty + s(4);

    drawRoundedRect(ctx, ybx, yby, yBadgeW, yBadgeH, s(8));
    ctx.fillStyle = 'rgba(15, 35, 78, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.42)';
    ctx.lineWidth = s(1.5);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(yText, ybx + yBadgeW / 2, yby + yBadgeH / 2 + s(0.5));
    ctx.textAlign = 'left';
  }
  ctx.restore();

  const uniqueSpecsPoster = dedupePosterSpecItems(config.specItems, headlineParts);
  ctx.save();
  ctx.globalAlpha = hasKineticText ? Math.max(0.1, specEnter) : 1;
  drawVerticalSpecStrip(
    specStripX + (hasKineticText ? Math.round((1 - specEnter) * s(22)) : 0),
    infoRowY + Math.round(infoRowH * 0.08),
    specStripW,
    Math.round(infoRowH * 0.84),
    uniqueSpecsPoster,
    true
  );
  ctx.restore();

  // Subtle horizontal divider below title + specs row
  const midDivY = priceY - (isVertical ? s(10) : s(6));
  const midLine = ctx.createLinearGradient(pad, midDivY, width - pad, midDivY);
  midLine.addColorStop(0, 'rgba(96, 165, 250, 0.08)');
  midLine.addColorStop(0.5, 'rgba(147, 197, 253, 0.30)');
  midLine.addColorStop(1, 'rgba(96, 165, 250, 0.08)');
  ctx.fillStyle = midLine;
  ctx.fillRect(pad, midDivY, contentW, Math.max(1, s(1.5)));

  // 6. Gold Price Ribbon (Left) + Floating Angled Tagline with Curved Gold Underline (Right — matches static flagship!)
  const priceRibbonW = Math.round(contentW * 0.65);
  ctx.save();
  const priceScale = (hasKineticText ? 0.88 + priceEnter * 0.12 : 1) * pricePulse;
  if (priceScale !== 1) {
    const pcx = pad + priceRibbonW / 2;
    const pcy = priceY + priceH / 2;
    ctx.translate(pcx, pcy);
    ctx.scale(priceScale, priceScale);
    ctx.translate(-pcx, -pcy);
  }
  ctx.globalAlpha = hasKineticText ? Math.max(0.15, Math.min(1, priceEnter)) : 1;
  drawFoldedYellowPriceRibbon(pad, priceY, priceRibbonW, priceH);
  ctx.restore();

  const tagLeftX = pad + priceRibbonW + s(18);
  const tagBoxW = width - pad - tagLeftX;
  const tagFont = isVertical ? s(28) : isPortraitFeed ? s(21) : s(16.5);
  const tagLines =
    config.fipeCompareText && /fipe/i.test(config.fipeCompareText)
      ? ['Oportunidade', config.fipeCompareText.slice(0, 22), 'aproveite agora!']
      : ['Qualidade e', 'procedência em', 'um só lugar!'];

  ctx.save();
  ctx.globalAlpha = hasKineticText ? Math.max(0.15, Math.min(1, priceEnter)) : 1;
  ctx.translate(tagLeftX + tagBoxW * 0.48, priceY + priceH * 0.50);
  ctx.rotate(-0.045);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const t1 = fitTextWithEllipsis(ctx, tagLines[0], tagBoxW - s(10), tagFont, s(12), 700, true, fontHeavy);
  const t2 = fitTextWithEllipsis(ctx, tagLines[1], tagBoxW - s(10), tagFont, s(12), 700, true, fontHeavy);
  const t3 = fitTextWithEllipsis(ctx, tagLines[2], tagBoxW - s(10), tagFont, s(12), 900, true, fontHeavy);

  ctx.fillStyle = '#f8fafc';
  ctx.font = `italic 700 ${t1.fontSize}px ${fontHeavy}`;
  ctx.fillText(t1.text, 0, -Math.round(priceH * 0.25));
  ctx.font = `italic 700 ${t2.fontSize}px ${fontHeavy}`;
  ctx.fillText(t2.text, 0, 0);
  ctx.fillStyle = goldLight;
  ctx.font = `italic 900 ${t3.fontSize}px ${fontHeavy}`;
  ctx.fillText(t3.text, 0, Math.round(priceH * 0.25));

  // Signature curved gold highlight underline under "um só lugar!"
  const lineHalf = Math.min(tagBoxW * 0.42, ctx.measureText(t3.text).width * 0.52);
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = Math.max(2, s(3.2));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-lineHalf, Math.round(priceH * 0.42));
  ctx.quadraticCurveTo(0, Math.round(priceH * 0.36), lineHalf, Math.round(priceH * 0.42));
  ctx.stroke();
  ctx.restore();

  // 7. Emerald WhatsApp CTA + White QR Box
  ctx.save();
  const ctaDy = hasKineticText ? Math.round((1 - ctaEnter) * s(20)) : 0;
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

  // 8. Bottom 3-Pillar Trust Bar
  drawTrustFooterWithGoldWave(footerH);

  // 9. Ambient Showroom Light Flares & Metallic Sparkles during Reels (clipped to photo stage)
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
  const exportScale = 2;
  const exportW = Math.round(spec.width * exportScale);
  const exportH = Math.round(spec.height * exportScale);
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
    { ...config, selectedElementId: null },
    resolvedAssets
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
