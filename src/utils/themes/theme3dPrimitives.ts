import type {
  CreativeAnimationFrameState,
  CreativeRenderAssets,
  CreativeStudioConfig,
  ReelsTextAnimId,
} from '../socialCreativeStudio';
import type { TruckSpecIconKind } from '../truckSpecIcons';
import { drawSmartCenteredPhoto } from '../smartPhotoFraming';
import {
  FONT_BODY,
  FONT_DISPLAY_HEAVY,
  FONT_MONO as PRIMITIVE_FONT_MONO,
  computeProportionalColWidths as primitiveProportionalCols,
  fitTextSize as primitiveFitTextSize,
  fitTextWithEllipsis,
  wrapBalancedTwoLines,
} from '../canvasThemePrimitives';
import { getAttentionBadgeSpec } from '../../creative/truckVisibilityEnhance';

export interface ThemeSharedHelpers {
  dedupeSpecs: (
    specItems: readonly string[],
    headlineParts: {
      brandLine: string;
      modelHighlight: string;
      tractionSuffix: string;
      yearLine: string;
    }
  ) => string[];
  splitHeadline: (
    headline: string,
    specItems: string[]
  ) => {
    brandLine: string;
    modelHighlight: string;
    tractionSuffix: string;
    yearLine: string;
  };
  splitWordmark: (brandName: string) => { line1: string; line2: string };
  splitPrice: (priceText: string) => { prefix: string; amount: string };
  parseSpec: (raw: string) => {
    icon: TruckSpecIconKind;
    label?: string;
    value: string;
  };
  drawAnimatedStage: (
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
  ) => void;
  drawStickerLogo: (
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
  ) => void;
  drawSpecIcon: (
    ctx: CanvasRenderingContext2D,
    kind: TruckSpecIconKind,
    cx: number,
    cy: number,
    size: number,
    color: string,
    innerBg?: string
  ) => void;
  drawSheen: (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    sweepPhase: number,
    opacity?: number,
    tint?: string
  ) => void;
  drawFlares: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    progress: number,
    accentHex: string,
    photoTopY: number,
    photoH: number
  ) => void;
  drawPhotoCounter: (
    ctx: CanvasRenderingContext2D,
    rightX: number,
    topY: number,
    s: (n: number) => number,
    label: string,
    accent: string,
    fontDisplay: string
  ) => void;
  drawReelsGuides: (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    s: (n: number) => number,
    accent: string,
    anim?: CreativeAnimationFrameState
  ) => void;
  getContrastColor: (hex: string) => string;
  getPhotoAdj?: (index: number) => {
    zoom: number;
    offsetX: number;
    offsetY: number;
    filterCss?: string;
  };
}

export const FONT_DISPLAY = FONT_DISPLAY_HEAVY;
export const FONT_UI = FONT_BODY;
export const FONT_MONO = PRIMITIVE_FONT_MONO;

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  adj?: { zoom: number; offsetX: number; offsetY: number; filterCss?: string }
): void {
  drawSmartCenteredPhoto(ctx, img, dx, dy, dw, dh, {
    role: 'thumbnail',
    zoom: adj?.zoom ?? 1,
    nudgeX: adj?.offsetX ?? 0,
    nudgeY: adj?.offsetY ?? 0,
    filterCss: adj?.filterCss,
  });
}

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export function fitTextSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: string | number = 900,
  italic = false,
  fontFamily = FONT_DISPLAY
): number {
  return primitiveFitTextSize(ctx, text, maxWidth, startSize, minSize, weight, italic, fontFamily);
}

