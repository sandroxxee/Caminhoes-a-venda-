import { FONT_BODY, FONT_DISPLAY_HEAVY } from '../utils/canvasThemePrimitives';
import type { MinimalistThemeId } from '../utils/themes/minimalistPremiumRenderer';

export type MinimalistLayoutMode =
  | 'full-bleed-scrim'
  | 'gallery-frame'
  | 'architectural-dock'
  | 'free-stage';

export interface PremiumThemePalette {
  canvasBg: string;
  secondaryBg: string;
  surface: string;
  borderSubtle: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  defaultAccent: string;
}

export interface PremiumThemeTypography {
  displayFamily: string;
  bodyFamily: string;
  headlineWeight: string;
  priceWeight: string;
  brandWeight: string;
  brandTrackingRatio: number;
  headlineScaleRatio: number;
  priceScaleRatio: number;
  metaScaleRatio: number;
}

export interface PremiumThemeSpacing {
  /** Minimum outer negative-space margin as a ratio of canvas width */
  outerMarginRatio: number;
  /** Vertical rhythm gap between typographic blocks as a ratio of canvas width */
  blockGapRatio: number;
  /** Photo viewport height ratio for 9:16 vertical posters */
  photoRatioVertical: number;
  /** Photo viewport height ratio for 4:5 portrait posters */
  photoRatioPortrait: number;
  /** Photo viewport height ratio for 1:1 square posters */
  photoRatioSquare: number;
  /** Photo viewport width ratio for 16:9 widescreen split posters */
  photoRatioWide: number;
  /** Architectural corner radius (0 = razor sharp editorial edge) */
  frameRadiusPx: number;
}

/**
 * Canonical Minimalist Premium theme contract driving both the canvas layout engine
 * and the Creative Studio UI. Strictly excludes legacy flyer/3D themes.
 */
export interface PremiumTheme {
  id: MinimalistThemeId;
  label: string;
  layoutTag: string;
  description: string;
  layoutMode: MinimalistLayoutMode;
  isLight: boolean;
  palette: PremiumThemePalette;
  typography: PremiumThemeTypography;
  spacing: PremiumThemeSpacing;
}

