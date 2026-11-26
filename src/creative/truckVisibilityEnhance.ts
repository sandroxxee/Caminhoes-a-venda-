import { FONT_DISPLAY_HEAVY } from '../utils/canvasThemePrimitives';

export type TruckVisibilityMode = 'equilibrado' | 'foco-caminhao' | 'impacto-oferta';

export type PhotoEnhancementPreset = 'natural' | 'showroom' | 'vibrante' | 'hdr-pesado';

export type AttentionBadgeId =
  | 'none'
  | 'oportunidade'
  | 'baixou-preco'
  | 'abaixo-fipe'
  | 'unico-dono'
  | 'pronta-entrega'
  | 'aceita-troca';

export interface TruckVisibilityModeSpec {
  id: TruckVisibilityMode;
  label: string;
  shortDesc: string;
  headerScale: number;
  overlayScale: number;
  vignetteAlpha: number;
  spotlightStrength: number;
}

export interface PhotoEnhancementSpec {
  id: PhotoEnhancementPreset;
  label: string;
  shortDesc: string;
  filterCss: string;
}

export interface AttentionBadgeSpec {
  id: AttentionBadgeId;
  label: string;
  ribbonText: string;
  bgStart: string;
  bgEnd: string;
  textColor: string;
  borderColor: string;
}

export const TRUCK_VISIBILITY_MODES: readonly TruckVisibilityModeSpec[] = [
  {
    id: 'equilibrado',
    label: 'Equilibrado',
    shortDesc: 'Padrão VW 17250 clássico',
    headerScale: 1.0,
    overlayScale: 1.0,
    vignetteAlpha: 0.14,
    spotlightStrength: 0,
  },
  {
    id: 'foco-caminhao',
    label: 'Foco Caminhão',
    shortDesc: 'Mais espaço limpo para o veículo',
    headerScale: 0.86,
    overlayScale: 0.84,
    vignetteAlpha: 0.04,
    spotlightStrength: 0.06,
  },
  {
    id: 'impacto-oferta',
    label: 'Chamar Atenção',
    shortDesc: 'Alto contraste para parar o feed',
    headerScale: 0.96,
    overlayScale: 1.0,
    vignetteAlpha: 0.18,
    spotlightStrength: 0.16,
  },
] as const;

export const PHOTO_ENHANCEMENT_PRESETS: readonly PhotoEnhancementSpec[] = [
  {
    id: 'natural',
    label: 'Original',
    shortDesc: 'Sem alteração na foto',
    filterCss: 'none',
  },
  {
    id: 'showroom',
    label: 'Showroom',
    shortDesc: 'Mais nitidez e brilho natural',
    filterCss: 'brightness(1.04) contrast(1.08) saturate(1.13)',
  },
  {
    id: 'vibrante',
    label: 'Vibrante',
    shortDesc: 'Cores vivas para redes sociais',
    filterCss: 'brightness(1.06) contrast(1.12) saturate(1.24)',
  },
  {
    id: 'hdr-pesado',
    label: 'HDR Pesado',
    shortDesc: 'Destaca cabine, grade e cromados',
    filterCss: 'brightness(1.02) contrast(1.18) saturate(1.16)',
  },
] as const;

export const ATTENTION_BADGE_PRESETS: readonly AttentionBadgeSpec[] = [
  {
    id: 'none',
    label: 'Sem selo',
    ribbonText: '',
    bgStart: '#1e293b',
    bgEnd: '#0f172a',
    textColor: '#ffffff',
    borderColor: '#94a3b8',
  },
  {
    id: 'oportunidade',
    label: 'Oportunidade',
    ribbonText: 'OPORTUNIDADE',
    bgStart: '#fef08a',
    bgEnd: '#eab308',
    textColor: '#04122d',
    borderColor: '#ffffff',
  },
  {
    id: 'baixou-preco',
    label: 'Baixou Preço',
    ribbonText: 'BAIXOU O PREÇO',
    bgStart: '#ef4444',
    bgEnd: '#b91c1c',
    textColor: '#ffffff',
    borderColor: '#fde047',
  },
  {
    id: 'abaixo-fipe',
    label: 'Abaixo FIPE',
    ribbonText: 'ABAIXO DA FIPE',
    bgStart: '#22c55e',
    bgEnd: '#15803d',
    textColor: '#ffffff',
    borderColor: '#fef08a',
  },
  {
    id: 'unico-dono',
    label: 'Único Dono',
    ribbonText: 'ÚNICO DONO',
    bgStart: '#2563eb',
    bgEnd: '#1d4ed8',
    textColor: '#ffffff',
    borderColor: '#fde047',
  },
  {
    id: 'pronta-entrega',
    label: 'Pronta Entrega',
    ribbonText: 'PRONTA ENTREGA',
    bgStart: '#10b981',
    bgEnd: '#047857',
    textColor: '#ffffff',
    borderColor: '#ffffff',
  },
  {
    id: 'aceita-troca',
    label: 'Aceita Troca',
    ribbonText: 'ACEITA TROCA',
    bgStart: '#f59e0b',
    bgEnd: '#d97706',
    textColor: '#04122d',
    borderColor: '#fef08a',
  },
] as const;