export function drawCrispShadowText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  shadowBlur = 6,
  shadowOffsetY = 2,
  shadowAlpha = 0.55
): void {
  ctx.save();
  ctx.shadowColor = `rgba(0, 0, 0, ${shadowAlpha})`;
  ctx.shadowBlur = shadowBlur;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = shadowOffsetY;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function wrapLines(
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
      if (lines.length >= maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? rest : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

export function wrapTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  return wrapBalancedTwoLines(ctx, text, maxWidth);
}

export function computeProportionalColWidths(
  totalWidth: number,
  items: readonly string[]
): number[] {
  return primitiveProportionalCols(totalWidth, items, 8, 22);
}

const SPEC_CATEGORY_LABELS: Record<TruckSpecIconKind, string> = {
  tractor: 'Modelo',
  chassis: 'Estrutura',
  box: 'Carroceria',
  sider: 'Implemento',
  reefer: 'Baú',
  flatbed: 'Carroceria',
  tipper: 'Caçamba',
  tank: 'Tanque',
  ramp: 'Plataforma',
  crane: 'Munck',
  fuel: 'Combustível',
  calendar: 'Ano',
  gear: 'Tração',
  speed: 'Quilometragem',
  location: 'Localização',
  engine: 'Motor',
  axle: 'Câmbio',
  check: 'Destaque',
};

export function formatSpecDisplay(
  raw: string,
  helpers: ThemeSharedHelpers
): {
  icon: TruckSpecIconKind;
  primary: string;
  secondary?: string;
  label: string;
  value: string;
  categoryLabel: string;
} {
  const parsed = helpers.parseSpec(raw);
  if (parsed.icon === 'location') {
    if (parsed.label && parsed.value) {
      const fullLoc = `${parsed.label}/${parsed.value}`;
      return {
        icon: 'location',
        primary: parsed.label,
        secondary: parsed.value,
        label: 'Localização',
        value: fullLoc,
        categoryLabel: 'Localização',
      };
    }
    const cleanLoc = (parsed.value || '').replace(/^\s*[/,]\s*/, '').trim() || 'Brasil';
    return {
      icon: 'location',
      primary: cleanLoc,
      label: 'Localização',
      value: cleanLoc,
      categoryLabel: 'Localização',
    };
  }

  if (parsed.icon === 'speed') {
    const val = (parsed.value || '').trim();
    const withKm = /\bkm\b/i.test(val) || /consulta/i.test(val) ? val : `${val} km`;
    return {
      icon: 'speed',
      primary: withKm,
      secondary: 'KM',
      label: 'Quilometragem',
      value: withKm,
      categoryLabel: 'Quilometragem',
    };
  }

  const baseLabel = parsed.label || SPEC_CATEGORY_LABELS[parsed.icon] || 'Detalhe';
  const resolvedLabel =
    baseLabel.toLowerCase() === parsed.value.toLowerCase()
      ? parsed.icon === 'fuel'
        ? 'Combustível'
        : parsed.icon === 'tractor'
          ? 'Modelo'
          : 'Implemento'
      : baseLabel;

  return {
    icon: parsed.icon,
    primary: parsed.value,
    secondary: parsed.label,
    label: resolvedLabel,
    value: parsed.value,
    categoryLabel: resolvedLabel,
  };
}

export function drawWhatsAppIconMini(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color = '#ffffff'
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.17);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.84, Math.PI * 0.82, Math.PI * 2.58, false);
  ctx.lineTo(-r * 0.86, r * 0.84);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.34);
  ctx.quadraticCurveTo(-r * 0.42, -r * 0.02, -r * 0.08, r * 0.26);
  ctx.quadraticCurveTo(r * 0.14, r * 0.42, r * 0.36, r * 0.32);
  ctx.lineTo(r * 0.44, r * 0.16);
  ctx.lineTo(r * 0.24, r * 0.06);
  ctx.lineTo(r * 0.14, r * 0.16);
  ctx.quadraticCurveTo(0, r * 0.1, -r * 0.14, -r * 0.12);
  ctx.lineTo(-r * 0.04, -r * 0.24);
  ctx.lineTo(-r * 0.18, -r * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawQrFrame(
  ctx: CanvasRenderingContext2D,
  qrImage: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  radius: number,
  borderColor: string,
  borderWidth: number
): void {
  const pad = Math.max(5, Math.round(size * 0.075));
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImage, x + pad, y + pad, size - pad * 2, size - pad * 2);
  ctx.restore();

  if (borderWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, radius);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
    ctx.restore();
  }
}

export function drawQrBox(
  ctx: CanvasRenderingContext2D,
  qrImage: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  radius: number,
  borderColor: string,
  borderWidth: number
): void {
  const pad = Math.max(5, Math.round(size * 0.08));
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrImage, x + pad, y + pad, size - pad * 2, size - pad * 2);
  ctx.restore();

  if (borderWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, radius);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Unified official 3D logo lockup shared across all 10 visual identities.
 * Uses user custom store logo if uploaded, otherwise draws the crisp official
 * Caminhões à Venda 3D sticker emblem without clipping.
 */