export const PREMIUM_THEMES: readonly PremiumTheme[] = [
  {
    id: 'showroom-obsidian',
    label: 'Showroom Obsidian',
    layoutTag: 'Tela Cheia · Alto Contraste',
    description:
      'Foto em tela cheia com degradê escuro suave, tipografia de alto contraste e um único detalhe de cor',
    layoutMode: 'full-bleed-scrim',
    isLight: false,
    palette: {
      canvasBg: '#06080C',
      secondaryBg: '#0C1018',
      surface: '#111622',
      borderSubtle: 'rgba(255,255,255,0.14)',
      inkPrimary: '#FFFFFF',
      inkSecondary: 'rgba(255,255,255,0.82)',
      inkMuted: 'rgba(255,255,255,0.62)',
      defaultAccent: '#d4af37',
    },
    typography: {
      displayFamily: FONT_DISPLAY_HEAVY,
      bodyFamily: FONT_BODY,
      headlineWeight: '800',
      priceWeight: '800',
      brandWeight: '700',
      brandTrackingRatio: 0.14,
      headlineScaleRatio: 0.068,
      priceScaleRatio: 0.06,
      metaScaleRatio: 0.025,
    },
    spacing: {
      outerMarginRatio: 0.056,
      blockGapRatio: 0.022,
      photoRatioVertical: 1,
      photoRatioPortrait: 1,
      photoRatioSquare: 1,
      photoRatioWide: 1,
      frameRadiusPx: 14,
    },
  },
  {
    id: 'galeria-branca',
    label: 'Galeria Branca',
    layoutTag: 'Editorial Claro · Espaço Negativo',
    description:
      'Editorial minimalista claro estilo catálogo europeu, margens generosas e zero texto sobre o caminhão',
    layoutMode: 'gallery-frame',
    isLight: true,
    palette: {
      canvasBg: '#F7F7F5',
      secondaryBg: '#EEEEEA',
      surface: '#FFFFFF',
      borderSubtle: 'rgba(11,15,23,0.12)',
      inkPrimary: '#0B0F17',
      inkSecondary: 'rgba(11,15,23,0.78)',
      inkMuted: '#525B6B',
      defaultAccent: '#0F172A',
    },
    typography: {
      displayFamily: FONT_DISPLAY_HEAVY,
      bodyFamily: FONT_BODY,
      headlineWeight: '800',
      priceWeight: '800',
      brandWeight: '700',
      brandTrackingRatio: 0.16,
      headlineScaleRatio: 0.062,
      priceScaleRatio: 0.056,
      metaScaleRatio: 0.024,
    },
    spacing: {
      outerMarginRatio: 0.058,
      blockGapRatio: 0.024,
      photoRatioVertical: 0.52,
      photoRatioPortrait: 0.54,
      photoRatioSquare: 0.52,
      photoRatioWide: 0.58,
      frameRadiusPx: 14,
    },
  },
  {
    id: 'assinatura-grafite',
    label: 'Assinatura Grafite',
    layoutTag: 'Foto Pura + Base Arquitetônica',
    description:
      'Foto 100% livre no topo sem texto em cima do caminhão e base arquitetônica grafite fosco',
    layoutMode: 'architectural-dock',
    isLight: false,
    palette: {
      canvasBg: '#0B0E14',
      secondaryBg: '#111622',
      surface: '#161C2A',
      borderSubtle: 'rgba(255,255,255,0.14)',
      inkPrimary: '#FFFFFF',
      inkSecondary: 'rgba(255,255,255,0.82)',
      inkMuted: 'rgba(255,255,255,0.62)',
      defaultAccent: '#d4af37',
    },
    typography: {
      displayFamily: FONT_DISPLAY_HEAVY,
      bodyFamily: FONT_BODY,
      headlineWeight: '800',
      priceWeight: '800',
      brandWeight: '700',
      brandTrackingRatio: 0.14,
      headlineScaleRatio: 0.064,
      priceScaleRatio: 0.056,
      metaScaleRatio: 0.024,
    },
    spacing: {
      outerMarginRatio: 0.054,
      blockGapRatio: 0.022,
      photoRatioVertical: 0.58,
      photoRatioPortrait: 0.56,
      photoRatioSquare: 0.55,
      photoRatioWide: 0.6,
      frameRadiusPx: 0,
    },
  },
  {
    id: 'estudio-livre',
    label: 'Estúdio Livre',
    layoutTag: 'Canvas Minimalista Interativo',
    description:
      'Tela cheia minimalista com blocos essenciais reposicionáveis e escaláveis livremente no canvas',
    layoutMode: 'free-stage',
    isLight: false,
    palette: {
      canvasBg: '#06080C',
      secondaryBg: '#0D121C',
      surface: '#131926',
      borderSubtle: 'rgba(255,255,255,0.14)',
      inkPrimary: '#FFFFFF',
      inkSecondary: 'rgba(255,255,255,0.84)',
      inkMuted: 'rgba(255,255,255,0.62)',
      defaultAccent: '#F8FAFC',
    },
    typography: {
      displayFamily: FONT_DISPLAY_HEAVY,
      bodyFamily: FONT_BODY,
      headlineWeight: '800',
      priceWeight: '800',
      brandWeight: '700',
      brandTrackingRatio: 0.14,
      headlineScaleRatio: 0.066,
      priceScaleRatio: 0.058,
      metaScaleRatio: 0.025,
    },
    spacing: {
      outerMarginRatio: 0.054,
      blockGapRatio: 0.022,
      photoRatioVertical: 1,
      photoRatioPortrait: 1,
      photoRatioSquare: 1,
      photoRatioWide: 1,
      frameRadiusPx: 14,
    },
  },
] as const;

export function getPremiumTheme(id?: string): PremiumTheme {
  return PREMIUM_THEMES.find((t) => t.id === id) || PREMIUM_THEMES[0];
}

export interface MinimalistLayoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MinimalistLayoutMetrics {
  aspectKind: 'vertical' | 'portrait' | 'square' | 'wide';
  safePadding: number;
  blockGap: number;
  headerRect: MinimalistLayoutRect;
  photoRect: MinimalistLayoutRect;
  contentRect: MinimalistLayoutRect;
  footerRect: MinimalistLayoutRect;
  typography: {
    brandSize: number;
    headlineSize: number;
    priceSize: number;
    metaSize: number;
  };
}

/**
 * Pure geometric layout engine computing crisp, non-overlapping regions and
 * typographic scales from a PremiumTheme and target canvas dimensions.
 */
