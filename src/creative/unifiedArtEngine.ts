/**
 * Motor de Processamento Unificado do Estúdio de Artes
 * ============================================================================
 * Consolida Composição, Cores Cinematográficas e Reflexos & Iluminação em um
 * único pipeline determinístico, compartilhado entre posters estáticos (PNG),
 * kit 4 formatos e vídeos Reels (WebM/MP4), eliminando separações artificiais
 * entre ferramentas.
 */

import type { CreativeStudioConfig, CreativeThemeId } from '../utils/socialCreativeStudio';
import { drawTruckPhotoDepthAndReflections } from './showroomVisualFx';
import {
  computeTruckPhotoFilterCss,
  getTruckVisibilityModeSpec,
  type PhotoEnhancementPreset,
  type TruckVisibilityMode,
} from './truckVisibilityEnhance';

export type CinematicColorGradeId =
  | 'natural'
  | 'showroom'
  | 'vibrante'
  | 'hdr-pesado'
  | 'cinema-quente'
  | 'noite-fria';

export type UnifiedReflectionMode = 'off' | 'sutil' | 'showroom';

export type UnifiedArtProfileId =
  | 'showroom-cinema'
  | 'galeria-editorial'
  | 'estrada-dourada'
  | 'noite-grafite'
  | 'estudio-livre';

export interface CinematicColorGradeMeta {
  id: CinematicColorGradeId;
  label: string;
  shortLabel: string;
  description: string;
  /** Mapped base photoEnhancement preset for backward compatibility */
  photoEnhancement: PhotoEnhancementPreset;
  /** Extra CSS filter fragment combined with base photoEnhancement */
  cssFilterFragment: string;
  /** Optional subtle color-grade atmosphere tint rendered over the photo */
  tintColor: string;
  tintAlpha: number;
  blendMode: GlobalCompositeOperation;
}

export interface UnifiedArtProfileMeta {
  id: UnifiedArtProfileId;
  label: string;
  badge: string;
  description: string;
  theme: CreativeThemeId;
  accentColor: string;
  colorGrade: CinematicColorGradeId;
  reflectionMode: UnifiedReflectionMode;
  visibilityMode: TruckVisibilityMode;
}

export const CINEMATIC_COLOR_GRADES: readonly CinematicColorGradeMeta[] = [
  {
    id: 'natural',
    label: 'Fiel Original',
    shortLabel: 'Fiel',
    description: 'Preserva o balanço original de cores e contraste da foto do caminhão.',
    photoEnhancement: 'natural',
    cssFilterFragment: '',
    tintColor: '#000000',
    tintAlpha: 0,
    blendMode: 'source-over',
  },
  {
    id: 'showroom',
    label: 'Showroom Nitidez',
    shortLabel: 'Showroom',
    description: 'Realça brilho metálico da cabine, cromados e nitidez comercial de pátio.',
    photoEnhancement: 'showroom',
    cssFilterFragment: '',
    tintColor: '#38bdf8',
    tintAlpha: 0.045,
    blendMode: 'soft-light',
  },
  {
    id: 'vibrante',
    label: 'Comercial Vibrante',
    shortLabel: 'Vibrante',
    description: 'Cores vivas e contraste limpo para destacar pintura em feeds e status.',
    photoEnhancement: 'vibrante',
    cssFilterFragment: '',
    tintColor: '#f59e0b',
    tintAlpha: 0.04,
    blendMode: 'soft-light',
  },
  {
    id: 'hdr-pesado',
    label: 'HDR Pesado',
    shortLabel: 'HDR',
    description: 'Microcontraste forte em pneus, grade frontal, chassi e carroceria.',
    photoEnhancement: 'hdr-pesado',
    cssFilterFragment: '',
    tintColor: '#0f172a',
    tintAlpha: 0.055,
    blendMode: 'overlay',
  },
  {
    id: 'cinema-quente',
    label: 'Cinema Dourado',
    shortLabel: 'Dourado',
    description: 'Tom quente cinematográfico de fim de tarde com luz âmbar suave.',
    photoEnhancement: 'showroom',
    cssFilterFragment: 'sepia(0.08) saturate(1.06)',
    tintColor: '#f59e0b',
    tintAlpha: 0.075,
    blendMode: 'soft-light',
  },
  {
    id: 'noite-fria',
    label: 'Titânio Noturno',
    shortLabel: 'Titânio',
    description: 'Acabamento frio executivo com reflexos azulados de estúdio moderno.',
    photoEnhancement: 'hdr-pesado',
    cssFilterFragment: 'saturate(0.95)',
    tintColor: '#1d4ed8',
    tintAlpha: 0.07,
    blendMode: 'soft-light',
  },
] as const;

