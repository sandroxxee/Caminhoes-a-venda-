import {
  drawTruckSpecVectorIcon,
  type TruckSpecIconKind,
} from './truckSpecIcons';
import { drawSmartCenteredPhoto } from './smartPhotoFraming';
import {
  getTruckVisibilityModeSpec,
  computeTruckPhotoFilterCss,
  clampPhotoZoom,
  clampPhotoOffset,
  drawAttentionRibbonBadge,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
} from '../creative/truckVisibilityEnhance';

export interface VitrineHeadlineParts {
  brandLine: string;
  modelHighlight: string;
  tractionSuffix: string;
  yearLine: string;
}

export interface VitrineBrandWordmark {
  line1: string;
  line2: string;
}

export interface VitrineSpecEntry {
  icon: TruckSpecIconKind;
  text: string;
  subtext?: string;
}

export interface ConcessionariaVitrineRenderInput {
  heroPhoto: HTMLImageElement | null;
  extraPhotos: HTMLImageElement[];
  brandLogoImg: HTMLImageElement | null;
  customLogoImg?: HTMLImageElement | null;
  qrImage: HTMLImageElement | null;
  wordmark: VitrineBrandWordmark;
  headlineParts: VitrineHeadlineParts;
  specs: VitrineSpecEntry[];
  pricePrefix: string;
  priceAmount: string;
  badgeText: string;
  whatsappText: string;
  quickCaption?: string;
  taglineLines?: [string, string, string];
  showPrice: boolean;
  showBadge: boolean;
  showWhatsapp: boolean;
  showQuickCaption?: boolean;
  showThumbnails: boolean;
  showQrCode: boolean;
  accentColor?: string;
  visibilityMode?: TruckVisibilityMode;
  photoEnhancement?: PhotoEnhancementPreset;
  attentionBadge?: AttentionBadgeId;
  photoZoom?: number;
  photoOffsetX?: number;
  photoOffsetY?: number;
}