export function computeMinimalistLayoutMetrics(
  width: number,
  height: number,
  theme: PremiumTheme,
  options?: { hasThumbnails?: boolean }
): MinimalistLayoutMetrics {
  const isVertical = height >= width * 1.4;
  const isWide = width >= height * 1.3;
  const isPortrait = height >= width * 1.1 && !isVertical;
  const aspectKind: MinimalistLayoutMetrics['aspectKind'] = isVertical
    ? 'vertical'
    : isWide
      ? 'wide'
      : isPortrait
        ? 'portrait'
        : 'square';

  const baseUnit = isWide ? height : width;
  const safePadding = Math.max(
    16,
    Math.round(width * theme.spacing.outerMarginRatio * (isWide ? 0.72 : 1))
  );
  const blockGap = Math.max(8, Math.round(baseUnit * theme.spacing.blockGapRatio));
  const contentW = Math.max(120, width - safePadding * 2);

  const typography = {
    brandSize: Math.max(14, Math.round(baseUnit * 0.024)),
    headlineSize: Math.max(24, Math.round(baseUnit * theme.typography.headlineScaleRatio)),
    priceSize: Math.max(22, Math.round(baseUnit * theme.typography.priceScaleRatio)),
    metaSize: Math.max(13, Math.round(baseUnit * theme.typography.metaScaleRatio)),
  };

  if (theme.layoutMode === 'full-bleed-scrim' || theme.layoutMode === 'free-stage') {
    const headerH = Math.round(height * (isVertical ? 0.07 : 0.1));
    const footerH = Math.round(height * (isVertical ? 0.08 : 0.12));
    const contentH = Math.round(height * (isVertical ? 0.25 : 0.34));
    const footerY = height - safePadding - footerH;
    const contentY = Math.max(headerH + safePadding, footerY - blockGap - contentH);

    return {
      aspectKind,
      safePadding,
      blockGap,
      headerRect: { x: safePadding, y: safePadding, w: contentW, h: headerH },
      photoRect: { x: 0, y: 0, w: width, h: height },
      contentRect: { x: safePadding, y: contentY, w: contentW, h: contentH },
      footerRect: { x: safePadding, y: footerY, w: contentW, h: footerH },
      typography,
    };
  }

  if (isWide) {
    const photoW = Math.round(width * theme.spacing.photoRatioWide);
    const panelX = photoW + safePadding;
    const panelW = Math.max(120, width - panelX - safePadding);
    const headerH = Math.round(height * 0.12);
    const footerH = Math.round(height * 0.15);
    const photoRect: MinimalistLayoutRect =
      theme.layoutMode === 'gallery-frame'
        ? {
            x: safePadding,
            y: safePadding,
            w: Math.max(120, photoW - safePadding),
            h: height - safePadding * 2,
          }
        : { x: 0, y: 0, w: photoW, h: height };

    const contentY = safePadding + headerH + blockGap;
    const footerY = height - safePadding - footerH;
    const contentH = Math.max(80, footerY - blockGap - contentY);

    return {
      aspectKind,
      safePadding,
      blockGap,
      headerRect: { x: panelX, y: safePadding, w: panelW, h: headerH },
      photoRect,
      contentRect: { x: panelX, y: contentY, w: panelW, h: contentH },
      footerRect: { x: panelX, y: footerY, w: panelW, h: footerH },
      typography,
    };
  }

  // Vertical / Portrait / Square architectural layouts (Gallery Frame or Architectural Dock)
  const photoRatio = isVertical
    ? theme.spacing.photoRatioVertical - (options?.hasThumbnails ? 0.05 : 0)
    : isPortrait
      ? theme.spacing.photoRatioPortrait
      : theme.spacing.photoRatioSquare;

  if (theme.layoutMode === 'gallery-frame') {
    const headerH = Math.round(height * (isVertical ? 0.055 : 0.075));
    const headerRect: MinimalistLayoutRect = {
      x: safePadding,
      y: safePadding,
      w: contentW,
      h: headerH,
    };
    const photoY = headerRect.y + headerRect.h + blockGap;
    const photoH = Math.round(height * photoRatio);
    const photoRect: MinimalistLayoutRect = {
      x: safePadding,
      y: photoY,
      w: contentW,
      h: photoH,
    };
    const footerH = Math.round(height * (isVertical ? 0.075 : 0.1));
    const footerY = height - safePadding - footerH;
    const contentY = photoRect.y + photoRect.h + blockGap;
    const contentH = Math.max(80, footerY - blockGap - contentY);

    return {
      aspectKind,
      safePadding,
      blockGap,
      headerRect,
      photoRect,
      contentRect: { x: safePadding, y: contentY, w: contentW, h: contentH },
      footerRect: { x: safePadding, y: footerY, w: contentW, h: footerH },
      typography,
    };
  }

  // architectural-dock: pure unobstructed edge-to-edge photo on top, matte dock below
  const photoH = Math.round(height * photoRatio);
  const dockTop = photoH;
  const dockPadTop = Math.round(safePadding * 0.72);
  const headerH = Math.round(height * (isVertical ? 0.042 : 0.055));
  const footerH = Math.round(height * (isVertical ? 0.072 : 0.095));
  const footerY = height - safePadding - footerH;
  const headerY = dockTop + dockPadTop;
  const contentY = headerY + headerH + Math.round(blockGap * 0.75);
  const contentH = Math.max(80, footerY - blockGap - contentY);

  return {
    aspectKind,
    safePadding,
    blockGap,
    headerRect: { x: safePadding, y: headerY, w: contentW, h: headerH },
    photoRect: { x: 0, y: 0, w: width, h: photoH },
    contentRect: { x: safePadding, y: contentY, w: contentW, h: contentH },
    footerRect: { x: safePadding, y: footerY, w: contentW, h: footerH },
    typography,
  };
}