export const UNIFIED_REFLECTION_MODES: ReadonlyArray<{
  id: UnifiedReflectionMode;
  label: string;
  description: string;
}> = [
  {
    id: 'showroom',
    label: 'Showroom Intenso',
    description: 'Luz superior + reflexo especular diagonal + vinheta profunda de estúdio',
  },
  {
    id: 'sutil',
    label: 'Sutil Equilibrado',
    description: 'Profundidade limpa com brilho suave na cabine e piso discreto',
  },
  {
    id: 'off',
    label: 'Sem Reflexos',
    description: 'Foto pura sem camadas de iluminação ou reflexo de showroom',
  },
] as const;

export const UNIFIED_ART_PROFILES: readonly UnifiedArtProfileMeta[] = [
  {
    id: 'showroom-cinema',
    label: 'Showroom Cinema',
    badge: 'Integrado',
    description: 'Fundo escuro Obsidian + cor Showroom + reflexos especulares de estúdio',
    theme: 'showroom-obsidian',
    accentColor: '#d4af37',
    colorGrade: 'showroom',
    reflectionMode: 'showroom',
    visibilityMode: 'equilibrado',
  },
  {
    id: 'galeria-editorial',
    label: 'Galeria Clara',
    badge: 'Limpo',
    description: 'Fundo claro editorial + cor fiel + reflexos sutis para leitura rápida',
    theme: 'galeria-branca',
    accentColor: '#0f172a',
    colorGrade: 'natural',
    reflectionMode: 'sutil',
    visibilityMode: 'foco-caminhao',
  },
  {
    id: 'estrada-dourada',
    label: 'Cinema Dourado',
    badge: 'Impacto',
    description: 'Cor quente dourada + contraste de vitrine + reflexos intensos',
    theme: 'showroom-obsidian',
    accentColor: '#ea580c',
    colorGrade: 'cinema-quente',
    reflectionMode: 'showroom',
    visibilityMode: 'impacto-oferta',
  },
  {
    id: 'noite-grafite',
    label: 'Titânio HDR',
    badge: 'Forte',
    description: 'Assinatura Grafite + grade HDR + reflexo frio de titânio',
    theme: 'assinatura-grafite',
    accentColor: '#38bdf8',
    colorGrade: 'noite-fria',
    reflectionMode: 'sutil',
    visibilityMode: 'foco-caminhao',
  },
] as const;

export interface ResolvedUnifiedArtPipeline {
  profileId: UnifiedArtProfileId;
  theme: CreativeThemeId;
  colorGrade: CinematicColorGradeMeta;
  reflectionMode: UnifiedReflectionMode;
  visibilityMode: TruckVisibilityMode;
  combinedCssFilter: string;
  hasActiveReflections: boolean;
  hasActiveColorGrade: boolean;
  summaryBadge: string;
}

export function getCinematicColorGradeMeta(
  gradeId?: CinematicColorGradeId | null
): CinematicColorGradeMeta {
  if (!gradeId) return CINEMATIC_COLOR_GRADES[1]; // default 'showroom'
  return (
    CINEMATIC_COLOR_GRADES.find((g) => g.id === gradeId) || CINEMATIC_COLOR_GRADES[1]
  );
}

/**
 * Resolves the unified processing pipeline from a CreativeStudioConfig.
 * Ensures composition, cinematic color grading, and reflections work as one
 * coherent unit in both static and animated renders.
 */