export function getTruckVisibilityModeSpec(mode?: TruckVisibilityMode): TruckVisibilityModeSpec {
  return (
    TRUCK_VISIBILITY_MODES.find((m) => m.id === mode) || TRUCK_VISIBILITY_MODES[0]
  );
}

export function computeTruckPhotoFilterCss(preset?: PhotoEnhancementPreset): string {
  const spec = PHOTO_ENHANCEMENT_PRESETS.find((p) => p.id === preset);
  return spec ? spec.filterCss : PHOTO_ENHANCEMENT_PRESETS[0].filterCss;
}

export function getAttentionBadgeSpec(badgeId?: AttentionBadgeId): AttentionBadgeSpec {
  return (
    ATTENTION_BADGE_PRESETS.find((b) => b.id === badgeId) || ATTENTION_BADGE_PRESETS[0]
  );
}

export interface PhotoFrameAdjustment {
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export const DEFAULT_PHOTO_FRAME_ADJUSTMENT: PhotoFrameAdjustment = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
};

export const PHOTO_ZOOM_MIN = 0.65;
export const PHOTO_ZOOM_MAX = 2.2;
export const PHOTO_OFFSET_LIMIT = 0.45;

export function clampPhotoZoom(zoom?: number): number {
  if (typeof zoom !== 'number' || !Number.isFinite(zoom)) return 1;
  return Math.max(PHOTO_ZOOM_MIN, Math.min(PHOTO_ZOOM_MAX, Number(zoom.toFixed(2))));
}

export function clampPhotoOffset(offset?: number): number {
  if (typeof offset !== 'number' || !Number.isFinite(offset)) return 0;
  return Math.max(-PHOTO_OFFSET_LIMIT, Math.min(PHOTO_OFFSET_LIMIT, Number(offset.toFixed(3))));
}

export function sanitizePhotoAdjustment(
  adj?: Partial<PhotoFrameAdjustment> | null
): PhotoFrameAdjustment {
  return {
    zoom: clampPhotoZoom(adj?.zoom),
    offsetX: clampPhotoOffset(adj?.offsetX),
    offsetY: clampPhotoOffset(adj?.offsetY),
  };
}

export function isCustomPhotoAdjustment(
  adj?: Partial<PhotoFrameAdjustment> | null
): boolean {
  if (!adj) return false;
  const safe = sanitizePhotoAdjustment(adj);
  return (
    Math.abs(safe.zoom - 1) > 0.005 ||
    Math.abs(safe.offsetX) > 0.005 ||
    Math.abs(safe.offsetY) > 0.005
  );
}

const FONT_DISPLAY = FONT_DISPLAY_HEAVY;

/**
 * Draws a crisp, high-conversion slanted attention ribbon in the top-right photo corner
 * (positioned to stay clear of the left kicker badge and lower-left title block).
 */
export function drawAttentionRibbonBadge(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  badgeId: AttentionBadgeId | undefined,
  topY: number
): void {
  const spec = getAttentionBadgeSpec(badgeId);
  if (spec.id === 'none' || !spec.ribbonText) return;

  const isVertical = height > width * 1.45;
  const isPortrait = height > width * 1.08 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const badgeH = isVertical ? s(58) : isPortrait ? s(48) : s(42);
  const fontSize = Math.round(badgeH * 0.44);
  const slant = Math.round(badgeH * 0.32);
  const padX = Math.round(badgeH * 0.42);

  ctx.save();
  ctx.font = `italic 900 ${fontSize}px ${FONT_DISPLAY}`;
  const textW = ctx.measureText(spec.ribbonText).width;
  const badgeW = Math.min(width * 0.48, textW + padX * 2 + slant);
  const rightMargin = s(22);
  const bx = width - rightMargin - badgeW;
  const by = Math.max(s(18), topY);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = s(16);
  ctx.shadowOffsetY = s(5);

  const grad = ctx.createLinearGradient(bx, by, bx + badgeW, by + badgeH);
  grad.addColorStop(0, spec.bgStart);
  grad.addColorStop(1, spec.bgEnd);

  ctx.beginPath();
  ctx.moveTo(bx + slant, by);
  ctx.lineTo(bx + badgeW, by);
  ctx.lineTo(bx + badgeW, by + badgeH);
  ctx.lineTo(bx, by + badgeH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = spec.borderColor;
  ctx.lineWidth = Math.max(1.8, s(2.5));
  ctx.stroke();

  // Subtle top specular highlight
  const shine = ctx.createLinearGradient(bx + slant, by, bx + badgeW, by);
  shine.addColorStop(0, 'rgba(255,255,255,0)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  shine.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shine;
  ctx.fillRect(bx + slant + s(4), by + s(1), Math.max(8, badgeW - slant - s(8)), Math.max(2, s(3)));

  ctx.fillStyle = spec.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fitted = fontSize;
  const maxTextW = badgeW - slant - padX * 0.9;
  while (fitted > s(13) && ctx.measureText(spec.ribbonText).width > maxTextW) {
    fitted -= 1;
    ctx.font = `italic 900 ${fitted}px ${FONT_DISPLAY}`;
  }
  ctx.fillText(spec.ribbonText, bx + slant * 0.45 + (badgeW - slant * 0.45) / 2, by + badgeH / 2 + s(1));
  ctx.restore();
}
