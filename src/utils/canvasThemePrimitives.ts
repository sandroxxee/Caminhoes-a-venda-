import type { TruckSpecIconKind } from './truckSpecIcons';

/**
 * Shared typography stacks calibrated to Google Fonts actually loaded in index.html:
 * - Outfit supports weights 500..900 AND italic 700/800/900 (ideal for heavy automotive display headlines & prices)
 * - Plus Jakarta Sans supports weights 400..800 + italic 700/800 (ideal for crisp UI labels, spec chips & trust bars)
 * - JetBrains Mono supports 600..800 (ideal for year/angle tags & counters)
 */
export const FONT_DISPLAY_HEAVY =
  '"Outfit", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
export const FONT_BODY =
  '"Plus Jakarta Sans", "Outfit", system-ui, -apple-system, sans-serif';
export const FONT_MONO =
  '"JetBrains Mono", "Outfit", ui-monospace, SFMono-Regular, monospace';

export type CanvasAspectCategory = 'vertical' | 'portrait' | 'square' | 'wide';

export function classifyCanvasAspect(width: number, height: number): CanvasAspectCategory {
  if (width > height * 1.25) return 'wide';
  if (height > width * 1.35) return 'vertical';
  if (height > width * 1.08) return 'portrait';
  return 'square';
}

export function normalizeSpecLabelForSlot(value: string, slotKind?: string): string {
  const clean = (value || '').trim();
  if (!clean) return '';
  if (slotKind && slotKind.toUpperCase() === 'ANO') {
    return clean.replace(/^ano\s+/i, '').trim() || clean;
  }
  return clean;
}

export function buildFontString(
  sizePx: number,
  weight: number | string = 800,
  family: string = FONT_BODY,
  italic = false
): string {
  const rounded = Math.max(8, Math.round(sizePx * 10) / 10);
  return italic ? `italic ${weight} ${rounded}px ${family}` : `${weight} ${rounded}px ${family}`;
}

/**
 * Shrinks font size cleanly until `text` fits inside `maxWidth` or reaches `minSize`.
 */
export function fitTextSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: string | number = 900,
  italic = false,
  fontFamily: string = FONT_DISPLAY_HEAVY
): number {
  const safeMaxW = Math.max(24, maxWidth);
  const floor = Math.max(8, Math.min(startSize, minSize));
  let fontSz = Math.max(floor, startSize);
  ctx.font = buildFontString(fontSz, weight, fontFamily, italic);
  while (fontSz > floor && ctx.measureText(text).width > safeMaxW) {
    fontSz = Math.max(floor, fontSz - 1.5);
    ctx.font = buildFontString(fontSz, weight, fontFamily, italic);
  }
  return fontSz;
}

/**
 * Truncates text gracefully at word boundaries if it still exceeds `maxWidth` at minimum font size.
 */
export function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: string | number = 800,
  italic = false,
  fontFamily: string = FONT_BODY
): { text: string; fontSize: number } {
  const clean = (text || '').trim();
  if (!clean) return { text: '', fontSize: minSize };
  const fontSize = fitTextSize(ctx, clean, maxWidth, startSize, minSize, weight, italic, fontFamily);
  ctx.font = buildFontString(fontSize, weight, fontFamily, italic);
  if (ctx.measureText(clean).width <= maxWidth) {
    return { text: clean, fontSize };
  }
  let trimmed = clean;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1).trimEnd();
  }
  return { text: `${trimmed}…`, fontSize };
}

/**
 * Splits a multi-word phrase cleanly across up to 2 balanced lines at word boundaries.
 */
export function wrapBalancedTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = (text || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 1 || ctx.measureText(clean).width <= maxWidth) {
    return words.length ? [clean] : [];
  }
  let bestSplit = 1;
  let bestScore = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const w1 = ctx.measureText(l1).width;
    const w2 = ctx.measureText(l2).width;
    const overflowPenalty = (w1 > maxWidth ? (w1 - maxWidth) * 3 : 0) + (w2 > maxWidth ? (w2 - maxWidth) * 3 : 0);
    const score = Math.abs(w1 - w2) + overflowPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

/**
 * Allocates horizontal column widths proportionally to label length so long city names
 * or implements never get clipped while short values like "Diesel" don't waste space.
 */
export function computeProportionalColWidths(
  totalWidth: number,
  items: readonly string[],
  minWeight = 8,
  maxWeight = 22
): number[] {
  if (items.length === 0) return [];
  const weights = items.map((str) => Math.max(minWeight, Math.min(maxWeight, (str || '').trim().length + 3)));
  const sum = weights.reduce((acc, w) => acc + w, 0) || 1;
  return weights.map((w) => (totalWidth * w) / sum);
}

/**
 * Pure non-overlapping horizontal slot solver for left-aligned items vs a right-aligned anchor.
 */
export function allocateHorizontalSlot(
  cursorX: number,
  rightReservedWidth: number,
  containerRightX: number,
  gap: number
): { availableWidth: number; fits: boolean } {
  const availableWidth = Math.max(0, containerRightX - rightReservedWidth - gap - cursorX);
  return {
    availableWidth,
    fits: availableWidth >= 32,
  };
}

/**
 * Computes pure vertical zone coordinates from top-to-bottom + bottom-up stack budgets,
 * guaranteeing that the hero photo stage gets the remaining middle band without any dock collisions.
 */
export function computeVerticalStageBudget(params: {
  height: number;
  headerBottomY: number;
  bottomSafe: number;
  dockHeights: number[];
  gap: number;
  minHeroHeight?: number;
}): {
  dockTopY: number;
  heroTopY: number;
  heroBottomY: number;
  heroHeight: number;
  rowYs: number[];
} {
  const { height, headerBottomY, bottomSafe, dockHeights, gap } = params;
  const minHeroH = params.minHeroHeight ?? 140;
  const nonZero = dockHeights.filter((h) => h > 0);
  const totalDockH =
    nonZero.reduce((sum, h) => sum + h, 0) + Math.max(0, nonZero.length - 1) * gap;
  const maxAllowedDock = Math.max(0, height - headerBottomY - bottomSafe - gap * 2 - minHeroH);
  const dockScale = totalDockH > maxAllowedDock && totalDockH > 0 ? maxAllowedDock / totalDockH : 1;

  const scaledHeights = dockHeights.map((h) => (h > 0 ? Math.round(h * dockScale) : 0));
  const rowYs: number[] = new Array(dockHeights.length).fill(0);
  let cursor = height - bottomSafe;
  for (let i = dockHeights.length - 1; i >= 0; i--) {
    const h = scaledHeights[i];
    if (h <= 0) {
      rowYs[i] = cursor;
      continue;
    }
    cursor -= h;
    rowYs[i] = cursor;
    cursor -= gap;
  }

  const firstNonZeroIdx = scaledHeights.findIndex((h) => h > 0);
  const dockTopY = firstNonZeroIdx >= 0 ? rowYs[firstNonZeroIdx] : height - bottomSafe;
  const heroTopY = headerBottomY + gap;
  const heroBottomY = Math.max(heroTopY + minHeroH, dockTopY - gap);
  return {
    dockTopY,
    heroTopY,
    heroBottomY,
    heroHeight: Math.max(1, heroBottomY - heroTopY),
    rowYs,
  };
}

export function drawRoundedRectPath(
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

export function resolveSpecIconLabel(kind: TruckSpecIconKind): string {
  const map: Record<TruckSpecIconKind, string> = {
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
  return map[kind] || 'Detalhe';
}