export function resolveUnifiedArtPipeline(
  config: Pick<
    CreativeStudioConfig,
    | 'theme'
    | 'visibilityMode'
    | 'photoEnhancement'
    | 'reelsShowReflections'
    | 'reflectionMode'
    | 'cinematicColorGrade'
    | 'unifiedProfileId'
  >
): ResolvedUnifiedArtPipeline {
  const visibilitySpec = getTruckVisibilityModeSpec(config.visibilityMode);
  const defaultGrade: CinematicColorGradeId =
    config.cinematicColorGrade ||
    (config.photoEnhancement === 'natural' ||
    config.photoEnhancement === 'showroom' ||
    config.photoEnhancement === 'vibrante' ||
    config.photoEnhancement === 'hdr-pesado'
      ? config.photoEnhancement
      : 'showroom');

  const colorGrade = getCinematicColorGradeMeta(defaultGrade);
  const reflectionMode: UnifiedReflectionMode =
    config.reflectionMode === 'off' ||
    config.reflectionMode === 'sutil' ||
    config.reflectionMode === 'showroom'
      ? config.reflectionMode
      : config.reelsShowReflections === false
        ? 'off'
        : 'showroom';

  const baseFilter = computeTruckPhotoFilterCss(colorGrade.photoEnhancement);
  const fragments: string[] = [];
  if (baseFilter !== 'none') fragments.push(baseFilter);
  if (colorGrade.cssFilterFragment) fragments.push(colorGrade.cssFilterFragment);
  const combinedCssFilter = fragments.length > 0 ? fragments.join(' ') : 'none';

  const matchedProfile = UNIFIED_ART_PROFILES.find(
    (p) =>
      p.theme === config.theme &&
      p.colorGrade === colorGrade.id &&
      p.reflectionMode === reflectionMode
  );

  const profileId: UnifiedArtProfileId =
    config.unifiedProfileId && matchedProfile?.id === config.unifiedProfileId
      ? config.unifiedProfileId
      : matchedProfile?.id || 'estudio-livre';

  const reflectionLabel =
    reflectionMode === 'showroom'
      ? 'Reflexo Showroom'
      : reflectionMode === 'sutil'
        ? 'Reflexo Sutil'
        : 'Sem Reflexo';

  return {
    profileId,
    theme: config.theme,
    colorGrade,
    reflectionMode,
    visibilityMode: visibilitySpec.id,
    combinedCssFilter,
    hasActiveReflections: reflectionMode !== 'off',
    hasActiveColorGrade: colorGrade.id !== 'natural',
    summaryBadge: `${colorGrade.shortLabel} · ${reflectionLabel}`,
  };
}

/**
 * Applies a 1-click Unified Art Profile to a CreativeStudioConfig, coordinating
 * theme, cinematic color grade, reflection intensity, and visibility mode together.
 */
export function applyUnifiedArtProfile(
  config: CreativeStudioConfig,
  profileId: UnifiedArtProfileId
): CreativeStudioConfig {
  const profile = UNIFIED_ART_PROFILES.find((p) => p.id === profileId);
  if (!profile) {
    return {
      ...config,
      unifiedProfileId: 'estudio-livre',
    };
  }
  return {
    ...config,
    unifiedProfileId: profile.id,
    theme: profile.theme,
    accentColor: profile.accentColor,
    cinematicColorGrade: profile.colorGrade,
    photoEnhancement: getCinematicColorGradeMeta(profile.colorGrade).photoEnhancement,
    reflectionMode: profile.reflectionMode,
    reelsShowReflections: profile.reflectionMode !== 'off',
    visibilityMode: profile.visibilityMode,
  };
}

/**
 * Renders the unified cinematic color-grade atmosphere and showroom reflections
 * inside the hero photo rectangle on a 2D canvas context.
 * Shared identically by static PNG renders, 4-format kits, and animated Reels.
 */
export function drawUnifiedPhotoGradeAndReflections(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pipeline: ResolvedUnifiedArtPipeline,
  animProgress = 0.38
): void {
  if (w <= 0 || h <= 0) return;

  // 1. Subtle cinematic color-grade atmosphere tint
  if (pipeline.colorGrade.tintAlpha > 0) {
    ctx.save();
    ctx.globalCompositeOperation = pipeline.colorGrade.blendMode;
    ctx.globalAlpha = pipeline.colorGrade.tintAlpha;
    ctx.fillStyle = pipeline.colorGrade.tintColor;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  // 2. Integrated showroom depth, overhead spotlight, specular sweep & floor reflection
  if (pipeline.hasActiveReflections) {
    drawTruckPhotoDepthAndReflections(ctx, x, y, w, h, {
      progress: animProgress,
      showReflections: pipeline.reflectionMode === 'showroom',
      vignetteStrength: pipeline.reflectionMode === 'showroom' ? 0.36 : 0.22,
    });
  }
}
