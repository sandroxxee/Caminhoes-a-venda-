import { drawSmartCenteredPhoto } from '../smartPhotoFraming';
import {
  computeTruckPhotoFilterCss,
  sanitizePhotoAdjustment,
  drawAttentionRibbonBadge,
  type AttentionBadgeId,
  type PhotoEnhancementPreset,
  type PhotoFrameAdjustment,
  type TruckVisibilityMode,
} from '../../creative/truckVisibilityEnhance';
import {
  getPremiumTheme,
  computeMinimalistLayoutMetrics,
} from '../../creative/minimalistLayoutEngine';
import {
  drawUnifiedPhotoGradeAndReflections,
  type ResolvedUnifiedArtPipeline,
} from '../../creative/unifiedArtEngine';

export type MinimalistThemeId =
  | 'showroom-obsidian'
  | 'galeria-branca'
  | 'assinatura-grafite'
  | 'estudio-livre';

export type CreativeDraggableElementId =
  | 'photo'
  | 'hero3dText'
  | 'customText'
  | 'headerLogo'
  | 'headerTitle'
  | 'headerRightTagline'
  | 'yearBadge'
  | 'brandEmblem'
  | 'modelBar'
  | 'priceBlock'
  | 'whatsappBar'
  | 'qrCode'
  | 'balloon'
  | 'sticker'
  | 'footerBadges';

export interface CreativeElementTransform {
  dx: number;
  dy: number;
  scale: number;
}

export interface MinimalistHeadlineParts {
  brandLine: string;
  modelHighlight: string;
  tractionSuffix: string;
  yearLine: string;
}

export interface MinimalistAnimHooks {
  progress: number;
  slideIndex: number;
  slideCount: number;
  slideProgress: number;
  photoCounterLabel?: string;
  drawSafeZoneGuide?: boolean;
  renderAnimatedStage?: (rx: number, ry: number, rw: number, rh: number) => void;
  drawReelsGuides?: () => void;
}

export interface MinimalistPosterInput {
  theme: MinimalistThemeId;
  heroPhoto: HTMLImageElement | null;
  extraPhotos?: HTMLImageElement[];
  brandLogoImg?: HTMLImageElement | null;
  customLogoImg?: HTMLImageElement | null;
  customStickerImg?: HTMLImageElement | null;
  qrImage?: HTMLImageElement | null;
  brandName: string;
  headlineParts: MinimalistHeadlineParts;
  fullHeadline: string;
  specs: string[];
  priceText: string;
  badgeText?: string;
  whatsappText?: string;
  customOverlayText?: string;
  customFontFamily?: string;
  accentColor?: string;
  showPrice?: boolean;
  showBadge?: boolean;
  showWhatsapp?: boolean;
  showThumbnails?: boolean;
  showQrCode?: boolean;
  visibilityMode?: TruckVisibilityMode;
  photoEnhancement?: PhotoEnhancementPreset;
  attentionBadge?: AttentionBadgeId;
  heroAdjustment?: PhotoFrameAdjustment;
  heroAspectFillMode?: 'depth-3d-smart' | 'cover-crop' | 'contain-clean';
  extraPhotoAdjustments?: PhotoFrameAdjustment[];
  elementTransforms?: Partial<Record<CreativeDraggableElementId, CreativeElementTransform>>;
  selectedElementId?: CreativeDraggableElementId | null;
  stageCleanPhotoOnly?: boolean;
  photoFilterCssOverride?: string;
  unifiedPipeline?: ResolvedUnifiedArtPipeline;
  animHooks?: MinimalistAnimHooks;
}

interface ElementBox {
  id: CreativeDraggableElementId;
  x: number;
  y: number;
  w: number;
  h: number;
}

let lastElementBounds: ElementBox[] = [];

export function getLastRenderedMinimalistBounds(): readonly ElementBox[] {
  return lastElementBounds;
}

export function hitTestMinimalistElement(normX: number, normY: number): CreativeDraggableElementId {
  for (let i = lastElementBounds.length - 1; i >= 0; i -= 1) {
    const b = lastElementBounds[i];
    if (normX >= b.x && normX <= b.x + b.w && normY >= b.y && normY <= b.y + b.h) {
      return b.id;
    }
  }
  return 'photo';
}

const OBVIOUS_SPEC_PATTERN =
  /^(diesel(\s*s\d+)?|(doc\.?|documenta[çc][ãa]o)\s*(ok|em\s*dia)|pronto\s*(p\/|para)\s*(uso|rodar|trabalhar)|revisado|ve[ií]culos?\s+revisados?|negocia[çc][ãa]o\s+segura|atendimento\s+todo\s+o\s+brasil|compra.*venda.*troca|proced[êe]ncia)$/i;

/**
 * Keeps only high-signal, non-obvious vehicle attributes (KM, implement/body, city/UF)
 * and drops filler clichés or attributes already printed in the title/year.
 */