export function drawUnifiedBrandLogo(
  ctx: CanvasRenderingContext2D,
  assets: CreativeRenderAssets,
  x: number,
  y: number,
  size: number,
  accent: string,
  isLightSurface: boolean,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState
): void {
  if (assets.logo) {
    ctx.save();
    ctx.shadowColor = isLightSurface ? 'rgba(15, 23, 42, 0.18)' : 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = Math.max(6, Math.round(size * 0.14));
    ctx.shadowOffsetY = Math.max(2, Math.round(size * 0.05));
    drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.2));
    ctx.fillStyle = isLightSurface ? '#ffffff' : '#0b1426';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.2));
    ctx.clip();
    drawCover(ctx, assets.logo, x, y, size, size);
    ctx.restore();

    drawRoundedRect(ctx, x, y, size, size, Math.round(size * 0.2));
    ctx.strokeStyle = isLightSurface ? 'rgba(15, 23, 42, 0.22)' : `${accent}99`;
    ctx.lineWidth = Math.max(1.6, size * 0.03);
    ctx.stroke();
    return;
  }

  if (assets.defaultBrandLogo) {
    helpers.drawStickerLogo(
      ctx,
      assets.defaultBrandLogo,
      x - size * 0.08,
      y - size * 0.08,
      size * 1.16,
      {
        isLightSurface,
        accentColor: accent,
        animProgress: anim?.progress,
        enableMotion: Boolean(anim?.showReflections),
      }
    );
    return;
  }

  draw3dGlossyPill(
    ctx,
    x,
    y,
    size,
    size,
    Math.round(size * 0.22),
    accent,
    accent,
    '#0f172a',
    'rgba(255,255,255,0.45)',
    2,
    helpers,
    anim,
    0.35
  );
  ctx.fillStyle = helpers.getContrastColor(accent);
  ctx.font = `900 ${Math.round(size * 0.42)}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CV', x + size / 2, y + size / 2 + 1);
  ctx.textAlign = 'left';
}

/**
 * Tactile 3D sculpted capsule/button with underside extrude depth,
 * tri-stop metallic/glossy gradient, upper glass sheen, and crisp bevel stroke.
 */
export function draw3dGlossyPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  topColor: string,
  midColor: string,
  botColor: string,
  borderColor: string,
  borderWidth: number,
  helpers: ThemeSharedHelpers,
  anim?: CreativeAnimationFrameState,
  shadowAlpha = 0.38
): void {
  const extrudeY = Math.max(2, Math.round(h * 0.06));
  ctx.save();
  ctx.shadowColor = `rgba(0, 0, 0, ${shadowAlpha})`;
  ctx.shadowBlur = Math.max(8, Math.round(h * 0.3));
  ctx.shadowOffsetY = Math.max(4, Math.round(h * 0.12));
  drawRoundedRect(ctx, x, y + extrudeY, w, h, radius);
  ctx.fillStyle = botColor;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, topColor);
  grad.addColorStop(0.52, midColor);
  grad.addColorStop(1, botColor);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  const shine = ctx.createLinearGradient(x, y, x, y + h * 0.52);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
  ctx.fillStyle = shine;
  ctx.fillRect(x, y, w, h * 0.5);

  if (anim?.showReflections) {
    helpers.drawSheen(ctx, x, y, w, h, anim.progress * 3.1, 0.38, '255, 255, 255');
  }
  ctx.restore();

  if (borderWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, radius);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderWidth;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Elevated 3D sculpted container with drop shadow, surface gradient,
 * top specular bevel edge, and metallic rim border.
 */
export function draw3dPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  options: {
    topFill: string;
    botFill: string;
    borderColor: string;
    borderWidth?: number;
    topSpecular?: string;
    shadowColor?: string;
    shadowBlur?: number;
    shadowOffsetY?: number;
  }
): void {
  ctx.save();
  ctx.shadowColor = options.shadowColor || 'rgba(0, 0, 0, 0.36)';
  ctx.shadowBlur = options.shadowBlur ?? Math.max(8, Math.round(h * 0.16));
  ctx.shadowOffsetY = options.shadowOffsetY ?? Math.max(3, Math.round(h * 0.06));
  drawRoundedRect(ctx, x, y, w, h, radius);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, options.topFill);
  grad.addColorStop(1, options.botFill);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.fillStyle = options.topSpecular || 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(x, y, w, Math.max(1.5, Math.round(h * 0.025)));
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = options.borderColor;
  ctx.lineWidth = options.borderWidth ?? 1.5;
  ctx.stroke();
  ctx.restore();
}

export function drawReelsSceneFloatingCaption(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: (n: number) => number,
  caption: string,
  accent: string,
  anim: CreativeAnimationFrameState,
  helpers: ThemeSharedHelpers
): void {
  const mode: ReelsTextAnimId = anim.textAnim || 'dinamico';
  const slideIn = mode === 'fixo' ? 1 : easeOutCubic(Math.min(1, anim.slideProgress / 0.18));
  const dy = (1 - slideIn) * s(18);
  ctx.save();
  ctx.globalAlpha = slideIn;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = s(14);
  ctx.shadowOffsetY = s(4);
  drawRoundedRect(ctx, x, y + dy, w, h, s(14));
  ctx.fillStyle = 'rgba(5, 11, 24, 0.9)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = slideIn;
  drawRoundedRect(ctx, x, y + dy, w, h, s(14));
  if (anim.showReflections) {
    ctx.save();
    ctx.clip();
    helpers.drawSheen(ctx, x, y + dy, w, h, anim.slideProgress * 1.5, 0.28, '255, 255, 255');
    ctx.restore();
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(1.8, s(2.4));
  ctx.stroke();

  const fitCap = fitTextWithEllipsis(ctx, caption, Math.max(s(60), w - s(38)), s(22), s(13), 800, false, FONT_UI);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${fitCap.fontSize}px ${FONT_UI}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(fitCap.text, x + s(20), y + dy + h / 2);
  ctx.restore();
}

export function drawInlineReelsSceneBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: (n: number) => number,
  accent: string,
  isLight: boolean,
  anim: CreativeAnimationFrameState
): void {
  const mode: ReelsTextAnimId = anim.textAnim || 'dinamico';
  const fade = mode === 'fixo' ? 1 : easeOutCubic(Math.min(1, anim.slideProgress / 0.18));
  ctx.save();
  ctx.globalAlpha = fade;
  draw3dPanel(ctx, x, y, w, h, h / 2, {
    topFill: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.11)',
    botFill: isLight ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.04)',
    borderColor: `${accent}88`,
    borderWidth: s(1.5),
    shadowBlur: s(8),
    shadowOffsetY: s(2),
  });

  let rightEdge = x + w - s(10);
  if (anim.photoCounterLabel) {
    const cf = Math.max(10, Math.round(h * 0.44));
    ctx.font = `800 ${cf}px ${FONT_MONO}`;
    const cw = ctx.measureText(anim.photoCounterLabel).width + s(18);
    drawRoundedRect(ctx, rightEdge - cw, y + s(4), cw, h - s(8), (h - s(8)) / 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = isLight ? '#ffffff' : '#061124';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(anim.photoCounterLabel, rightEdge - cw / 2, y + h / 2 + s(0.5));
    ctx.textAlign = 'left';
    rightEdge -= cw + s(10);
  }

  if (anim.sceneCaption) {
    const fittedCaption = fitTextWithEllipsis(
      ctx,
      anim.sceneCaption,
      Math.max(80, rightEdge - x - s(24)),
      Math.round(h * 0.44),
      10,
      800,
      false,
      FONT_UI
    );
    ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
    ctx.font = `800 ${fittedCaption.fontSize}px ${FONT_UI}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(fittedCaption.text, x + s(16), y + h / 2 + s(0.5));
  }
  ctx.restore();
}