const FONT_DISPLAY = '"Plus Jakarta Sans", "Outfit", "Manrope", system-ui, -apple-system, sans-serif';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  role: 'hero' | 'thumbnail' = 'thumbnail',
  nudgeX = 0,
  nudgeY = 0,
  zoom = 1,
  filterCss = 'none'
): void {
  drawSmartCenteredPhoto(ctx, img, dx, dy, dw, dh, {
    role,
    nudgeX,
    nudgeY,
    zoom,
    filterCss,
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

function drawCheckCircleIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  circleColor: string,
  checkColor: string
): void {
  ctx.save();
  ctx.fillStyle = circleColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = checkColor;
  ctx.lineWidth = Math.max(2.5, r * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.44, cy + r * 0.02);
  ctx.lineTo(cx - r * 0.12, cy + r * 0.34);
  ctx.lineTo(cx + r * 0.46, cy - r * 0.32);
  ctx.stroke();
  ctx.restore();
}

function drawGoldenSpecIcon(
  ctx: CanvasRenderingContext2D,
  kind: VitrineSpecEntry['icon'],
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  drawTruckSpecVectorIcon(ctx, kind, cx, cy, size, color, '#04122d');
}

function drawTrustFooterIcon(
  ctx: CanvasRenderingContext2D,
  kind: 'handshake' | 'shield' | 'pin',
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.4, size * 0.085);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = size * 0.5;

  if (kind === 'handshake') {
    // Bold golden dealership handshake icon
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, -r * 0.05);
    ctx.lineTo(-r * 0.46, -r * 0.48);
    ctx.lineTo(-r * 0.05, -r * 0.22);
    ctx.lineTo(r * 0.42, -r * 0.48);
    ctx.lineTo(r * 0.92, -r * 0.02);
    ctx.lineTo(r * 0.56, r * 0.46);
    ctx.lineTo(r * 0.1, r * 0.64);
    ctx.lineTo(-r * 0.48, r * 0.38);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-r * 0.28, r * 0.16);
    ctx.lineTo(r * 0.18, r * 0.44);
    ctx.moveTo(-r * 0.08, r * 0.02);
    ctx.lineTo(r * 0.36, r * 0.3);
    ctx.moveTo(r * 0.1, -r * 0.14);
    ctx.lineTo(r * 0.52, r * 0.14);
    ctx.stroke();
  } else if (kind === 'shield') {
    // Bold golden verified shield with checkmark
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.lineTo(r * 0.72, -r * 0.56);
    ctx.lineTo(r * 0.72, r * 0.08);
    ctx.quadraticCurveTo(r * 0.72, r * 0.66, 0, r * 0.9);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.66, -r * 0.72, r * 0.08);
    ctx.lineTo(-r * 0.72, -r * 0.56);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = Math.max(2.8, size * 0.11);
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, r * 0.02);
    ctx.lineTo(-r * 0.06, r * 0.28);
    ctx.lineTo(r * 0.36, -r * 0.24);
    ctx.stroke();
  } else {
    // Golden national coverage map pin with ring base
    ctx.beginPath();
    ctx.arc(0, -r * 0.26, r * 0.5, Math.PI, 0, false);
    ctx.quadraticCurveTo(r * 0.5, r * 0.22, 0, r * 0.68);
    ctx.quadraticCurveTo(-r * 0.5, r * 0.22, -r * 0.5, -r * 0.26);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#04122d';
    ctx.beginPath();
    ctx.arc(0, -r * 0.26, r * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.2, size * 0.075);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.74, r * 0.56, r * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWhatsAppBubbleIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = Math.max(3, radius * 0.155);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer WhatsApp speech bubble with bottom-left tail
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, Math.PI * 0.82, Math.PI * 2.58, false);
  ctx.lineTo(-radius * 0.88, radius * 0.86);
  ctx.closePath();
  ctx.stroke();

  // Inner telephone handset
  ctx.beginPath();
  ctx.moveTo(-radius * 0.34, -radius * 0.36);
  ctx.quadraticCurveTo(-radius * 0.44, -radius * 0.02, -radius * 0.1, radius * 0.26);
  ctx.quadraticCurveTo(radius * 0.14, radius * 0.44, radius * 0.38, radius * 0.34);
  ctx.lineTo(radius * 0.46, radius * 0.16);
  ctx.lineTo(radius * 0.26, radius * 0.06);
  ctx.lineTo(radius * 0.16, radius * 0.16);
  ctx.quadraticCurveTo(0, radius * 0.1, -radius * 0.14, -radius * 0.12);
  ctx.lineTo(-radius * 0.04, -radius * 0.24);
  ctx.lineTo(-radius * 0.18, -radius * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStickerLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  goldLight: string
): void {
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

  const glow = ctx.createRadialGradient(
    x + size * 0.5,
    y + size * 0.52,
    size * 0.08,
    x + size * 0.5,
    y + size * 0.52,
    size * 0.58
  );
  glow.addColorStop(0, `${goldLight}30`);
  glow.addColorStop(0.65, 'rgba(56, 189, 248, 0.12)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - size * 0.08, y - size * 0.08, size * 1.16, size * 1.16);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = Math.max(8, Math.round(size * 0.11));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(3, Math.round(size * 0.04));
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function drawFallbackTruckMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  goldLight: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const k = size / 100;
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = 4.5 * k;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8 * k, 64 * k);
  ctx.quadraticCurveTo(14 * k, 12 * k, 88 * k, 16 * k);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4 * k;
  drawRoundedRect(ctx, 26 * k, 32 * k, 58 * k, 36 * k, 7 * k);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(38 * k, 72 * k, 8 * k, 0, Math.PI * 2);
  ctx.arc(70 * k, 72 * k, 8 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Renders the flagship Multi-Photo Brazilian Dealership Poster ("Concessionária Vitrine")
 * calibrated seamlessly across 1:1 (1080×1080), 4:5 (1080×1350), and 9:16 (1080×1920).
 */
export function drawConcessionariaVitrinePoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: ConcessionariaVitrineRenderInput
): void {
  const isVertical = height >= width * 1.45; // 9:16
  const isPortrait = height >= width * 1.12 && !isVertical; // 4:5
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const goldLight =
    !input.accentColor ||
    input.accentColor.toLowerCase() === '#eab308' ||
    input.accentColor.toLowerCase() === '#facc15'
      ? '#facc15'
      : input.accentColor;
  const goldDeep = goldLight === '#facc15' ? '#f59e0b' : goldLight;
  const pad = s(28);
  const contentW = width - pad * 2;

  const extraPhotos = input.showThumbnails ? input.extraPhotos.slice(0, 3) : [];
  const hasThumbs = extraPhotos.length > 0;
  const hasPrice = input.showPrice;
  const hasQr = Boolean(input.showQrCode && input.qrImage);

  const visMode = getTruckVisibilityModeSpec(input.visibilityMode);
  const photoFilterCss = computeTruckPhotoFilterCss(input.photoEnhancement);
  const userZoom = clampPhotoZoom(input.photoZoom);
  const userOffsetX = clampPhotoOffset(input.photoOffsetX);
  const userOffsetY = clampPhotoOffset(input.photoOffsetY);

  // Calibrated vertical zone budgets per aspect ratio (zero overlap, maximum photo presence)
  const baseHeaderH = isVertical ? s(208) : isPortrait ? s(156) : s(126);
  const headerH = Math.round(baseHeaderH * visMode.headerScale);
  const footerH = isVertical ? s(144) : isPortrait ? s(106) : s(94);
  const ctaH = isVertical ? s(166) : isPortrait ? s(126) : s(104);
  const priceRowH = hasPrice
    ? isVertical
      ? s(166)
      : isPortrait
        ? s(124)
        : s(102)
    : isVertical
      ? s(66)
      : isPortrait
        ? s(52)
        : s(44);
  const specBarH = isVertical ? s(96) : isPortrait ? s(72) : s(58);
  const thumbH = hasThumbs
    ? isVertical
      ? s(204)
      : isPortrait
        ? s(148)
        : s(120)
    : 0;

  const gapFooter = isVertical ? s(22) : isPortrait ? s(14) : s(10);
  const gapCta = isVertical ? s(24) : isPortrait ? s(16) : s(12);
  const gapPrice = isVertical ? s(24) : isPortrait ? s(16) : s(12);
  const gapSpec = isVertical ? s(18) : isPortrait ? s(12) : s(10);
  const gapThumb = hasThumbs ? (isVertical ? s(14) : s(10)) : 0;

  const footerTopY = height - footerH;
  const ctaY = footerTopY - gapFooter - ctaH;
  const priceY = ctaY - gapCta - priceRowH;
  const specY = priceY - gapPrice - specBarH;
  const thumbY = hasThumbs ? specY - gapSpec - thumbH : specY - gapSpec;
  const heroBottomY = hasThumbs ? thumbY - gapThumb : specY - gapSpec;
  const heroTopY = Math.round(headerH * 0.84);
  const heroH = Math.max(s(240), heroBottomY - heroTopY);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Deep Royal-Navy Metallic Canvas Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#02091c');
  bgGrad.addColorStop(0.55, '#041436');
  bgGrad.addColorStop(0.84, '#051a45');
  bgGrad.addColorStop(1, '#020b20');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Ambient cobalt radial showroom glow in lower panel
  const lowerGlow = ctx.createRadialGradient(
    width * 0.45,
    priceY + priceRowH * 0.5,
    s(30),
    width * 0.45,
    priceY + priceRowH * 0.5,
    width * 0.65
  );
  lowerGlow.addColorStop(0, 'rgba(37, 99, 235, 0.34)');
  lowerGlow.addColorStop(1, 'rgba(2, 9, 28, 0)');
  ctx.fillStyle = lowerGlow;
  ctx.fillRect(0, heroBottomY, width, height - heroBottomY);

  // 2. Full-Bleed Hero Truck Photo Stage (Smart subject centering + VW 17250 framing)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, heroTopY, width, heroH);
  ctx.clip();
  if (input.heroPhoto) {
    drawCoverImage(
      ctx,
      input.heroPhoto,
      0,
      heroTopY,
      width,
      heroH,
      'hero',
      0.04 + userOffsetX,
      (hasThumbs ? -0.04 : -0.02) + userOffsetY,
      userZoom,
      photoFilterCss
    );
    // Optional showroom spotlight rim glow for high-attention feed impact
    if (visMode.spotlightStrength > 0) {
      const spotGrad = ctx.createRadialGradient(
        width * 0.56,
        heroTopY + heroH * 0.44,
        s(30),
        width * 0.56,
        heroTopY + heroH * 0.44,
        width * 0.62
      );
      spotGrad.addColorStop(0, `rgba(255, 255, 255, ${(visMode.spotlightStrength * 0.36).toFixed(3)})`);
      spotGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, heroTopY, width, heroH);
    }
    // Subtle dark-navy bottom vignette calibrated by visibility mode
    const botVigH = Math.round(heroH * (visMode.id === 'foco-caminhao' ? 0.24 : 0.34));
    const botVig = ctx.createLinearGradient(0, heroBottomY - botVigH, 0, heroBottomY);
    botVig.addColorStop(0, 'rgba(2, 11, 30, 0)');
    botVig.addColorStop(1, `rgba(2, 11, 30, ${visMode.vignetteAlpha.toFixed(2)})`);
    ctx.fillStyle = botVig;
    ctx.fillRect(0, heroBottomY - botVigH, width, botVigH);
  } else {
    const phGrad = ctx.createLinearGradient(0, heroTopY, width, heroBottomY);
    phGrad.addColorStop(0, '#0f2854');
    phGrad.addColorStop(1, '#06132b');
    ctx.fillStyle = phGrad;
    ctx.fillRect(0, heroTopY, width, heroH);
  }
  ctx.restore();

  // Crisp subtle navy/gold edge separator below Hero Photo
  const heroSepGrad = ctx.createLinearGradient(0, heroBottomY, width, heroBottomY);
  heroSepGrad.addColorStop(0, goldLight);
  heroSepGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.7)');
  heroSepGrad.addColorStop(1, 'rgba(37, 99, 235, 0.35)');
  ctx.fillStyle = heroSepGrad;
  ctx.fillRect(0, heroBottomY - Math.max(2, s(3.5)), width, Math.max(2, s(3.5)));

  // 3. Curved Royal-Navy Metallic Header (Overlaps top edge of Hero Photo gracefully)
  ctx.save();
  const headerLeftDrop = headerH;
  const headerRightDrop = Math.round(headerH * 0.87);

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, headerRightDrop);
  ctx.quadraticCurveTo(width * 0.52, headerLeftDrop + s(16), 0, headerLeftDrop);
  ctx.closePath();

  const headerGrad = ctx.createLinearGradient(0, 0, width, headerLeftDrop);
  headerGrad.addColorStop(0, '#020b24');
  headerGrad.addColorStop(0.52, '#061d4e');
  headerGrad.addColorStop(1, '#031130');
  ctx.fillStyle = headerGrad;
  ctx.fill();

  // Signature glowing cobalt diagonal metallic light beam across top header (matches reference!)
  ctx.save();
  ctx.clip();
  const beamGrad = ctx.createLinearGradient(width * 0.56, 0, width * 0.78, headerLeftDrop);
  beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  beamGrad.addColorStop(0.45, 'rgba(37, 99, 235, 0.55)');
  beamGrad.addColorStop(0.55, 'rgba(96, 165, 250, 0.65)');
  beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(width * 0.64, 0);
  ctx.lineTo(width * 0.80, 0);
  ctx.lineTo(width * 0.62, headerLeftDrop + s(24));
  ctx.lineTo(width * 0.46, headerLeftDrop + s(24));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Luminous sky-white rim along the curved header bottom edge
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.72)';
  ctx.lineWidth = Math.max(2, s(3.2));
  ctx.beginPath();
  ctx.moveTo(0, headerLeftDrop);
  ctx.quadraticCurveTo(width * 0.52, headerLeftDrop + s(16), width, headerRightDrop);
  ctx.stroke();
  ctx.restore();

  // 3A. Header Left: Official 3D Die-Cut Truck + Brazil Map Sticker Logo + Sculpted Brand Wordmark
  const logoSize = isVertical ? s(188) : isPortrait ? s(142) : s(114);
  const logoX = s(18);
  const logoY = Math.round((headerH - logoSize) * 0.46);

  if (input.customLogoImg) {
    const cBox = Math.round(logoSize * 0.84);
    const cY = logoY + Math.round((logoSize - cBox) / 2);
    ctx.save();
    drawRoundedRect(ctx, logoX + s(6), cY, cBox, cBox, s(18));
    ctx.clip();
    drawCoverImage(ctx, input.customLogoImg, logoX + s(6), cY, cBox, cBox, 'thumbnail');
    ctx.restore();
    drawRoundedRect(ctx, logoX + s(6), cY, cBox, cBox, s(18));
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.lineWidth = Math.max(2, s(2.5));
    ctx.stroke();
  } else if (input.brandLogoImg) {
    drawStickerLogo(ctx, input.brandLogoImg, logoX, logoY, logoSize, goldLight);
  } else {
    drawFallbackTruckMark(ctx, logoX + s(8), logoY + s(8), Math.round(logoSize * 0.86), goldLight);
  }

  const wmX = logoX + logoSize + s(12);
  const rightColLeft = Math.round(width * 0.655);
  const wmMaxW = Math.max(s(190), rightColLeft - wmX - s(16));
  let wmFont1 = isVertical ? s(62) : isPortrait ? s(46) : s(37);
  let wmFont2 = isVertical ? s(64) : isPortrait ? s(48) : s(38);
  const subFont = isVertical ? s(24) : isPortrait ? s(18) : s(14.5);
  const wmTopY = isVertical ? s(22) : isPortrait ? s(15) : s(11);

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = s(10);
  ctx.shadowOffsetY = s(4);

  const l1Grad = ctx.createLinearGradient(wmX, wmTopY, wmX, wmTopY + wmFont1);
  l1Grad.addColorStop(0, '#ffffff');
  l1Grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = l1Grad;
  ctx.font = `italic 900 ${wmFont1}px ${FONT_DISPLAY}`;
  while (wmFont1 > s(22) && ctx.measureText(input.wordmark.line1).width > wmMaxW) {
    wmFont1 -= 2;
    ctx.font = `italic 900 ${wmFont1}px ${FONT_DISPLAY}`;
  }
  ctx.fillText(input.wordmark.line1, wmX, wmTopY);

  if (input.wordmark.line2) {
    const l2Y = wmTopY + Math.round(wmFont1 * 0.94);
    ctx.font = `italic 900 ${wmFont2}px ${FONT_DISPLAY}`;
    while (wmFont2 > s(22) && ctx.measureText(input.wordmark.line2).width > wmMaxW) {
      wmFont2 -= 2;
      ctx.font = `italic 900 ${wmFont2}px ${FONT_DISPLAY}`;
    }
    const l2Grad = ctx.createLinearGradient(wmX, l2Y, wmX, l2Y + wmFont2);
    l2Grad.addColorStop(0, '#fef08a');
    l2Grad.addColorStop(0.5, goldLight);
    l2Grad.addColorStop(1, goldDeep);
    ctx.fillStyle = l2Grad;
    ctx.fillText(input.wordmark.line2, wmX, l2Y);
  }

  ctx.shadowBlur = s(5);
  ctx.shadowOffsetY = s(2);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `italic 700 ${subFont}px ${FONT_DISPLAY}`;
  const subY =
    wmTopY +
    (input.wordmark.line2
      ? Math.round(wmFont1 * 0.94) + Math.round(wmFont2 * 1.04)
      : Math.round(wmFont1 * 1.15));
  ctx.fillText('Compra • Venda • Troca', wmX + s(2), subY);
  ctx.restore();

  // 3B. Header Right: "As melhores ofertas do Brasil!" + Curved Golden Swoosh
  const trCenterX = Math.round(width * 0.835);
  const trFont1 = isVertical ? s(31) : isPortrait ? s(24) : s(19.5);
  const trFont2 = isVertical ? s(34) : isPortrait ? s(26) : s(21);
  const trTopY = isVertical ? s(34) : isPortrait ? s(24) : s(17);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = s(8);
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 800 ${trFont1}px ${FONT_DISPLAY}`;
  ctx.fillText('As melhores', trCenterX, trTopY);
  ctx.fillStyle = goldLight;
  ctx.font = `italic 900 ${trFont2}px ${FONT_DISPLAY}`;
  ctx.fillText('ofertas do Brasil!', trCenterX, trTopY + Math.round(trFont1 * 1.08));

  // Sweeping golden swoosh arc right under "ofertas do Brasil!"
  const swY = trTopY + Math.round(trFont1 * 1.08) + Math.round(trFont2 * 1.24);
  const swGrad = ctx.createLinearGradient(width * 0.69, swY, width * 0.97, swY - s(16));
  swGrad.addColorStop(0, goldDeep);
  swGrad.addColorStop(0.5, goldLight);
  swGrad.addColorStop(1, '#fef08a');
  ctx.fillStyle = swGrad;
  ctx.beginPath();
  ctx.moveTo(width * 0.695, swY + s(12));
  ctx.quadraticCurveTo(width * 0.83, swY - s(16), width * 0.97, swY - s(8));
  ctx.quadraticCurveTo(width * 0.835, swY - s(4), width * 0.705, swY + s(22));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 4. Top-Left Golden Ribbon Badge ("✓ PRONTO PARA RODAR") inside Hero Photo
  if (input.showBadge && input.badgeText.trim()) {
    const label = input.badgeText.trim().toUpperCase();
    const badgeH = isVertical ? s(68) : isPortrait ? s(54) : s(44);
    const badgeX = s(22);
    const badgeY = headerLeftDrop + (isVertical ? s(26) : isPortrait ? s(18) : s(14));
    const badgeFont = Math.round(badgeH * 0.44);
    const circleR = Math.round(badgeH * 0.36);

    ctx.save();
    ctx.font = `italic 900 ${badgeFont}px ${FONT_DISPLAY}`;
    const textW = ctx.measureText(label).width;
    const slant = Math.round(badgeH * 0.34);
    const pillPadL = Math.round(badgeH * 0.16);
    const badgeW = Math.min(
      width * 0.62,
      pillPadL + circleR * 2 + Math.round(badgeH * 0.24) + textW + slant + Math.round(badgeH * 0.34)
    );

    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = s(16);
    ctx.shadowOffsetY = s(5);

    const bGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
    bGrad.addColorStop(0, '#fef08a');
    bGrad.addColorStop(0.45, goldLight);
    bGrad.addColorStop(1, goldDeep);

    const leftRad = badgeH * 0.5;
    ctx.beginPath();
    ctx.moveTo(badgeX + leftRad, badgeY);
    ctx.lineTo(badgeX + badgeW, badgeY);
    ctx.lineTo(badgeX + badgeW - slant, badgeY + badgeH);
    ctx.lineTo(badgeX + leftRad, badgeY + badgeH);
    ctx.arc(badgeX + leftRad, badgeY + leftRad, leftRad, Math.PI * 0.5, Math.PI * 1.5, false);
    ctx.closePath();
    ctx.fillStyle = bGrad;
    ctx.fill();
    ctx.restore();

    const checkCx = badgeX + pillPadL + circleR;
    const checkCy = badgeY + badgeH * 0.5;
    drawCheckCircleIcon(ctx, checkCx, checkCy, circleR, '#04122d', '#fef08a');

    ctx.save();
    ctx.fillStyle = '#04122d';
    ctx.font = `italic 900 ${badgeFont}px ${FONT_DISPLAY}`;
    ctx.textBaseline = 'middle';
    const maxBadgeTextW = badgeW - (checkCx - badgeX + circleR + Math.round(badgeH * 0.24) + slant);
    let fittedFont = badgeFont;
    while (fittedFont > s(14) && ctx.measureText(label).width > maxBadgeTextW) {
      fittedFont -= 1;
      ctx.font = `italic 900 ${fittedFont}px ${FONT_DISPLAY}`;
    }
    ctx.fillText(label, checkCx + circleR + Math.round(badgeH * 0.22), checkCy + s(1));
    ctx.restore();
  }

  // 4B. Optional Top-Right High-Conversion Attention Ribbon Badge (clear of truck cab & left badge)
  if (input.attentionBadge && input.attentionBadge !== 'none') {
    drawAttentionRibbonBadge(
      ctx,
      width,
      height,
      input.attentionBadge,
      headerRightDrop + (isVertical ? s(24) : isPortrait ? s(16) : s(12))
    );
  }

  // 5. Bottom-Left Dark-Navy Angled Trapezoid Title Overlay over Hero Photo Corner
  //    (Brand white italic + HUGE Gold Model + White Traction + "Ano XXXX" + /// Golden Racing Stripes!)
  {
    const baseTrapH = isVertical ? s(258) : isPortrait ? s(198) : s(160);
    const trapH = Math.round(baseTrapH * visMode.overlayScale);
    const trapTopY = heroBottomY - trapH;
    const trapTopW = Math.round(width * (isVertical ? 0.46 : 0.47) * (visMode.id === 'foco-caminhao' ? 0.92 : 1));
    const trapBotW = Math.round(width * (isVertical ? 0.59 : 0.60) * (visMode.id === 'foco-caminhao' ? 0.92 : 1));
    const textMaxW = trapTopW - s(24);

    ctx.save();
    // Angled dark-navy polygon with subtle golden rim glow
    const trapGrad = ctx.createLinearGradient(0, trapTopY, trapBotW, heroBottomY);
    trapGrad.addColorStop(0, 'rgba(2, 11, 30, 0.97)');
    trapGrad.addColorStop(0.75, 'rgba(4, 18, 48, 0.95)');
    trapGrad.addColorStop(1, 'rgba(6, 26, 66, 0.91)');

    ctx.beginPath();
    ctx.moveTo(0, trapTopY);
    ctx.lineTo(trapTopW, trapTopY);
    ctx.lineTo(trapBotW, heroBottomY);
    ctx.lineTo(0, heroBottomY);
    ctx.closePath();
    ctx.fillStyle = trapGrad;
    ctx.fill();

    // Crisp luminous golden bevel along top & angled right edge (VW 17250 signature)
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.52)';
    ctx.lineWidth = Math.max(2, s(3));
    ctx.beginPath();
    ctx.moveTo(0, trapTopY);
    ctx.lineTo(trapTopW, trapTopY);
    ctx.lineTo(trapBotW, heroBottomY);
    ctx.stroke();

    // Crisp Typography inside the Angled Overlay
    const tx = s(24);
    let ty = trapTopY + (isVertical ? s(14) : isPortrait ? s(10) : s(8));
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = s(8);
    ctx.shadowOffsetY = s(3);

    // Line 1: Brand (Bold White Italic)
    const brandText = input.headlineParts.brandLine || '';
    if (brandText) {
      let bf = isVertical ? s(58) : isPortrait ? s(44) : s(36);
      ctx.font = `italic 900 ${bf}px ${FONT_DISPLAY}`;
      while (bf > s(22) && ctx.measureText(brandText).width > textMaxW + s(18)) {
        bf -= 2;
        ctx.font = `italic 900 ${bf}px ${FONT_DISPLAY}`;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(brandText, tx, ty);
      ty += Math.round(bf * 0.98);
    }

    // Line 2: Giant Gold Model + White Traction Suffix
    const modelText = input.headlineParts.modelHighlight || 'Oferta Especial';
    const tractText = input.headlineParts.tractionSuffix || '';
    let mf = isVertical ? s(92) : isPortrait ? s(70) : s(56);
    const tf = isVertical ? s(54) : isPortrait ? s(42) : s(34);
    const row2MaxW = trapTopW + (trapBotW - trapTopW) * 0.45 - tx - s(16);

    const tractWidth = tractText
      ? (() => {
          ctx.font = `italic 900 ${tf}px ${FONT_DISPLAY}`;
          return ctx.measureText(` ${tractText}`).width;
        })()
      : 0;

    ctx.font = `italic 900 ${mf}px ${FONT_DISPLAY}`;
    while (mf > s(28) && ctx.measureText(modelText).width > row2MaxW - tractWidth) {
      mf -= 2;
      ctx.font = `italic 900 ${mf}px ${FONT_DISPLAY}`;
    }

    const mGrad = ctx.createLinearGradient(tx, ty, tx, ty + mf);
    mGrad.addColorStop(0, '#fef08a');
    mGrad.addColorStop(0.5, goldLight);
    mGrad.addColorStop(1, goldDeep);
    ctx.fillStyle = mGrad;
    ctx.fillText(modelText, tx - s(2), ty);

    if (tractText) {
      const mW = ctx.measureText(modelText).width;
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${tf}px ${FONT_DISPLAY}`;
      ctx.fillText(` ${tractText}`, tx - s(2) + mW, ty + Math.round((mf - tf) * 0.72));
    }
    ty += Math.round(mf * 0.98);

    // Line 3: "Ano XXXX" (Bold White Italic) + /// 3 Slanted Golden Racing Stripes!
    const yearLabel = input.headlineParts.yearLine || '';
    const yf = isVertical ? s(52) : isPortrait ? s(40) : s(32);
    let stripeStartX = tx + s(12);
    const row3Y = Math.min(heroBottomY - Math.round(yf * 1.12), ty + s(2));

    if (yearLabel) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 900 ${yf}px ${FONT_DISPLAY}`;
      ctx.fillText(yearLabel, tx, row3Y);
      stripeStartX = tx + ctx.measureText(yearLabel).width + s(18);
    }

    // Draw /// 3 iconic slanted golden racing bars extending cleanly to the right edge of trapezoid
    const stripeH = Math.round(yf * 0.78);
    const stripeY = row3Y + Math.round(yf * 0.14);
    const stripeSlant = Math.round(stripeH * 0.42);
    const barW1 = isVertical ? s(18) : isPortrait ? s(14) : s(11);
    const barGap = isVertical ? s(10) : isPortrait ? s(8) : s(6);
    const barWidths = [barW1, barW1, Math.max(s(42), Math.round(trapBotW - stripeStartX - barW1 * 2 - barGap * 2 - s(26)))];

    let curX = stripeStartX;
    ctx.shadowBlur = 0;
    barWidths.forEach((bw, idx) => {
      if (bw <= 4 || curX + bw > trapBotW - s(10)) return;
      const g = ctx.createLinearGradient(curX, stripeY, curX + bw, stripeY + stripeH);
      g.addColorStop(0, '#fef08a');
      g.addColorStop(0.55, goldLight);
      g.addColorStop(1, goldDeep);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(curX + stripeSlant, stripeY);
      ctx.lineTo(curX + stripeSlant + bw, stripeY);
      // Last bar tapers smoothly with the diagonal trapezoid right edge
      const bottomRightX = idx === 2 ? Math.min(trapBotW - s(14), curX + bw + stripeSlant) : curX + bw;
      ctx.lineTo(bottomRightX, stripeY + stripeH);
      ctx.lineTo(curX, stripeY + stripeH);
      ctx.closePath();
      ctx.fill();
      curX += bw + barGap;
    });

    ctx.restore();
  }

  // 6. 3-Photo Golden-Bordered Thumbnail Strip (directly under Hero Photo)
  if (hasThumbs) {
    const thumbCount = extraPhotos.length;
    const thumbGap = isVertical ? s(18) : s(14);
    const thumbW = Math.floor((contentW - thumbGap * (thumbCount - 1)) / thumbCount);
    const thumbRadius = isVertical ? s(22) : isPortrait ? s(18) : s(14);
    const borderThick = isVertical ? s(4.5) : s(3.5);

    extraPhotos.forEach((photo, idx) => {
      const tx = pad + idx * (thumbW + thumbGap);
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
      ctx.shadowBlur = s(14);
      ctx.shadowOffsetY = s(4);
      drawRoundedRect(ctx, tx, thumbY, thumbW, thumbH, thumbRadius);
      ctx.fillStyle = '#071736';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, thumbW, thumbH, thumbRadius);
      ctx.clip();
      drawCoverImage(ctx, photo, tx, thumbY, thumbW, thumbH, 'thumbnail', 0, 0, 1, photoFilterCss);
      ctx.restore();

      // Iconic crisp golden border (#facc15)
      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, thumbW, thumbH, thumbRadius);
      ctx.strokeStyle = goldLight;
      ctx.lineWidth = borderThick;
      ctx.stroke();
      ctx.restore();
    });
  }

  // 7. Horizontal Dark-Navy Rounded Spec Bar with GOLDEN Vector Icons
  {
    const barRadius = Math.round(specBarH * 0.28);
    ctx.save();
    drawRoundedRect(ctx, pad, specY, contentW, specBarH, barRadius);
    const barGrad = ctx.createLinearGradient(pad, specY, pad, specY + specBarH);
    barGrad.addColorStop(0, 'rgba(6, 23, 56, 0.92)');
    barGrad.addColorStop(1, 'rgba(3, 13, 34, 0.96)');
    ctx.fillStyle = barGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.42)';
    ctx.lineWidth = Math.max(1.6, s(2.2));
    ctx.stroke();

    const list = input.specs.slice(0, 4);
    const iconSize = Math.round(specBarH * 0.56);
    const baseTextFont = isVertical ? s(31) : isPortrait ? s(24) : s(20);

    // Proportional column widths so longer city/implement names stay large and readable
    const displayStrings = list.map((item) => (item.subtext ? `${item.text}/${item.subtext}` : item.text));
    const weights = displayStrings.map((str) => Math.max(8, Math.min(18, str.length + 3)));
    const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;
    const colWidths = weights.map((w) => (contentW * w) / totalWeight);

    let runningColX = pad;
    list.forEach((item, idx) => {
      const colW = colWidths[idx];
      const colX = runningColX;
      runningColX += colW;
      const centerY = specY + specBarH * 0.5;

      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
        ctx.fillRect(
          Math.round(colX),
          Math.round(specY + specBarH * 0.16),
          Math.max(1.2, s(1.6)),
          Math.round(specBarH * 0.68)
        );
      }

      const iconPad = Math.max(s(8), Math.round(colW * 0.06));
      const textMaxW = Math.max(s(40), colW - iconPad * 2 - iconSize - s(10));
      const displayStr = displayStrings[idx];

      let f = baseTextFont;
      ctx.font = `700 ${f}px ${FONT_DISPLAY}`;
      const fitsSingleLine = ctx.measureText(displayStr).width <= textMaxW;

      if (fitsSingleLine || displayStr.length <= 15) {
        while (f > s(15) && ctx.measureText(displayStr).width > textMaxW) {
          f -= 1;
          ctx.font = `700 ${f}px ${FONT_DISPLAY}`;
        }
        const textW = ctx.measureText(displayStr).width;
        const groupW = iconSize + s(10) + textW;
        const startX = colX + Math.max(s(8), (colW - groupW) / 2);

        drawGoldenSpecIcon(ctx, item.icon, startX + iconSize * 0.5, centerY, iconSize, goldLight);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(displayStr, startX + iconSize + s(10), centerY + s(1));
      } else {
        // Wrap long Brazilian city names / body names cleanly on 2 balanced lines
        const twoLineFont = Math.max(s(14), Math.round(baseTextFont * 0.74));
        ctx.font = `700 ${twoLineFont}px ${FONT_DISPLAY}`;
        const lines = wrapLines(ctx, displayStr, textMaxW, 2);
        const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const groupW = iconSize + s(10) + widest;
        const startX = colX + Math.max(s(8), (colW - groupW) / 2);

        drawGoldenSpecIcon(ctx, item.icon, startX + iconSize * 0.5, centerY, iconSize, goldLight);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        if (lines.length === 2) {
          ctx.fillText(lines[0], startX + iconSize + s(10), centerY - Math.round(twoLineFont * 0.58));
          ctx.fillText(lines[1], startX + iconSize + s(10), centerY + Math.round(twoLineFont * 0.58));
        } else {
          ctx.fillText(lines[0] || displayStr, startX + iconSize + s(10), centerY);
        }
      }
    });
    ctx.restore();
  }

  // 8. Giant Slanted Yellow Price Ribbon + Right-Side Tagline & Golden Swoosh
  if (hasPrice) {
    const ribbonW = Math.round(contentW * 0.70);
    const slant = Math.round(priceRowH * 0.22);
    const radius = Math.min(s(20), Math.round(priceRowH * 0.14));

    ctx.save();
    ctx.shadowColor = 'rgba(250, 204, 21, 0.34)';
    ctx.shadowBlur = s(24);
    ctx.shadowOffsetY = s(6);

    const ribGrad = ctx.createLinearGradient(pad, priceY, pad + ribbonW, priceY + priceRowH);
    ribGrad.addColorStop(0, '#fef08a');
    ribGrad.addColorStop(0.35, goldLight);
    ribGrad.addColorStop(1, goldDeep);

    ctx.beginPath();
    ctx.moveTo(pad + slant + radius, priceY);
    ctx.lineTo(pad + ribbonW, priceY);
    ctx.lineTo(pad + ribbonW - slant, priceY + priceRowH);
    ctx.lineTo(pad, priceY + priceRowH);
    ctx.lineTo(pad + slant - s(2), priceY + radius);
    ctx.quadraticCurveTo(pad + slant + s(4), priceY, pad + slant + radius, priceY);
    ctx.closePath();
    ctx.fillStyle = ribGrad;
    ctx.fill();
    ctx.restore();

    // Subtle specular top glint on yellow price ribbon
    ctx.save();
    const hiGrad = ctx.createLinearGradient(pad + slant, priceY, pad + ribbonW, priceY);
    hiGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hiGrad.addColorStop(0.5, 'rgba(255,255,255,0.82)');
    hiGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hiGrad;
    ctx.fillRect(pad + slant + s(18), priceY + s(2), ribbonW - slant - s(44), Math.max(2, s(3)));

    // Price Typography ("R$" + HUGE dark-navy bold italic amount)
    const innerMaxW = ribbonW - slant * 1.85 - s(24);
    const prefixFont = Math.round(priceRowH * 0.34);
    let amountFont = Math.round(priceRowH * 0.72);
    const baselineY = priceY + Math.round(priceRowH * 0.77);

    if (input.pricePrefix) {
      ctx.font = `italic 900 ${prefixFont}px ${FONT_DISPLAY}`;
      const prefW = ctx.measureText(`${input.pricePrefix} `).width;
      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY}`;
      while (amountFont > s(26) && ctx.measureText(input.priceAmount).width > innerMaxW - prefW) {
        amountFont -= 2;
        ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY}`;
      }
      const totalW = prefW + ctx.measureText(input.priceAmount).width;
      const startX = pad + slant * 0.75 + Math.max(s(8), (ribbonW - slant * 1.45 - totalW) / 2);

      ctx.fillStyle = '#04122d';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `italic 900 ${prefixFont}px ${FONT_DISPLAY}`;
      ctx.fillText(input.pricePrefix, startX, baselineY - Math.round(amountFont * 0.13));

      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY}`;
      ctx.fillText(input.priceAmount, startX + prefW, baselineY);
    } else {
      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY}`;
      while (amountFont > s(24) && ctx.measureText(input.priceAmount).width > innerMaxW) {
        amountFont -= 2;
        ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY}`;
      }
      ctx.fillStyle = '#04122d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(input.priceAmount, pad + ribbonW / 2, priceY + priceRowH * 0.52);
    }
    ctx.restore();

    // Right-Side Trust Tagline + Golden Swoosh ("Qualidade e / procedência em / um só lugar!")
    const tagLeftX = pad + ribbonW + s(4);
    const tagCenterX = tagLeftX + Math.round((width - pad - tagLeftX) / 2);
    const tagMaxW = width - pad - tagLeftX - s(8);
    const tagFont = isVertical ? s(33) : isPortrait ? s(24) : s(20);

    let line1 = input.taglineLines?.[0] || 'Qualidade e';
    let line2 = input.taglineLines?.[1] || 'procedência em';
    let line3 = input.taglineLines?.[2] || 'um só lugar!';

    if (input.showQuickCaption && input.quickCaption?.trim()) {
      ctx.font = `italic 800 ${Math.round(tagFont * 0.84)}px ${FONT_DISPLAY}`;
      const wrapped = wrapLines(ctx, input.quickCaption.trim(), tagMaxW, 3);
      if (wrapped.length >= 1) {
        line1 = wrapped[0] || '';
        line2 = wrapped[1] || '';
        line3 = wrapped[2] || 'Consulte agora!';
      }
    }

    ctx.save();
    // Subtle angled separator edge right of the price ribbon
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.32)';
    ctx.lineWidth = Math.max(1.5, s(2));
    ctx.beginPath();
    ctx.moveTo(pad + ribbonW + s(18), priceY + s(4));
    ctx.lineTo(pad + ribbonW - slant + s(18), priceY + priceRowH - s(4));
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const drawFittedTag = (text: string, yPos: number, color: string, weight: number) => {
      if (!text) return;
      let tf = tagFont;
      ctx.font = `italic ${weight} ${tf}px ${FONT_DISPLAY}`;
      while (tf > s(13) && ctx.measureText(text).width > tagMaxW) {
        tf -= 1;
        ctx.font = `italic ${weight} ${tf}px ${FONT_DISPLAY}`;
      }
      ctx.fillStyle = color;
      ctx.fillText(text, tagCenterX, yPos);
    };

    drawFittedTag(line1, priceY + Math.round(priceRowH * 0.22), '#ffffff', 800);
    drawFittedTag(line2, priceY + Math.round(priceRowH * 0.45), '#ffffff', 800);
    drawFittedTag(line3, priceY + Math.round(priceRowH * 0.69), goldLight, 900);

    // Golden curved underline swoosh
    const swY = priceY + Math.round(priceRowH * 0.90);
    const swStartX = tagLeftX + s(6);
    const swEndX = width - pad - s(6);
    const swGrad = ctx.createLinearGradient(swStartX, swY, swEndX, swY - s(10));
    swGrad.addColorStop(0, goldDeep);
    swGrad.addColorStop(0.55, goldLight);
    swGrad.addColorStop(1, '#fef08a');
    ctx.strokeStyle = swGrad;
    ctx.lineWidth = Math.max(2.5, s(5));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(swStartX, swY + s(3));
    ctx.quadraticCurveTo((swStartX + swEndX) / 2, swY - s(12), swEndX, swY - s(6));
    ctx.stroke();
    ctx.restore();
  } else {
    // Slim high-contrast tagline bar when user chooses to hide price
    const bannerText =
      input.showQuickCaption && input.quickCaption?.trim()
        ? input.quickCaption.trim()
        : 'Qualidade e procedência em um só lugar — Consulte condições!';
    ctx.save();
    drawRoundedRect(ctx, pad, priceY, contentW, priceRowH, Math.round(priceRowH * 0.3));
    ctx.fillStyle = 'rgba(10, 32, 78, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = Math.max(1.5, s(2));
    ctx.stroke();

    let bf = isVertical ? s(28) : isPortrait ? s(22) : s(18);
    ctx.font = `italic 800 ${bf}px ${FONT_DISPLAY}`;
    while (bf > s(13) && ctx.measureText(bannerText).width > contentW - s(36)) {
      bf -= 1;
      ctx.font = `italic 800 ${bf}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = goldLight;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bannerText, pad + contentW / 2, priceY + priceRowH / 2 + s(1));
    ctx.restore();
  }

  // 9. Glossy Emerald-Green WhatsApp Pill CTA + Golden-Bordered White QR Code Card
  {
    const qrBoxSize = hasQr ? ctaH : 0;
    const ctaGap = hasQr ? (isVertical ? s(24) : s(18)) : 0;
    const pillW = hasQr ? contentW - qrBoxSize - ctaGap : contentW;
    const pillRadius = Math.round(ctaH * 0.5);

    ctx.save();
    ctx.shadowColor = 'rgba(22, 163, 74, 0.46)';
    ctx.shadowBlur = s(22);
    ctx.shadowOffsetY = s(7);

    const waGrad = ctx.createLinearGradient(pad, ctaY, pad, ctaY + ctaH);
    waGrad.addColorStop(0, '#22c55e');
    waGrad.addColorStop(0.52, '#16a34a');
    waGrad.addColorStop(1, '#15803d');
    drawRoundedRect(ctx, pad, ctaY, pillW, ctaH, pillRadius);
    ctx.fillStyle = waGrad;
    ctx.fill();
    ctx.restore();

    // Inner specular top gloss highlight on WhatsApp pill
    ctx.save();
    drawRoundedRect(ctx, pad, ctaY, pillW, ctaH, pillRadius);
    ctx.clip();
    const glossGrad = ctx.createLinearGradient(pad, ctaY, pad, ctaY + ctaH * 0.52);
    glossGrad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    glossGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glossGrad;
    ctx.fillRect(pad, ctaY, pillW, ctaH * 0.52);
    ctx.restore();

    // Crisp luminous lime-green outer rim
    ctx.save();
    drawRoundedRect(ctx, pad, ctaY, pillW, ctaH, pillRadius);
    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = Math.max(2, s(3));
    ctx.stroke();

    // WhatsApp speech-bubble icon on left
    const iconRadius = Math.round(ctaH * 0.34);
    const iconCx = pad + Math.round(ctaH * 0.62);
    const iconCy = ctaY + ctaH * 0.5;
    drawWhatsAppBubbleIcon(ctx, iconCx, iconCy, iconRadius);

    // Crisp Bold White CTA Typography
    const textAreaLeft = iconCx + iconRadius + Math.round(ctaH * 0.22);
    const textAreaW = pad + pillW - textAreaLeft - Math.round(ctaH * 0.35);
    const ctaLine1 = input.showWhatsapp ? 'Entre em contato' : 'Veja fotos e detalhes';
    const ctaLine2 = input.showWhatsapp ? 'pelo WhatsApp' : 'no anúncio completo';
    const hasPhoneSubtitle = Boolean(input.showWhatsapp && input.whatsappText.trim());

    let f1 = Math.round(ctaH * (hasPhoneSubtitle ? 0.275 : 0.315));
    let f2 = Math.round(ctaH * (hasPhoneSubtitle ? 0.245 : 0.29));
    ctx.font = `900 ${f1}px ${FONT_DISPLAY}`;
    while (f1 > s(16) && ctx.measureText(ctaLine1).width > textAreaW) {
      f1 -= 1;
      ctx.font = `900 ${f1}px ${FONT_DISPLAY}`;
    }

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textCenterX = textAreaLeft + textAreaW * 0.48;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
    ctx.shadowBlur = s(6);
    ctx.shadowOffsetY = s(2);

    if (hasPhoneSubtitle) {
      ctx.font = `900 ${f1}px ${FONT_DISPLAY}`;
      ctx.fillText(ctaLine1, textCenterX, ctaY + ctaH * 0.30);

      ctx.font = `800 ${f2}px ${FONT_DISPLAY}`;
      while (f2 > s(14) && ctx.measureText(ctaLine2).width > textAreaW) {
        f2 -= 1;
        ctx.font = `800 ${f2}px ${FONT_DISPLAY}`;
      }
      ctx.fillText(ctaLine2, textCenterX, ctaY + ctaH * 0.58);

      const phoneFont = Math.max(s(14), Math.round(ctaH * 0.165));
      ctx.font = `800 ${phoneFont}px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#dcfce7';
      ctx.fillText(input.whatsappText.trim(), textCenterX, ctaY + ctaH * 0.83);
    } else {
      ctx.font = `900 ${f1}px ${FONT_DISPLAY}`;
      ctx.fillText(ctaLine1, textCenterX, ctaY + ctaH * 0.36);
      ctx.font = `800 ${f2}px ${FONT_DISPLAY}`;
      ctx.fillText(ctaLine2, textCenterX, ctaY + ctaH * 0.68);
    }
    ctx.restore();

    // Right: Crisp White QR Code Card with Iconic Golden Border (#facc15)
    if (hasQr && input.qrImage) {
      const qx = pad + pillW + ctaGap;
      const qy = ctaY;
      const qRadius = isVertical ? s(22) : isPortrait ? s(18) : s(14);
      const qPad = Math.max(s(8), Math.round(qrBoxSize * 0.075));

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
      ctx.shadowBlur = s(16);
      ctx.shadowOffsetY = s(5);
      drawRoundedRect(ctx, qx, qy, qrBoxSize, qrBoxSize, qRadius);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        input.qrImage,
        qx + qPad,
        qy + qPad,
        qrBoxSize - qPad * 2,
        qrBoxSize - qPad * 2
      );
      ctx.restore();

      // Golden border frame around QR code
      ctx.save();
      drawRoundedRect(ctx, qx, qy, qrBoxSize, qrBoxSize, qRadius);
      ctx.strokeStyle = goldLight;
      ctx.lineWidth = Math.max(3, s(4.5));
      ctx.stroke();
      ctx.restore();
    }
  }

  // 10. Bottom 3-Pillar Trust Bar with GOLDEN Icons + Sweeping Bottom-Right Golden Diagonal Stripe
  {
    const topLineY = footerTopY + s(4);
    ctx.save();
    const divGrad = ctx.createLinearGradient(0, topLineY, width, topLineY);
    divGrad.addColorStop(0, 'rgba(56, 189, 248, 0.15)');
    divGrad.addColorStop(0.45, 'rgba(96, 165, 250, 0.78)');
    divGrad.addColorStop(0.85, 'rgba(56, 189, 248, 0.35)');
    divGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.strokeStyle = divGrad;
    ctx.lineWidth = Math.max(2, s(2.8));
    ctx.beginPath();
    ctx.moveTo(0, topLineY + s(4));
    ctx.quadraticCurveTo(width * 0.46, topLineY - s(6), width * 0.92, topLineY + s(6));
    ctx.stroke();
    ctx.restore();

    // Trust pillars reside cleanly in left 83% safe zone so the bottom-right gold ribbon NEVER overlaps text
    const safeTrustRightX = Math.round(width * 0.835);
    const trustW = safeTrustRightX - pad;
    const trustCenterY = footerTopY + Math.round(footerH * 0.54);
    const iconSize = Math.round(footerH * 0.48);
    const fontSize = isVertical ? s(24) : isPortrait ? s(19.5) : s(16.5);

    const pillars: readonly {
      icon: 'handshake' | 'shield' | 'pin';
      line1: string;
      line2: string;
      weight: number;
    }[] = [
      { icon: 'handshake', line1: 'Negociação', line2: 'Segura', weight: 0.30 },
      { icon: 'shield', line1: 'Veículos', line2: 'Revisados', weight: 0.30 },
      { icon: 'pin', line1: 'Atendimento', line2: 'em Todo o Brasil', weight: 0.40 },
    ];

    let curX = pad;
    pillars.forEach((p, idx) => {
      const colW = Math.round(trustW * p.weight);

      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.fillRect(
          curX - s(4),
          Math.round(footerTopY + footerH * 0.24),
          Math.max(1.2, s(1.6)),
          Math.round(footerH * 0.56)
        );
      }

      const iconCx = curX + Math.round(iconSize * 0.62);
      drawTrustFooterIcon(ctx, p.icon, iconCx, trustCenterY, iconSize, goldLight);

      const textX = iconCx + Math.round(iconSize * 0.68);
      const maxTextW = Math.max(s(80), curX + colW - textX - s(8));
      let tf = fontSize;
      ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
      while (
        tf > s(12) &&
        (ctx.measureText(p.line1).width > maxTextW || ctx.measureText(p.line2).width > maxTextW)
      ) {
        tf -= 1;
        ctx.font = `700 ${tf}px ${FONT_DISPLAY}`;
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.line1, textX, trustCenterY - Math.round(tf * 0.58));
      ctx.fillText(p.line2, textX, trustCenterY + Math.round(tf * 0.62));

      curX += colW;
    });

    // Sweeping bottom-right diagonal golden corner stripe + royal-blue wedge (strictly in far right corner!)
    ctx.save();
    const cornerTopY = footerTopY - s(12);
    const goldRibbonGrad = ctx.createLinearGradient(width * 0.82, height, width, cornerTopY);
    goldRibbonGrad.addColorStop(0, goldDeep);
    goldRibbonGrad.addColorStop(0.55, goldLight);
    goldRibbonGrad.addColorStop(1, '#fef08a');

    // Outer royal-blue diagonal accent glow behind gold ribbon
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(width * 0.805, height);
    ctx.lineTo(width, cornerTopY - s(16));
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Primary crisp golden diagonal ribbon
    ctx.fillStyle = goldRibbonGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.84, height);
    ctx.lineTo(width, cornerTopY + s(8));
    ctx.lineTo(width, cornerTopY + s(58));
    ctx.lineTo(width * 0.895, height);
    ctx.closePath();
    ctx.fill();

    // Deep-navy inner corner wedge
    ctx.fillStyle = '#031130';
    ctx.beginPath();
    ctx.moveTo(width * 0.895, height);
    ctx.lineTo(width, cornerTopY + s(58));
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}