export function selectMinimalistSpecs(
  rawSpecs: readonly string[],
  headlineParts: MinimalistHeadlineParts,
  maxItems = 3
): string[] {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  const modelNorm = norm(`${headlineParts.brandLine} ${headlineParts.modelHighlight} ${headlineParts.tractionSuffix}`);
  const tractionNorm = norm(headlineParts.tractionSuffix || '');
  const yearDigits = (headlineParts.yearLine || '').match(/\d{4}/g) || [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of rawSpecs) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    if (OBVIOUS_SPEC_PATTERN.test(clean)) continue;
    if (yearDigits.length > 0 && /^ano\b/i.test(clean)) continue;
    const key = norm(clean);
    if (!key || seen.has(key)) continue;
    if (tractionNorm && key === tractionNorm) continue;
    if (modelNorm && key.length >= 4 && modelNorm.includes(key)) continue;

    seen.add(key);
    result.push(clean);
    if (result.length >= maxItems) break;
  }

  return result;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function formatCleanYear(yearLine: string): string {
  const clean = (yearLine || '').replace(/^ano\s+/i, '').trim();
  return clean;
}

function formatCleanPhone(raw?: string): string {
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

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: string,
  fontFamily: string
): number {
  let size = startSize;
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${fontFamily}`;
  }
  return size;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 3 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1).trimEnd();
  }
  return `${cut}…`;
}

function drawMinimalWhatsappGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  strokeColor: string
) {
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.8, r * 0.17);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Crisp minimalist chat bubble ring
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.88, 0.42 * Math.PI, 2.25 * Math.PI);
  ctx.lineTo(cx - r * 0.85, cy + r * 0.88);
  ctx.closePath();
  ctx.stroke();

  // Phone handset arc inside
  ctx.fillStyle = strokeColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.36, 0.15 * Math.PI, 0.88 * Math.PI);
  ctx.lineWidth = Math.max(1.8, r * 0.18);
  ctx.stroke();
  ctx.restore();
}

function getTransform(
  map: MinimalistPosterInput['elementTransforms'],
  id: CreativeDraggableElementId
): CreativeElementTransform {
  const tf = map?.[id];
  if (!tf) return { dx: 0, dy: 0, scale: 1 };
  return {
    dx: Number.isFinite(tf.dx) ? tf.dx : 0,
    dy: Number.isFinite(tf.dy) ? tf.dy : 0,
    scale: Number.isFinite(tf.scale) ? Math.max(0.45, Math.min(2.2, tf.scale)) : 1,
  };
}

function drawSelectionOutline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: (n: number) => number
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
  ctx.lineWidth = Math.max(2, s(2.5));
  ctx.setLineDash([s(8), s(6)]);
  drawRoundedRect(ctx, x - s(6), y - s(6), w + s(12), h + s(12), s(8));
  ctx.stroke();
  ctx.restore();
}

function drawHeroPhotoInRect(
  ctx: CanvasRenderingContext2D,
  input: MinimalistPosterInput,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  placeholderBg: string
) {
  ctx.save();
  if (radius > 0) {
    drawRoundedRect(ctx, x, y, w, h, radius);
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
  }
  ctx.clip();

  const filterCss =
    input.photoFilterCssOverride ||
    input.unifiedPipeline?.combinedCssFilter ||
    computeTruckPhotoFilterCss(input.photoEnhancement);

  if (input.animHooks?.renderAnimatedStage) {
    input.animHooks.renderAnimatedStage(x, y, w, h);
    if (input.unifiedPipeline) {
      drawUnifiedPhotoGradeAndReflections(
        ctx,
        x,
        y,
        w,
        h,
        input.unifiedPipeline,
        input.animHooks.slideProgress ?? input.animHooks.progress ?? 0.38
      );
    }
  } else if (input.heroPhoto) {
    const adj = sanitizePhotoAdjustment(input.heroAdjustment);
    drawSmartCenteredPhoto(ctx, input.heroPhoto, x, y, w, h, {
      role: 'hero',
      zoom: adj.zoom,
      nudgeX: adj.offsetX,
      nudgeY: adj.offsetY,
      filterCss,
      aspectFillMode: input.heroAspectFillMode,
    });
    if (input.unifiedPipeline) {
      drawUnifiedPhotoGradeAndReflections(ctx, x, y, w, h, input.unifiedPipeline, 0.38);
    }
  } else {
    ctx.fillStyle = placeholderBg;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function drawMinimalThumbnailStrip(
  ctx: CanvasRenderingContext2D,
  photos: HTMLImageElement[],
  adjustments: PhotoFrameAdjustment[] | undefined,
  photoFilterCss: string,
  x: number,
  y: number,
  w: number,
  h: number,
  gap: number,
  radius: number,
  borderColor: string
) {
  const count = Math.min(3, photos.length);
  if (count === 0) return;
  const itemW = Math.floor((w - gap * (count - 1)) / count);
  for (let i = 0; i < count; i += 1) {
    const ix = x + i * (itemW + gap);
    const adj = sanitizePhotoAdjustment(adjustments?.[i]);
    ctx.save();
    drawRoundedRect(ctx, ix, y, itemW, h, radius);
    ctx.clip();
    drawSmartCenteredPhoto(ctx, photos[i], ix, y, itemW, h, {
      role: 'thumbnail',
      zoom: adj.zoom,
      nudgeX: adj.offsetX,
      nudgeY: adj.offsetY,
      filterCss: photoFilterCss,
    });
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, ix, y, itemW, h, radius);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Renders all 4 Minimalist Premium visual identities across 9:16, 4:5, 1:1, and 16:9:
 * - showroom-obsidian: Full-bleed dark cinematic showroom
 * - galeria-branca: Swiss/European white editorial catalog
 * - assinatura-grafite: Unobstructed pure truck photo + matte graphite architectural dock
 * - estudio-livre: Full-bleed minimalist canvas with draggable/scalable blocks
 */
export function drawMinimalistPremiumPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: MinimalistPosterInput
): void {
  const isWide = width > height * 1.25;
  const isVertical = height > width * 1.45;
  const isPortrait = !isWide && !isVertical && height > width * 1.1;
  const scale = isWide ? height / 675 : width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const premiumTheme = getPremiumTheme(input.theme);
  const fontDisplay = input.customFontFamily || premiumTheme.typography.displayFamily;
  const fontBody = premiumTheme.typography.bodyFamily;
  const accent = input.accentColor || premiumTheme.palette.defaultAccent;
  const photoFilterCss =
    input.photoFilterCssOverride ||
    input.unifiedPipeline?.combinedCssFilter ||
    computeTruckPhotoFilterCss(input.photoEnhancement);
  const yearClean = formatCleanYear(input.headlineParts.yearLine);
  const brandEyebrow = (input.headlineParts.brandLine || '').trim().toUpperCase();
  const modelBase = [input.headlineParts.modelHighlight, input.headlineParts.tractionSuffix]
    .filter(Boolean)
    .join(' ')
    .trim();
  const modelHeadline = modelBase || input.fullHeadline.trim() || 'Caminhão Disponível';
  const specsClean = selectMinimalistSpecs(input.specs, input.headlineParts, isWide ? 2 : 3);
  const specsLine = specsClean.join('  ·  ');
  const phoneDisplay = formatCleanPhone(input.whatsappText);
  const storeName = (input.brandName || 'Caminhões à Venda').trim().toUpperCase();
  const logoImg = input.customLogoImg || null; // Only show uploaded dealership logo; avoid loud cartoon mascot
  const hasThumbs = Boolean(
    !input.animHooks && input.showThumbnails && input.extraPhotos && input.extraPhotos.length > 0
  );
  const hasQr = Boolean(input.showQrCode && input.qrImage);
  const layoutMetrics = computeMinimalistLayoutMetrics(width, height, premiumTheme, {
    hasThumbnails: hasThumbs,
  });

  const nextBounds: ElementBox[] = [];
  const registerBox = (id: CreativeDraggableElementId, x: number, y: number, w: number, h: number) => {
    nextBounds.push({
      id,
      x: x / width,
      y: y / height,
      w: w / width,
      h: h / height,
    });
    if (input.selectedElementId === id) {
      drawSelectionOutline(ctx, x, y, w, h, s);
    }
  };

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Pure photo-only stage mode (when user selects "100% Foto Limpa")
  if (input.stageCleanPhotoOnly) {
    ctx.fillStyle = premiumTheme.palette.canvasBg;
    ctx.fillRect(0, 0, width, height);
    drawHeroPhotoInRect(ctx, input, 0, 0, width, height, 0, premiumTheme.palette.secondaryBg);
    if (input.animHooks?.drawReelsGuides) {
      input.animHooks.drawReelsGuides();
    }
    lastElementBounds = nextBounds;
    ctx.restore();
    return;
  }

  // =========================================================================
  // THEME 2: GALERIA BRANCA (Editorial Minimalista Claro)
  // =========================================================================
  if (input.theme === 'galeria-branca') {
    ctx.fillStyle = '#F7F7F5';
    ctx.fillRect(0, 0, width, height);

    const pad = isWide ? s(36) : s(52);
    const contentW = width - pad * 2;
    const inkPrimary = '#0B0F17';
    const inkSecondary = '#525B6B';
    const hairline = 'rgba(11, 15, 23, 0.12)';

    if (isWide) {
      // 16:9 Split Gallery Spread: Left 58% photo, Right 42% Swiss editorial typography
      const photoW = Math.round(contentW * 0.57);
      const photoH = height - pad * 2;
      drawHeroPhotoInRect(ctx, input, pad, pad, photoW, photoH, s(14), '#E5E7EB');

      const colX = pad + photoW + s(34);
      const colW = width - pad - colX;
      let cy = pad;

      // Subtle store header
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      if (logoImg) {
        const lh = s(36);
        const lw = Math.min(s(120), Math.round((logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * lh));
        ctx.drawImage(logoImg, colX, cy, lw, lh);
        cy += lh + s(18);
      } else {
        ctx.fillStyle = inkSecondary;
        ctx.font = `700 ${s(14)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, storeName, colW), colX, cy);
        cy += s(26);
      }

      ctx.fillStyle = hairline;
      ctx.fillRect(colX, cy, colW, 1.5);
      cy += s(24);

      // Brand + Year
      const eyebrow = [brandEyebrow, yearClean].filter(Boolean).join('  ·  ');
      if (eyebrow) {
        ctx.fillStyle = accent === '#0f172a' ? inkSecondary : accent;
        ctx.font = `800 ${s(17)}px ${fontBody}`;
        ctx.fillText(eyebrow, colX, cy);
        cy += s(28);
      }

      // Model
      const mf = fitFontSize(ctx, modelHeadline, colW, s(42), s(24), '800', fontDisplay);
      ctx.fillStyle = inkPrimary;
      ctx.font = `800 ${mf}px ${fontDisplay}`;
      ctx.fillText(truncateText(ctx, modelHeadline, colW), colX, cy);
      cy += Math.round(mf * 1.24);

      if (specsLine) {
        ctx.fillStyle = inkSecondary;
        ctx.font = `600 ${s(18)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, specsLine, colW), colX, cy);
        cy += s(34);
      }

      // Bottom-aligned price + phone
      const bottomY = height - pad;
      if (input.showWhatsapp && phoneDisplay) {
        ctx.fillStyle = inkSecondary;
        ctx.font = `700 ${s(19)}px ${fontBody}`;
        ctx.textBaseline = 'bottom';
        ctx.fillText(`WhatsApp  ${phoneDisplay}`, colX, bottomY);
      }
      if (input.showPrice) {
        const pf = fitFontSize(ctx, input.priceText, colW, s(48), s(28), '800', fontDisplay);
        ctx.fillStyle = inkPrimary;
        ctx.font = `800 ${pf}px ${fontDisplay}`;
        ctx.textBaseline = 'bottom';
        ctx.fillText(input.priceText, colX, bottomY - (phoneDisplay ? s(34) : 0));
      }
    } else {
      // 9:16, 4:5, 1:1 Gallery Vertical Stack
      const topBarY = isVertical ? s(86) : s(44);
      const topBarH = s(44);

      // Clean Top Header
      ctx.textBaseline = 'middle';
      if (logoImg) {
        const lh = s(40);
        const lw = Math.min(s(170), Math.round((logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * lh));
        ctx.drawImage(logoImg, pad, topBarY + (topBarH - lh) / 2, lw, lh);
      } else {
        ctx.fillStyle = inkPrimary;
        ctx.textAlign = 'left';
        ctx.font = `700 ${s(20)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, storeName, contentW * 0.65), pad, topBarY + topBarH / 2);
      }

      const rightTopText =
        input.showBadge && input.badgeText?.trim()
          ? input.badgeText.trim().toUpperCase()
          : yearClean
            ? `MODELO ${yearClean}`
            : '';
      if (rightTopText) {
        ctx.fillStyle = inkSecondary;
        ctx.textAlign = 'right';
        ctx.font = `700 ${s(18)}px ${fontBody}`;
        ctx.fillText(rightTopText, width - pad, topBarY + topBarH / 2);
      }

      const ruleTopY = topBarY + topBarH + s(16);
      ctx.fillStyle = hairline;
      ctx.fillRect(pad, ruleTopY, contentW, 1.5);

      const photoTopY = ruleTopY + s(24);
      const footerBlockH = isVertical
        ? hasThumbs
          ? s(560)
          : s(430)
        : isPortrait
          ? hasThumbs
            ? s(410)
            : s(310)
          : hasThumbs
            ? s(340)
            : s(260);
      const photoH = Math.max(s(360), height - pad - footerBlockH - photoTopY - s(24));

      drawHeroPhotoInRect(ctx, input, pad, photoTopY, contentW, photoH, s(14), '#E5E7EB');

      let cursorY = photoTopY + photoH + s(24);

      if (hasThumbs && input.extraPhotos) {
        const th = isVertical ? s(118) : s(86);
        drawMinimalThumbnailStrip(
          ctx,
          input.extraPhotos,
          input.extraPhotoAdjustments,
          photoFilterCss,
          pad,
          cursorY,
          contentW,
          th,
          s(14),
          s(10),
          'rgba(11, 15, 23, 0.12)'
        );
        cursorY += th + s(24);
      }

      // Eyebrow: Brand · Year
      const eyebrow = [brandEyebrow, yearClean].filter(Boolean).join('  ·  ');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      if (eyebrow) {
        ctx.fillStyle = accent === '#eab308' ? '#92400e' : accent;
        ctx.font = `800 ${isVertical ? s(24) : s(20)}px ${fontBody}`;
        ctx.fillText(eyebrow, pad, cursorY);
        cursorY += isVertical ? s(36) : s(28);
      }

      // Main Model Title
      const titleStart = isVertical ? s(64) : isPortrait ? s(50) : s(44);
      const titleFont = fitFontSize(ctx, modelHeadline, contentW, titleStart, s(28), '800', fontDisplay);
      ctx.fillStyle = inkPrimary;
      ctx.font = `800 ${titleFont}px ${fontDisplay}`;
      ctx.fillText(truncateText(ctx, modelHeadline, contentW), pad, cursorY);
      cursorY += Math.round(titleFont * 1.18);

      // Crisp 1-line Specs
      if (specsLine) {
        ctx.fillStyle = inkSecondary;
        ctx.font = `600 ${isVertical ? s(28) : s(22)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, specsLine, contentW), pad, cursorY + s(4));
        cursorY += isVertical ? s(48) : s(36);
      }

      // Bottom Footer Rule + Price + WhatsApp/QR
      const footerBottomY = height - (isVertical ? s(78) : pad);
      const qrSize = hasQr ? (isVertical ? s(106) : s(82)) : 0;
      const dividerY = footerBottomY - (isVertical ? s(132) : s(104));
      ctx.fillStyle = hairline;
      ctx.fillRect(pad, Math.max(cursorY + s(8), dividerY), contentW, 1.5);

      const rowCenterY = Math.max(cursorY + s(8), dividerY) + (footerBottomY - Math.max(cursorY + s(8), dividerY)) * 0.56;
      const rightLimit = hasQr ? width - pad - qrSize - s(20) : width - pad;

      if (input.showPrice) {
        const pf = fitFontSize(
          ctx,
          input.priceText,
          (rightLimit - pad) * 0.58,
          isVertical ? s(62) : s(48),
          s(28),
          '800',
          fontDisplay
        );
        ctx.fillStyle = inkPrimary;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${pf}px ${fontDisplay}`;
        ctx.fillText(input.priceText, pad, rowCenterY);
      }

      if (input.showWhatsapp && phoneDisplay) {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#15803d';
        ctx.font = `700 ${isVertical ? s(28) : s(22)}px ${fontBody}`;
        ctx.fillText(phoneDisplay, rightLimit, rowCenterY);
        const tw = ctx.measureText(phoneDisplay).width;
        drawMinimalWhatsappGlyph(ctx, rightLimit - tw - s(20), rowCenterY, s(12), '#15803d');
      }

      if (hasQr && input.qrImage) {
        const qx = width - pad - qrSize;
        const qy = footerBottomY - qrSize;
        ctx.fillStyle = '#ffffff';
        drawRoundedRect(ctx, qx, qy, qrSize, qrSize, s(10));
        ctx.fill();
        ctx.strokeStyle = hairline;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        const ins = s(6);
        ctx.drawImage(input.qrImage, qx + ins, qy + ins, qrSize - ins * 2, qrSize - ins * 2);
      }
    }
  } else if (input.theme === 'assinatura-grafite') {
    // =========================================================================
    // THEME 3: ASSINATURA GRAFITE (Foto 100% Pura + Base Arquitetônica Grafite)
    // =========================================================================
    const dockBg = '#0B0E14';
    ctx.fillStyle = dockBg;
    ctx.fillRect(0, 0, width, height);

    if (isWide) {
      const photoW = Math.round(width * 0.58);
      drawHeroPhotoInRect(ctx, input, 0, 0, photoW, height, 0, '#111622');

      // Subtle vertical accent rule
      ctx.fillStyle = accent;
      ctx.fillRect(photoW, 0, Math.max(2, s(3)), height);

      const pad = s(36);
      const colX = photoW + pad;
      const colW = width - colX - pad;
      let cy = pad;

      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      if (logoImg) {
        const lh = s(38);
        const lw = Math.min(s(130), Math.round((logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * lh));
        ctx.drawImage(logoImg, colX, cy, lw, lh);
        cy += lh + s(24);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.font = `700 ${s(14)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, storeName, colW), colX, cy);
        cy += s(30);
      }

      const eyebrow = [brandEyebrow, yearClean].filter(Boolean).join('  ·  ');
      if (eyebrow) {
        ctx.fillStyle = accent;
        ctx.font = `800 ${s(18)}px ${fontBody}`;
        ctx.fillText(eyebrow, colX, cy);
        cy += s(30);
      }

      const mf = fitFontSize(ctx, modelHeadline, colW, s(44), s(24), '800', fontDisplay);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${mf}px ${fontDisplay}`;
      ctx.fillText(truncateText(ctx, modelHeadline, colW), colX, cy);
      cy += Math.round(mf * 1.24);

      if (specsLine) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
        ctx.font = `600 ${s(19)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, specsLine, colW), colX, cy);
      }

      const bottomY = height - pad;
      if (input.showWhatsapp && phoneDisplay) {
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.textBaseline = 'bottom';
        ctx.font = `700 ${s(20)}px ${fontBody}`;
        ctx.fillText(`WhatsApp  ${phoneDisplay}`, colX, bottomY);
      }
      if (input.showPrice) {
        const pf = fitFontSize(ctx, input.priceText, colW, s(50), s(28), '800', fontDisplay);
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'bottom';
        ctx.font = `800 ${pf}px ${fontDisplay}`;
        ctx.fillText(input.priceText, colX, bottomY - (phoneDisplay ? s(36) : 0));
      }
    } else {
      const dockH = isVertical
        ? hasThumbs
          ? Math.round(height * 0.41)
          : Math.round(height * 0.34)
        : isPortrait
          ? hasThumbs
            ? Math.round(height * 0.42)
            : Math.round(height * 0.34)
          : hasThumbs
            ? Math.round(height * 0.44)
            : Math.round(height * 0.36);
      const photoH = height - dockH;

      // 100% pure unobstructed truck photo at top
      drawHeroPhotoInRect(ctx, input, 0, 0, width, photoH, 0, '#111622');

      // Subtle architectural accent hairline separating photo and graphite dock
      ctx.fillStyle = accent;
      ctx.fillRect(0, photoH, width, Math.max(2, s(3)));

      const pad = s(52);
      const contentW = width - pad * 2;
      let cy = photoH + s(32);

      if (hasThumbs && input.extraPhotos) {
        const th = isVertical ? s(112) : s(80);
        drawMinimalThumbnailStrip(
          ctx,
          input.extraPhotos,
          input.extraPhotoAdjustments,
          photoFilterCss,
          pad,
          cy,
          contentW,
          th,
          s(14),
          s(8),
          'rgba(255, 255, 255, 0.14)'
        );
        cy += th + s(24);
      }

      // Row 1: Brand · Year (left) + Store Name/Logo (right)
      ctx.textBaseline = 'middle';
      const row1Y = cy + s(14);
      const eyebrow = [brandEyebrow, yearClean].filter(Boolean).join('  ·  ');
      if (eyebrow) {
        ctx.fillStyle = accent;
        ctx.textAlign = 'left';
        ctx.font = `800 ${isVertical ? s(24) : s(20)}px ${fontBody}`;
        ctx.fillText(eyebrow, pad, row1Y);
      }

      if (logoImg) {
        const lh = s(36);
        const lw = Math.min(s(140), Math.round((logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * lh));
        ctx.drawImage(logoImg, width - pad - lw, row1Y - lh / 2, lw, lh);
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
        ctx.textAlign = 'right';
        ctx.font = `700 ${isVertical ? s(19) : s(16)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, storeName, contentW * 0.45), width - pad, row1Y);
      }
      cy += isVertical ? s(44) : s(36);

      // Row 2: Huge Clean White Model Headline
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const mf = fitFontSize(
        ctx,
        modelHeadline,
        contentW,
        isVertical ? s(66) : isPortrait ? s(52) : s(44),
        s(28),
        '800',
        fontDisplay
      );
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${mf}px ${fontDisplay}`;
      ctx.fillText(truncateText(ctx, modelHeadline, contentW), pad, cy);
      cy += Math.round(mf * 1.18);

      // Row 3: Crisp Specs
      if (specsLine) {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.84)';
        ctx.font = `600 ${isVertical ? s(28) : s(22)}px ${fontBody}`;
        ctx.fillText(truncateText(ctx, specsLine, contentW), pad, cy + s(4));
      }

      // Bottom Footer Row: Price (Left) + WhatsApp (Right) + Optional QR
      const footerBottomY = height - (isVertical ? s(70) : s(44));
      const qrSize = hasQr ? (isVertical ? s(106) : s(80)) : 0;
      const rightLimit = hasQr ? width - pad - qrSize - s(20) : width - pad;
      const divY = footerBottomY - (isVertical ? s(112) : s(88));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fillRect(pad, divY, contentW, 1);

      const midY = divY + (footerBottomY - divY) * 0.58;
      if (input.showPrice) {
        const pf = fitFontSize(
          ctx,
          input.priceText,
          (rightLimit - pad) * 0.58,
          isVertical ? s(62) : s(46),
          s(28),
          '800',
          fontDisplay
        );
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${pf}px ${fontDisplay}`;
        ctx.fillText(input.priceText, pad, midY);
      }

      if (input.showWhatsapp && phoneDisplay) {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e2e8f0';
        ctx.font = `700 ${isVertical ? s(28) : s(22)}px ${fontBody}`;
        ctx.fillText(phoneDisplay, rightLimit, midY);
        const tw = ctx.measureText(phoneDisplay).width;
        drawMinimalWhatsappGlyph(ctx, rightLimit - tw - s(20), midY, s(12), '#4ade80');
      }

      if (hasQr && input.qrImage) {
        const qx = width - pad - qrSize;
        const qy = footerBottomY - qrSize;
        ctx.fillStyle = '#ffffff';
        drawRoundedRect(ctx, qx, qy, qrSize, qrSize, s(10));
        ctx.fill();
        const ins = s(6);
        ctx.drawImage(input.qrImage, qx + ins, qy + ins, qrSize - ins * 2, qrSize - ins * 2);
      }
    }
  } else {
    // =========================================================================
    // THEME 1 (SHOWROOM OBSIDIAN) & THEME 4 (ESTÚDIO LIVRE — Draggable Minimalist)
    // =========================================================================
    const isFree = input.theme === 'estudio-livre';
    ctx.fillStyle = '#06080C';
    ctx.fillRect(0, 0, width, height);

    // Full-bleed high-impact truck photo
    drawHeroPhotoInRect(ctx, input, 0, 0, width, height, 0, '#0c1018');

    // Subtle cinematic scrims ONLY at top & bottom (never dimming the truck center)
    const topScrimH = Math.round(height * (isVertical ? 0.19 : 0.22));
    const topGrad = ctx.createLinearGradient(0, 0, 0, topScrimH);
    topGrad.addColorStop(0, 'rgba(5, 7, 11, 0.72)');
    topGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, topScrimH);

    const botScrimTop = Math.round(height * (isVertical ? 0.54 : isWide ? 0.42 : 0.50));
    const botGrad = ctx.createLinearGradient(0, botScrimTop, 0, height);
    botGrad.addColorStop(0, 'rgba(5, 7, 11, 0)');
    botGrad.addColorStop(0.45, 'rgba(5, 7, 11, 0.68)');
    botGrad.addColorStop(1, 'rgba(5, 7, 11, 0.94)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, botScrimTop, width, height - botScrimTop);

    const pad = layoutMetrics.safePadding;
    const contentW = width - pad * 2;
    const topSafeY = isVertical ? s(112) : pad;

    // Top-left minimal logo / store name
    const headerTf = isFree ? getTransform(input.elementTransforms, 'headerTitle') : { dx: 0, dy: 0, scale: 1 };
    const logoTf = isFree ? getTransform(input.elementTransforms, 'headerLogo') : { dx: 0, dy: 0, scale: 1 };

    if (logoImg) {
      const lh = Math.round(s(48) * logoTf.scale);
      const lw = Math.min(
        s(200) * logoTf.scale,
        Math.round((logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight)) * lh)
      );
      const lx = pad + width * logoTf.dx;
      const ly = topSafeY + height * logoTf.dy;
      ctx.drawImage(logoImg, lx, ly, lw, lh);
      if (isFree) registerBox('headerLogo', lx, ly, lw, lh);
    } else {
      const tx = pad + width * headerTf.dx;
      const ty = topSafeY + height * headerTf.dy;
      const tfSize = Math.round((isWide ? s(18) : s(21)) * headerTf.scale);
      ctx.save();
      ctx.font = `700 ${tfSize}px ${fontBody}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      const label = truncateText(ctx, storeName, contentW * 0.65);
      ctx.fillText(label, tx, ty);
      const tw = ctx.measureText(label).width;
      ctx.restore();
      if (isFree) registerBox('headerTitle', tx, ty, tw, tfSize * 1.25);
    }

    // Optional clean top-right badge (only if user enabled kicker/year)
    const topRightText =
      input.showBadge && input.badgeText?.trim()
        ? input.badgeText.trim().toUpperCase()
        : yearClean || '';
    if (topRightText) {
      const yTf = isFree ? getTransform(input.elementTransforms, 'yearBadge') : { dx: 0, dy: 0, scale: 1 };
      const bf = Math.round((isWide ? s(16) : s(19)) * yTf.scale);
      ctx.save();
      ctx.font = `700 ${bf}px ${fontBody}`;
      const tw = ctx.measureText(topRightText).width;
      const bw = tw + s(28);
      const bh = bf + s(18);
      const bx = width - pad - bw + width * yTf.dx;
      const by = topSafeY - s(4) + height * yTf.dy;
      drawRoundedRect(ctx, bx, by, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(topRightText, bx + bw / 2, by + bh / 2 + s(0.5));
      ctx.restore();
      if (isFree) registerBox('yearBadge', bx, by, bw, bh);
    }

    // Bottom Editorial Block
    const bottomSafeY = height - (isVertical ? s(110) : isWide ? s(40) : s(56));
    const qrSize = hasQr ? (isVertical ? s(114) : isWide ? s(84) : s(92)) : 0;
    const rightContentLimit = hasQr ? width - pad - qrSize - s(24) : width - pad;

    // Footer Contact Line (WhatsApp)
    const waTf = isFree ? getTransform(input.elementTransforms, 'whatsappBar') : { dx: 0, dy: 0, scale: 1 };
    const footerRowH = input.showWhatsapp && phoneDisplay ? (isVertical ? s(54) : s(42)) : 0;
    const footerRowY = bottomSafeY - footerRowH;

    if (input.showWhatsapp && phoneDisplay) {
      const wf = Math.round((isVertical ? s(28) : isWide ? s(21) : s(24)) * waTf.scale);
      const wx = pad + width * waTf.dx;
      const wy = footerRowY + footerRowH / 2 + height * waTf.dy;
      ctx.save();
      ctx.font = `700 ${wf}px ${fontBody}`;
      const tw = ctx.measureText(phoneDisplay).width;
      const iconR = Math.round(wf * 0.44);
      drawMinimalWhatsappGlyph(ctx, wx + iconR, wy, iconR, '#4ade80');
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(phoneDisplay, wx + iconR * 2 + s(12), wy);
      ctx.restore();
      if (isFree) registerBox('whatsappBar', wx, wy - wf * 0.7, tw + iconR * 2 + s(20), wf * 1.4);
    }

    // Price Block (Clean bold display — zero yellow supermarket ribbon)
    const priceTf = isFree ? getTransform(input.elementTransforms, 'priceBlock') : { dx: 0, dy: 0, scale: 1 };
    const priceFontBase = isVertical ? s(70) : isWide ? s(48) : s(54);
    const priceBlockH = input.showPrice ? Math.round(priceFontBase * 1.18 * priceTf.scale) : 0;
    const priceY = footerRowY - (footerRowH > 0 ? s(16) : 0) - priceBlockH;

    if (input.showPrice) {
      const pf = fitFontSize(
        ctx,
        input.priceText,
        rightContentLimit - pad,
        Math.round(priceFontBase * priceTf.scale),
        s(28),
        '800',
        fontDisplay
      );
      const px = pad + width * priceTf.dx;
      const py = priceY + height * priceTf.dy;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = s(12);
      ctx.fillStyle = accent === '#0f172a' ? '#ffffff' : accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `800 ${pf}px ${fontDisplay}`;
      ctx.fillText(input.priceText, px, py);
      const pw = ctx.measureText(input.priceText).width;
      ctx.restore();
      if (isFree) registerBox('priceBlock', px, py, pw, pf * 1.15);
    }

    // Thin subtle hairline above price
    const hairlineY = priceY - s(20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(pad, hairlineY, rightContentLimit - pad, 1);

    // Model + Brand + Specs block above hairline
    const heroTf = isFree ? getTransform(input.elementTransforms, 'hero3dText') : { dx: 0, dy: 0, scale: 1 };
    const specH = specsLine ? (isVertical ? s(40) : s(32)) : 0;
    const titleStart = Math.round((isVertical ? s(72) : isWide ? s(48) : isPortrait ? s(58) : s(50)) * heroTf.scale);
    const titleFont = fitFontSize(ctx, modelHeadline, contentW, titleStart, s(28), '800', fontDisplay);
    const eyebrowH = brandEyebrow ? (isVertical ? s(34) : s(26)) : 0;
    const totalTitleBlockH = eyebrowH + Math.round(titleFont * 1.12) + specH;
    const titleBlockTopY = hairlineY - s(20) - totalTitleBlockH;

    const hx = pad + width * heroTf.dx;
    let hy = titleBlockTopY + height * heroTf.dy;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = s(14);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    // Thin accent dash + Brand eyebrow
    if (brandEyebrow) {
      ctx.fillStyle = accent;
      ctx.fillRect(hx, hy + s(8), s(28), Math.max(2, s(3)));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.font = `700 ${Math.round((isVertical ? s(22) : s(18)) * heroTf.scale)}px ${fontBody}`;
      const eyText = [brandEyebrow, !topRightText ? yearClean : ''].filter(Boolean).join('  ·  ');
      ctx.fillText(eyText, hx + s(40), hy);
      hy += eyebrowH;
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${titleFont}px ${fontDisplay}`;
    const fittedModel = truncateText(ctx, modelHeadline, contentW);
    ctx.fillText(fittedModel, hx, hy);
    const modelW = ctx.measureText(fittedModel).width;
    hy += Math.round(titleFont * 1.12);

    if (specsLine) {
      ctx.shadowBlur = s(8);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
      ctx.font = `600 ${Math.round((isVertical ? s(27) : isWide ? s(20) : s(22)) * heroTf.scale)}px ${fontBody}`;
      ctx.fillText(truncateText(ctx, specsLine, contentW), hx, hy + s(4));
    }
    ctx.restore();

    if (isFree) {
      registerBox('hero3dText', hx, titleBlockTopY + height * heroTf.dy, Math.max(modelW, contentW * 0.5), totalTitleBlockH);
    }

    // Optional clean thumbnail strip tucked above the title block (only if Mosaico enabled)
    if (hasThumbs && input.extraPhotos) {
      const th = isVertical ? s(112) : isWide ? s(68) : s(82);
      const ty = titleBlockTopY - th - s(24);
      drawMinimalThumbnailStrip(
        ctx,
        input.extraPhotos,
        input.extraPhotoAdjustments,
        photoFilterCss,
        pad,
        ty,
        contentW,
        th,
        s(12),
        s(10),
        'rgba(255, 255, 255, 0.22)'
      );
    }

    // Optional minimal QR code bottom-right
    if (hasQr && input.qrImage) {
      const qTf = isFree ? getTransform(input.elementTransforms, 'qrCode') : { dx: 0, dy: 0, scale: 1 };
      const qs = Math.round(qrSize * qTf.scale);
      const qx = width - pad - qs + width * qTf.dx;
      const qy = bottomSafeY - qs + height * qTf.dy;
      ctx.save();
      drawRoundedRect(ctx, qx, qy, qs, qs, s(10));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      const ins = s(6);
      ctx.drawImage(input.qrImage, qx + ins, qy + ins, qs - ins * 2, qs - ins * 2);
      ctx.restore();
      if (isFree) registerBox('qrCode', qx, qy, qs, qs);
    }
  }

  // Optional uploaded PNG sticker
  if (input.customStickerImg) {
    const stTf = getTransform(input.elementTransforms, 'sticker');
    const maxS = Math.round(s(140) * stTf.scale);
    const ratio =
      (input.customStickerImg.naturalWidth || 1) / Math.max(1, input.customStickerImg.naturalHeight || 1);
    const sw = ratio >= 1 ? maxS : Math.round(maxS * ratio);
    const sh = ratio >= 1 ? Math.round(maxS / ratio) : maxS;
    const sx = width - s(56) - sw + width * stTf.dx;
    const sy = Math.round(height * 0.22) + height * stTf.dy;
    ctx.drawImage(input.customStickerImg, sx, sy, sw, sh);
    registerBox('sticker', sx, sy, sw, sh);
  }

  // Optional free-floating custom text overlay (works in ALL 4 minimalist themes!)
  const freeText = (input.customOverlayText || '').trim();
  if (freeText) {
    const tf = getTransform(input.elementTransforms, 'customText');
    const fontSize = Math.round(s(38) * tf.scale);
    const cx = width * (0.5 + tf.dx);
    const cy = height * (0.36 + tf.dy);
    ctx.save();
    ctx.font = `800 ${fontSize}px ${fontDisplay}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = freeText.toUpperCase();
    const tw = ctx.measureText(label).width;
    const padX = Math.round(s(24) * tf.scale);
    const padY = Math.round(s(12) * tf.scale);
    const boxW = Math.min(width - s(64), tw + padX * 2);
    const boxH = fontSize + padY * 2;
    drawRoundedRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, s(10));
    ctx.fillStyle = input.theme === 'galeria-branca' ? 'rgba(11, 15, 23, 0.88)' : 'rgba(6, 8, 12, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, cx, cy, boxW - padX);
    ctx.restore();
    registerBox('customText', cx - boxW / 2, cy - boxH / 2, boxW, boxH);
  }

  // Optional attention badge (when user explicitly picked one other than 'none')
  if (input.attentionBadge && input.attentionBadge !== 'none') {
    const topOffset = Math.round(height * (isVertical ? 0.14 : 0.12));
    drawAttentionRibbonBadge(ctx, width, height, input.attentionBadge, topOffset);
  }

  // Reels progress bar & safe zone guides
  if (input.animHooks?.drawReelsGuides) {
    input.animHooks.drawReelsGuides();
  }

  lastElementBounds = nextBounds;
  ctx.restore();
}
