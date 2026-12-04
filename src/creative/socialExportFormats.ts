import type {
  CreativeFormatId,
  ReelsAspectFillMode,
} from '../utils/socialCreativeStudio';
import type { PhotoFrameAdjustment } from './truckVisibilityEnhance';

export type SocialExportPresetId =
  | 'instagram-stories'
  | 'instagram-reels'
  | 'feed-square'
  | 'linkedin';

export interface SocialSafeZoneDangerRegion {
  id: string;
  label: string;
  /** Normalized coordinates [0..1] relative to canvas width/height */
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  tone: 'danger' | 'caption' | 'ui';
}

export interface SocialSafeZoneInnerGuide {
  id: string;
  label: string;
  /** Optional inner reference box [0..1] (e.g. Instagram 3:4 profile grid crop or LinkedIn mobile crop) */
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface SocialSafeZoneSpec {
  topPct: number;
  bottomPct: number;
  leftPct: number;
  rightPct: number;
  summary: string;
  safeLabel: string;
  dangerRegions: readonly SocialSafeZoneDangerRegion[];
  innerGuides?: readonly SocialSafeZoneInnerGuide[];
}

export interface SocialAutoCropProfile {
  /** Recommended vertical/horizontal framing bias so subject sits inside safe area */
  offsetX: number;
  offsetY: number;
  zoom: number;
  aspectFillMode: ReelsAspectFillMode;
  description: string;
}

export interface SocialExportPresetSpec {
  id: SocialExportPresetId;
  label: string;
  shortLabel: string;
  platform: string;
  width: number;
  height: number;
  aspectLabel: string;
  baseFormat: CreativeFormatId;
  recommendedPreviewMode: 'static' | 'reels';
  supportsVideoExport: boolean;
  autoCrop: SocialAutoCropProfile;
  safeZones: SocialSafeZoneSpec;
}

export const SOCIAL_EXPORT_PRESETS: readonly SocialExportPresetSpec[] = [
  {
    id: 'instagram-stories',
    label: 'Instagram Stories',
    shortLabel: 'Stories',
    platform: 'Instagram',
    width: 1080,
    height: 1920,
    aspectLabel: '9:16',
    baseFormat: 'status-reels',
    recommendedPreviewMode: 'static',
    supportsVideoExport: true,
    autoCrop: {
      offsetX: 0,
      offsetY: -0.05,
      zoom: 1,
      aspectFillMode: 'depth-3d-smart',
      description: 'Enquadra o veículo acima da barra de resposta (20%) mantendo a cabine inteira.',
    },
    safeZones: {
      topPct: 0.14,
      bottomPct: 0.20,
      leftPct: 0.06,
      rightPct: 0.06,
      summary: 'Topo 14% (perfil) · Rodapé 20% (responder/CTA) · Laterais 6%',
      safeLabel: 'Área segura · Instagram Stories',
      dangerRegions: [
        {
          id: 'stories-top',
          label: 'Perfil e barra Stories (14%)',
          xPct: 0,
          yPct: 0,
          wPct: 1,
          hPct: 0.14,
          tone: 'ui',
        },
        {
          id: 'stories-bottom',
          label: 'Responder / Enquete / Link (20%)',
          xPct: 0,
          yPct: 0.80,
          wPct: 1,
          hPct: 0.20,
          tone: 'caption',
        },
      ],
    },
  },
  {
    id: 'instagram-reels',
    label: 'Instagram Reels',
    shortLabel: 'Reels',
    platform: 'Instagram',
    width: 1080,
    height: 1920,
    aspectLabel: '9:16',
    baseFormat: 'status-reels',
    recommendedPreviewMode: 'reels',
    supportsVideoExport: true,
    autoCrop: {
      offsetX: -0.03,
      offsetY: -0.09,
      zoom: 1,
      aspectFillMode: 'depth-3d-smart',
      description: 'Eleva o veículo para fugir das legendas (35%) e dos botões laterais (15%).',
    },
    safeZones: {
      topPct: 0.14,
      bottomPct: 0.35,
      leftPct: 0.06,
      rightPct: 0.15,
      summary: 'Topo 14% · Legendas e áudio 35% · Botões direita 15%',
      safeLabel: 'Área segura · Instagram Reels',
      dangerRegions: [
        {
          id: 'reels-top',
          label: 'Topo Reels / Câmera (14%)',
          xPct: 0,
          yPct: 0,
          wPct: 1,
          hPct: 0.14,
          tone: 'ui',
        },
        {
          id: 'reels-bottom',
          label: 'Legendas, áudio e botão CTA (35%)',
          xPct: 0,
          yPct: 0.65,
          wPct: 1,
          hPct: 0.35,
          tone: 'caption',
        },
        {
          id: 'reels-right',
          label: 'Curtir / Comentar (15%)',
          xPct: 0.85,
          yPct: 0.14,
          wPct: 0.15,
          hPct: 0.51,
          tone: 'danger',
        },
      ],
    },
  },
  {
    id: 'feed-square',
    label: 'Feed Square',
    shortLabel: 'Feed 1:1',
    platform: 'Instagram / Facebook',
    width: 1080,
    height: 1080,
    aspectLabel: '1:1',
    baseFormat: 'insta-square',
    recommendedPreviewMode: 'static',
    supportsVideoExport: false,
    autoCrop: {
      offsetX: 0,
      offsetY: -0.02,
      zoom: 1,
      aspectFillMode: 'cover-crop',
      description: 'Crop quadrado 1:1 centralizado no caminhão com respiro para grade 3:4 do perfil.',
    },
    safeZones: {
      topPct: 0.06,
      bottomPct: 0.14,
      leftPct: 0.06,
      rightPct: 0.06,
      summary: 'Margem 6% · Rodapé legenda/tags 14% · Corte grade 3:4 central',
      safeLabel: 'Área segura · Feed Square 1:1',
      dangerRegions: [
        {
          id: 'square-bottom',
          label: 'Área de tags / indicador carrossel (14%)',
          xPct: 0,
          yPct: 0.86,
          wPct: 1,
          hPct: 0.14,
          tone: 'caption',
        },
      ],
      innerGuides: [
        {
          id: 'square-grid-3-4',
          label: 'Corte grade 3:4 do perfil',
          xPct: 0.125,
          yPct: 0.06,
          wPct: 0.75,
          hPct: 0.80,
        },
      ],
    },
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    shortLabel: 'LinkedIn',
    platform: 'LinkedIn',
    width: 1200,
    height: 627,
    aspectLabel: '1.91:1',
    baseFormat: 'whatsapp-wide',
    recommendedPreviewMode: 'static',
    supportsVideoExport: false,
    autoCrop: {
      offsetX: 0,
      offsetY: 0,
      zoom: 1,
      aspectFillMode: 'cover-crop',
      description: 'Crop panorâmico 1200×627 otimizado para feed corporativo e prévia de link.',
    },
    safeZones: {
      topPct: 0.07,
      bottomPct: 0.16,
      leftPct: 0.05,
      rightPct: 0.05,
      summary: 'Margem 5% · Rodapé link/legenda 16% · Área segura mobile 1200×627',
      safeLabel: 'Área segura · LinkedIn 1.91:1',
      dangerRegions: [
        {
          id: 'linkedin-bottom',
          label: 'Faixa de prévia de link / legenda (16%)',
          xPct: 0,
          yPct: 0.84,
          wPct: 1,
          hPct: 0.16,
          tone: 'caption',
        },
      ],
      innerGuides: [
        {
          id: 'linkedin-mobile-safe',
          label: 'Enquadramento seguro Mobile',
          xPct: 0.08,
          yPct: 0.07,
          wPct: 0.84,
          hPct: 0.77,
        },
      ],
    },
  },
] as const;

export function getSocialExportPreset(id?: SocialExportPresetId | null): SocialExportPresetSpec {
  return SOCIAL_EXPORT_PRESETS.find((p) => p.id === id) || SOCIAL_EXPORT_PRESETS[1];
}

export function resolveSocialExportPresetForFormat(
  format: CreativeFormatId,
  currentPreset?: SocialExportPresetId | null
): SocialExportPresetSpec {
  if (format === 'status-reels') {
    if (currentPreset === 'instagram-stories' || currentPreset === 'instagram-reels') {
      return getSocialExportPreset(currentPreset);
    }
    return getSocialExportPreset('instagram-reels');
  }
  if (format === 'insta-square') {
    return getSocialExportPreset('feed-square');
  }
  if (format === 'whatsapp-wide') {
    return getSocialExportPreset('linkedin');
  }
  // insta-portrait (4:5) maps closest to feed-square safe framing when preset is unset
  return currentPreset ? getSocialExportPreset(currentPreset) : getSocialExportPreset('feed-square');
}

export function resolveEffectiveExportDimensions(
  format: CreativeFormatId,
  socialExportPreset?: SocialExportPresetId | null
): {
  width: number;
  height: number;
  aspectLabel: string;
  preset: SocialExportPresetSpec;
} {
  if (socialExportPreset) {
    const preset = getSocialExportPreset(socialExportPreset);
    if (preset.baseFormat === format) {
      return {
        width: preset.width,
        height: preset.height,
        aspectLabel: preset.aspectLabel,
        preset,
      };
    }
  }

  const fallbackPreset = resolveSocialExportPresetForFormat(format, socialExportPreset);
  if (format === 'insta-portrait') {
    return {
      width: 1080,
      height: 1350,
      aspectLabel: '4:5',
      preset: fallbackPreset,
    };
  }
  if (format === 'whatsapp-wide' && socialExportPreset !== 'linkedin') {
    return {
      width: 1200,
      height: 675,
      aspectLabel: '16:9',
      preset: fallbackPreset,
    };
  }
  return {
    width: fallbackPreset.width,
    height: fallbackPreset.height,
    aspectLabel: fallbackPreset.aspectLabel,
    preset: fallbackPreset,
  };
}

/**
 * Computes the effective photo framing adjustment for a target social export preset.
 * When autoCropEnabled is true and the user has not manually adjusted zoom/pan,
 * applies the preset's safe-area calibrated framing automatically.
 * Manual user zoom/pan edits are always preserved.
 */
export function computeAutoCropAdjustment(
  preset: SocialExportPresetSpec,
  currentAdj: PhotoFrameAdjustment,
  autoCropEnabled = true
): PhotoFrameAdjustment {
  if (!autoCropEnabled) {
    return currentAdj;
  }
  const hasManualOverride =
    Math.abs((currentAdj.zoom ?? 1) - 1) > 0.005 ||
    Math.abs(currentAdj.offsetX ?? 0) > 0.005 ||
    Math.abs(currentAdj.offsetY ?? 0) > 0.005;

  if (hasManualOverride) {
    return currentAdj;
  }

  return {
    zoom: preset.autoCrop.zoom,
    offsetX: preset.autoCrop.offsetX,
    offsetY: preset.autoCrop.offsetY,
  };
}

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ComputedSafeZoneGeometry {
  safeRect: PixelRect;
  dangerZones: Array<PixelRect & { id: string; label: string; tone: SocialSafeZoneDangerRegion['tone'] }>;
  innerGuides: Array<PixelRect & { id: string; label: string }>;
}

/**
 * Pure, pixel-exact safe-zone geometry calculator for any canvas width × height.
 */
export function computeSafeZoneGeometry(
  width: number,
  height: number,
  preset: SocialExportPresetSpec
): ComputedSafeZoneGeometry {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const { topPct, bottomPct, leftPct, rightPct, dangerRegions, innerGuides } = preset.safeZones;

  const sx = Math.round(safeW * leftPct);
  const sy = Math.round(safeH * topPct);
  const sr = Math.round(safeW * (1 - rightPct));
  const sb = Math.round(safeH * (1 - bottomPct));

  return {
    safeRect: {
      x: sx,
      y: sy,
      w: Math.max(1, sr - sx),
      h: Math.max(1, sb - sy),
    },
    dangerZones: dangerRegions.map((region) => ({
      id: region.id,
      label: region.label,
      tone: region.tone,
      x: Math.round(safeW * region.xPct),
      y: Math.round(safeH * region.yPct),
      w: Math.round(safeW * region.wPct),
      h: Math.round(safeH * region.hPct),
    })),
    innerGuides: (innerGuides || []).map((guide) => ({
      id: guide.id,
      label: guide.label,
      x: Math.round(safeW * guide.xPct),
      y: Math.round(safeH * guide.yPct),
      w: Math.round(safeW * guide.wPct),
      h: Math.round(safeH * guide.hPct),
    })),
  };
}

function drawOverlayPillLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fontSize: number,
  bgColor: string,
  textColor: string,
  borderColor: string,
  maxWidth: number
): void {
  ctx.save();
  ctx.font = `700 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  const padX = Math.round(fontSize * 0.7);
  const padY = Math.round(fontSize * 0.36);
  const measured = Math.min(maxWidth - padX * 2, ctx.measureText(text).width);
  const boxW = Math.max(40, measured + padX * 2);
  const boxH = fontSize + padY * 2;
  const rx = cx - boxW / 2;
  const ry = cy - boxH / 2;
  const r = Math.min(8, boxH / 2);

  ctx.beginPath();
  ctx.moveTo(rx + r, ry);
  ctx.lineTo(rx + boxW - r, ry);
  ctx.quadraticCurveTo(rx + boxW, ry, rx + boxW, ry + r);
  ctx.lineTo(rx + boxW, ry + boxH - r);
  ctx.quadraticCurveTo(rx + boxW, ry + boxH, rx + boxW - r, ry + boxH);
  ctx.lineTo(rx + r, ry + boxH);
  ctx.quadraticCurveTo(rx, ry + boxH, rx, ry + boxH - r);
  ctx.lineTo(rx, ry + r);
  ctx.quadraticCurveTo(rx, ry, rx + r, ry);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.08));
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5, boxW - padX * 1.4);
  ctx.restore();
}

/**
 * Renders preview-only social platform caption & UI safe-zone guides over the canvas.
 * Never call this during final PNG or video export.
 */
export function drawSocialSafeZoneOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  preset: SocialExportPresetSpec
): void {
  const geom = computeSafeZoneGeometry(width, height, preset);
  const baseUnit = Math.min(width, height);
  const s = (n: number) => Math.max(1, Math.round((n * baseUnit) / 1080));

  ctx.save();

  // 1. Tinted danger/obstruction zones with subtle diagonal hatch
  for (const zone of geom.dangerZones) {
    const fillStyle =
      zone.tone === 'caption'
        ? 'rgba(244, 63, 94, 0.24)'
        : zone.tone === 'danger'
          ? 'rgba(245, 158, 11, 0.24)'
          : 'rgba(15, 23, 42, 0.34)';
    const stripeStyle =
      zone.tone === 'caption'
        ? 'rgba(251, 113, 133, 0.22)'
        : zone.tone === 'danger'
          ? 'rgba(251, 191, 36, 0.22)'
          : 'rgba(148, 163, 184, 0.18)';

    ctx.save();
    ctx.beginPath();
    ctx.rect(zone.x, zone.y, zone.w, zone.h);
    ctx.clip();
    ctx.fillStyle = fillStyle;
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);

    // Subtle diagonal hatch lines
    const step = Math.max(14, s(28));
    ctx.strokeStyle = stripeStyle;
    ctx.lineWidth = Math.max(1, s(2));
    ctx.beginPath();
    for (let offset = -zone.h; offset < zone.w + zone.h; offset += step) {
      ctx.moveTo(zone.x + offset, zone.y);
      ctx.lineTo(zone.x + offset - zone.h, zone.y + zone.h);
    }
    ctx.stroke();
    ctx.restore();

    // Label for horizontal bands or vertical action rail
    const isNarrowVerticalRail = zone.w < width * 0.28 && zone.h > zone.w * 1.4;
    if (isNarrowVerticalRail) {
      ctx.save();
      ctx.translate(zone.x + zone.w / 2, zone.y + zone.h / 2);
      ctx.rotate(-Math.PI / 2);
      drawOverlayPillLabel(
        ctx,
        zone.label,
        0,
        0,
        Math.max(11, s(19)),
        'rgba(15, 23, 42, 0.88)',
        '#fde68a',
        'rgba(251, 191, 36, 0.65)',
        zone.h - s(24)
      );
      ctx.restore();
    } else {
      const badgeColor =
        zone.tone === 'caption'
          ? '#fecdd3'
          : zone.tone === 'danger'
            ? '#fde68a'
            : '#e2e8f0';
      const borderColor =
        zone.tone === 'caption'
          ? 'rgba(251, 113, 133, 0.72)'
          : zone.tone === 'danger'
            ? 'rgba(251, 191, 36, 0.72)'
            : 'rgba(148, 163, 184, 0.55)';
      drawOverlayPillLabel(
        ctx,
        zone.label,
        zone.x + zone.w / 2,
        zone.y + zone.h / 2,
        Math.max(11, s(21)),
        'rgba(15, 23, 42, 0.86)',
        badgeColor,
        borderColor,
        zone.w - s(28)
      );
    }
  }

  // 2. Optional inner crop guides (e.g. Instagram 3:4 profile grid or LinkedIn mobile crop)
  for (const guide of geom.innerGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.lineWidth = Math.max(1.5, s(2.5));
    ctx.setLineDash([s(10), s(8)]);
    ctx.strokeRect(guide.x, guide.y, guide.w, guide.h);
    ctx.setLineDash([]);
    drawOverlayPillLabel(
      ctx,
      guide.label,
      guide.x + guide.w / 2,
      guide.y + s(24),
      Math.max(10, s(18)),
      'rgba(15, 23, 42, 0.84)',
      '#fef08a',
      'rgba(250, 204, 21, 0.65)',
      guide.w - s(24)
    );
    ctx.restore();
  }

  // 3. Main Safe-Zone dashed border + crisp corner brackets
  const { safeRect } = geom;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
  ctx.lineWidth = Math.max(2, s(3));
  ctx.setLineDash([s(14), s(10)]);
  ctx.strokeRect(safeRect.x, safeRect.y, safeRect.w, safeRect.h);
  ctx.setLineDash([]);

  // Corner L-brackets for visual precision
  const bracket = Math.max(14, s(28));
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = Math.max(2.5, s(4.5));
  ctx.lineCap = 'square';
  const corners: Array<[number, number, number, number]> = [
    [safeRect.x, safeRect.y, 1, 1],
    [safeRect.x + safeRect.w, safeRect.y, -1, 1],
    [safeRect.x, safeRect.y + safeRect.h, 1, -1],
    [safeRect.x + safeRect.w, safeRect.y + safeRect.h, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * bracket, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * bracket);
    ctx.stroke();
  }

  // Safe area badge pinned top-left inside safe box (avoid colliding with inner guide top label)
  const labelY = geom.innerGuides.length > 0 ? safeRect.y + safeRect.h - s(28) : safeRect.y + s(28);
  drawOverlayPillLabel(
    ctx,
    `${preset.safeZones.safeLabel} · ${preset.width}×${preset.height}`,
    safeRect.x + safeRect.w / 2,
    labelY,
    Math.max(11, s(20)),
    'rgba(2, 132, 199, 0.90)',
    '#f0f9ff',
    'rgba(125, 211, 252, 0.85)',
    safeRect.w - s(24)
  );

  ctx.restore();
}

export function buildSocialExportFilename(
  truck: { titulo?: string; modelo?: string; ano_modelo?: number; id?: string },
  preset: SocialExportPresetSpec,
  extension: 'png' | 'mp4' | 'webm'
): string {
  const baseTitle = (truck.titulo || truck.modelo || 'veiculo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const year = truck.ano_modelo ? String(truck.ano_modelo) : '';
  const alreadyHasYear = Boolean(year && baseTitle.includes(year));
  const suffix = year && !alreadyHasYear ? `-${year}` : '';
  return `arte-${preset.id}-${baseTitle || truck.id || 'caminhao'}${suffix}.${extension}`;
}