export function drawInlineAttentionTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  s: (n: number) => number,
  badgeId: CreativeStudioConfig['attentionBadge'],
  alignRight = false
): number {
  const badge = getAttentionBadgeSpec(badgeId);
  if (badge.id === 'none' || !badge.ribbonText) return 0;
  const bf = Math.max(10, Math.round(h * 0.44));
  ctx.save();
  ctx.font = `900 ${bf}px ${FONT_DISPLAY}`;
  const bw = ctx.measureText(badge.ribbonText).width + s(24);
  const bx = alignRight ? x - bw : x;
  ctx.shadowColor = 'rgba(0,0,0,0.38)';
  ctx.shadowBlur = s(8);
  ctx.shadowOffsetY = s(3);
  const grad = ctx.createLinearGradient(bx, y, bx, y + h);
  grad.addColorStop(0, badge.bgStart);
  grad.addColorStop(1, badge.bgEnd);
  drawRoundedRect(ctx, bx, y, bw, h, h / 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, bx, y, bw, h, h / 2);
  ctx.strokeStyle = badge.borderColor;
  ctx.lineWidth = s(1.4);
  ctx.stroke();
  ctx.fillStyle = badge.textColor;
  ctx.font = `900 ${bf}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.ribbonText, bx + bw / 2, y + h / 2 + s(0.5));
  ctx.restore();
  return bw;
}

export function drawCertifiedSealBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.shadowColor = 'rgba(245, 158, 11, 0.45)';
  ctx.shadowBlur = Math.round(radius * 0.45);
  ctx.shadowOffsetY = Math.round(radius * 0.08);

  const grad = ctx.createRadialGradient(cx - radius * 0.25, cy - radius * 0.25, radius * 0.1, cx, cy, radius);
  grad.addColorStop(0, '#fef9c3');
  grad.addColorStop(0.52, '#f59e0b');
  grad.addColorStop(1, '#92400e');

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = '#181004';
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = Math.max(1.2, radius * 0.05);
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(radius * 0.21)}px ${FONT_DISPLAY}`;
  ctx.fillText('GARANTIDO', cx, cy - radius * 0.44);
  ctx.font = `700 ${Math.round(radius * 0.18)}px ${FONT_DISPLAY}`;
  ctx.fillText('• REVISADO •', cx, cy - radius * 0.22);

  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(radius * 0.44)}px ${FONT_DISPLAY}`;
  ctx.fillText('150', cx, cy + radius * 0.1);

  ctx.fillStyle = '#fde047';
  ctx.font = `800 ${Math.round(radius * 0.2)}px ${FONT_DISPLAY}`;
  ctx.fillText('PONTOS ✓', cx, cy + radius * 0.46);
  ctx.restore();
}
