import {
  drawTruckSpecVectorIcon,
  type TruckSpecIconKind,
} from './truckSpecIcons';
import { drawSmartCenteredPhoto } from './smartPhotoFraming';
import {
  getTruckVisibilityModeSpec,
  computeTruckPhotoFilterCss,
  sanitizePhotoAdjustment,
  getAttentionBadgeSpec,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
  type PhotoFrameAdjustment,
} from '../creative/truckVisibilityEnhance';
import {
  FONT_DISPLAY_HEAVY,
  FONT_BODY,
  fitTextSize,
  fitTextWithEllipsis,
  wrapBalancedTwoLines,
  computeProportionalColWidths,
  allocateHorizontalSlot,
  drawRoundedRectPath,
} from './canvasThemePrimitives';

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
  heroAdjustment?: PhotoFrameAdjustment;
  extraPhotoAdjustments?: PhotoFrameAdjustment[];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  drawRoundedRectPath(ctx, x, y, w, h, r);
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

  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, Math.PI * 0.82, Math.PI * 2.58, false);
  ctx.lineTo(-radius * 0.88, radius * 0.86);
  ctx.closePath();
  ctx.stroke();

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
  glow.addColorStop(0, `${goldLight}35`);
  glow.addColorStop(0.65, 'rgba(56, 189, 248, 0.16)');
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

function drawQrSparks(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  centerY: number,
  size: number,
  goldLight: string
): void {
  ctx.save();
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = Math.max(2, size * 0.1);
  ctx.lineCap = 'round';
  const rays = [
    { angle: -0.52, r0: 0.14, r1: 0.44 },
    { angle: -0.14, r0: 0.16, r1: 0.54 },
    { angle: 0.24, r0: 0.16, r1: 0.48 },
    { angle: 0.62, r0: 0.14, r1: 0.4 },
  ];
  for (const r of rays) {
    ctx.beginPath();
    ctx.moveTo(rightX + Math.cos(r.angle) * size * r.r0, centerY + Math.sin(r.angle) * size * r.r0);
    ctx.lineTo(rightX + Math.cos(r.angle) * size * r.r1, centerY + Math.sin(r.angle) * size * r.r1);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders the flagship Dealership Poster ("Concessionária Premium")
 * calibrated seamlessly across 1:1 (1080×1080), 4:5 (1080×1350), and 9:16 (1080×1920):
 * sweeping curved royal-blue header, Outfit 900 typography, floating slanted status pill,
 * clean 3-thumb gallery, proportional gold-icon spec bar, folded slanted gold price ribbon,
 * floating right value lockup, emerald WhatsApp CTA + QR spark card, and 3-pillar trust bar.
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
  const heroAdj = sanitizePhotoAdjustment(
    input.heroAdjustment ?? {
      zoom: input.photoZoom,
      offsetX: input.photoOffsetX,
      offsetY: input.photoOffsetY,
    }
  );

  // Calibrated vertical zone budgets across 1:1, 4:5, and 9:16
  const baseHeaderH = isVertical ? s(192) : isPortrait ? s(146) : s(118);
  const headerH = Math.round(baseHeaderH * (visMode.id === 'foco-caminhao' ? 0.9 : 1));
  const curveDrop = Math.round(headerH * 0.14);
  const footerH = isVertical ? s(110) : isPortrait ? s(84) : s(70);
  const ctaH = isVertical ? s(134) : isPortrait ? s(98) : s(78);
  const priceRowH = hasPrice
    ? isVertical
      ? s(148)
      : isPortrait
        ? s(108)
        : s(86)
    : isVertical
      ? s(66)
      : isPortrait
        ? s(50)
        : s(42);
  const specBarH = isVertical ? s(84) : isPortrait ? s(64) : s(50);
  const thumbH = hasThumbs
    ? isVertical
      ? s(180)
      : isPortrait
        ? s(130)
        : s(100)
    : 0;
  const titleDockH = isVertical ? s(144) : isPortrait ? s(112) : s(94);

  const gapFooter = isVertical ? s(14) : isPortrait ? s(10) : s(8);
  const gapCta = isVertical ? s(16) : isPortrait ? s(12) : s(8);
  const gapPrice = isVertical ? s(16) : isPortrait ? s(12) : s(8);
  const gapSpec = isVertical ? s(14) : isPortrait ? s(10) : s(8);
  const gapThumb = hasThumbs ? (isVertical ? s(14) : isPortrait ? s(10) : s(8)) : 0;
  const gapTitle = isVertical ? s(10) : s(6);

  const footerTopY = height - footerH;
  const ctaY = footerTopY - gapFooter - ctaH;
  const priceY = ctaY - gapCta - priceRowH;
  const specY = priceY - gapPrice - specBarH;
  const thumbY = hasThumbs ? specY - gapSpec - thumbH : specY - gapSpec;
  const titleTopY = (hasThumbs ? thumbY - gapThumb : specY - gapSpec) - titleDockH;
  const heroBottomY = titleTopY - gapTitle;
  const heroTopY = headerH - Math.round(curveDrop * 0.72);
  const heroH = Math.max(s(240), heroBottomY - heroTopY);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Deep Midnight-Royal Navy Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#030b1f');
  bgGrad.addColorStop(0.5, '#071a42');
  bgGrad.addColorStop(1, '#02091a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle vibrant cobalt showroom aura behind lower dock
  const lowerGlow = ctx.createRadialGradient(
    width * 0.42,
    priceY + priceRowH * 0.45,
    s(30),
    width * 0.42,
    priceY + priceRowH * 0.45,
    width * 0.72
  );
  lowerGlow.addColorStop(0, 'rgba(37, 99, 235, 0.34)');
  lowerGlow.addColorStop(1, 'rgba(2, 9, 26, 0)');
  ctx.fillStyle = lowerGlow;
  ctx.fillRect(0, heroBottomY, width, height - heroBottomY);

  // 2. Hero Truck Photo Stage (drawn cleanly behind the sweeping header curve edge)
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
      heroAdj.offsetX,
      heroAdj.offsetY,
      heroAdj.zoom,
      photoFilterCss
    );
    if (visMode.spotlightStrength > 0) {
      const spotGrad = ctx.createRadialGradient(
        width * 0.52,
        heroTopY + heroH * 0.48,
        s(30),
        width * 0.52,
        heroTopY + heroH * 0.48,
        width * 0.65
      );
      spotGrad.addColorStop(0, `rgba(255, 255, 255, ${(visMode.spotlightStrength * 0.2).toFixed(3)})`);
      spotGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, heroTopY, width, heroH);
    }
    // Subtle dark gradient along bottom edge of photo into title dock
    const botFeather = ctx.createLinearGradient(0, heroBottomY - s(54), 0, heroBottomY);
    botFeather.addColorStop(0, 'rgba(2, 10, 28, 0)');
    botFeather.addColorStop(1, 'rgba(2, 10, 28, 0.76)');
    ctx.fillStyle = botFeather;
    ctx.fillRect(0, heroBottomY - s(54), width, s(54));
  } else {
    const phGrad = ctx.createLinearGradient(0, heroTopY, width, heroBottomY);
    phGrad.addColorStop(0, '#0f2d66');
    phGrad.addColorStop(1, '#061534');
    ctx.fillStyle = phGrad;
    ctx.fillRect(0, heroTopY, width, heroH);
  }
  ctx.restore();

  // Subtle metallic hairline between photo & title dock
  const heroSepGrad = ctx.createLinearGradient(0, heroBottomY, width, heroBottomY);
  heroSepGrad.addColorStop(0, goldLight);
  heroSepGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.78)');
  heroSepGrad.addColorStop(1, 'rgba(37, 99, 235, 0.28)');
  ctx.fillStyle = heroSepGrad;
  ctx.fillRect(0, heroBottomY - Math.max(2, s(2.5)), width, Math.max(2, s(2.5)));

  // 3. Signature Curved Royal-Blue Dealership Header + Cobalt Radial Glow + Gold Curve Rim
  const buildHeaderWavePath = (dropDelta = 0) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, headerH - Math.round(curveDrop * 0.55) + dropDelta);
    ctx.bezierCurveTo(
      width * 0.66,
      headerH + curveDrop + dropDelta,
      width * 0.34,
      headerH + Math.round(curveDrop * 0.35) + dropDelta,
      0,
      headerH - Math.round(curveDrop * 0.72) + dropDelta
    );
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = s(18);
  ctx.shadowOffsetY = s(6);
  buildHeaderWavePath(0);
  const hdrGrad = ctx.createLinearGradient(0, 0, width, headerH);
  hdrGrad.addColorStop(0, '#041232');
  hdrGrad.addColorStop(0.45, '#0b3286');
  hdrGrad.addColorStop(1, '#05153b');
  ctx.fillStyle = hdrGrad;
  ctx.fill();
  ctx.restore();

  // Inner header lighting (vibrant cobalt halo + sleek angled light ray)
  ctx.save();
  buildHeaderWavePath(0);
  ctx.clip();

  const headerGlow = ctx.createRadialGradient(
    width * 0.42,
    headerH * 0.45,
    s(12),
    width * 0.42,
    headerH * 0.45,
    width * 0.5
  );
  headerGlow.addColorStop(0, 'rgba(59, 130, 246, 0.55)');
  headerGlow.addColorStop(1, 'rgba(59, 130, 246, 0)');
  ctx.fillStyle = headerGlow;
  ctx.fillRect(0, 0, width, headerH + curveDrop);

  const beamGrad = ctx.createLinearGradient(width * 0.48, 0, width * 0.78, headerH);
  beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  beamGrad.addColorStop(0.5, 'rgba(147, 197, 253, 0.16)');
  beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(width * 0.58, 0);
  ctx.lineTo(width * 0.74, 0);
  ctx.lineTo(width * 0.62, headerH + curveDrop);
  ctx.lineTo(width * 0.46, headerH + curveDrop);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp glowing golden-to-cyan curve rim along header bottom
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, headerH - Math.round(curveDrop * 0.72));
  ctx.bezierCurveTo(
    width * 0.34,
    headerH + Math.round(curveDrop * 0.35),
    width * 0.66,
    headerH + curveDrop,
    width,
    headerH - Math.round(curveDrop * 0.55)
  );
  const arcStroke = ctx.createLinearGradient(0, headerH, width, headerH);
  arcStroke.addColorStop(0, goldLight);
  arcStroke.addColorStop(0.52, '#fef08a');
  arcStroke.addColorStop(1, 'rgba(56, 189, 248, 0.85)');
  ctx.strokeStyle = arcStroke;
  ctx.lineWidth = Math.max(2.5, s(3.6));
  ctx.stroke();
  ctx.restore();

  // 3A. Header Left: 3D Truck+Brazil Sticker Logo + Heavy Italicized Wordmark
  const logoSize = Math.round(headerH * 0.76);
  const logoX = pad;
  const logoY = Math.round((headerH - logoSize) * 0.44);

  if (input.customLogoImg) {
    const cBox = Math.round(logoSize * 0.88);
    const cY = Math.round((headerH - cBox) * 0.44);
    ctx.save();
    drawRoundedRect(ctx, logoX, cY, cBox, cBox, s(14));
    ctx.clip();
    drawCoverImage(ctx, input.customLogoImg, logoX, cY, cBox, cBox, 'thumbnail');
    ctx.restore();
    drawRoundedRect(ctx, logoX, cY, cBox, cBox, s(14));
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.62)';
    ctx.lineWidth = Math.max(1.5, s(2));
    ctx.stroke();
  } else if (input.brandLogoImg) {
    drawStickerLogo(ctx, input.brandLogoImg, logoX, logoY, logoSize, goldLight);
  } else {
    drawFallbackTruckMark(ctx, logoX, logoY + s(4), Math.round(logoSize * 0.9), goldLight);
  }

  const wmX = logoX + logoSize + s(14);
  const rightLockupReserve = Math.round(width * 0.31);
  const { availableWidth: wmAvailW } = allocateHorizontalSlot(
    wmX,
    rightLockupReserve + pad,
    width,
    s(14)
  );
  const wmMaxW = Math.max(s(170), wmAvailW);
  const startWm1 = isVertical ? s(50) : isPortrait ? s(39) : s(32);
  const startWm2 = isVertical ? s(54) : isPortrait ? s(42) : s(34);
  const subFont = isVertical ? s(19) : isPortrait ? s(15) : s(12.5);

  const hasLine2 = Boolean(input.wordmark.line2?.trim());
  const fittedWm1 = fitTextSize(
    ctx,
    input.wordmark.line1,
    wmMaxW,
    startWm1,
    s(19),
    900,
    true,
    FONT_DISPLAY_HEAVY
  );
  const fittedWm2 = hasLine2
    ? fitTextSize(ctx, input.wordmark.line2, wmMaxW, startWm2, s(19), 900, true, FONT_DISPLAY_HEAVY)
    : 0;

  const blockH = hasLine2
    ? Math.round(fittedWm1 * 0.94 + fittedWm2 * 0.98 + subFont * 1.32)
    : Math.round(fittedWm1 * 1.08 + subFont * 1.32);
  const wmTopY = Math.max(s(8), Math.round((headerH - blockH) * 0.44));

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = s(6);
  ctx.shadowOffsetY = s(2);

  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${fittedWm1}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText(input.wordmark.line1, wmX, wmTopY);

  if (hasLine2) {
    const l2Y = wmTopY + Math.round(fittedWm1 * 0.92);
    ctx.font = `italic 900 ${fittedWm2}px ${FONT_DISPLAY_HEAVY}`;
    const l2Grad = ctx.createLinearGradient(wmX, l2Y, wmX, l2Y + fittedWm2);
    l2Grad.addColorStop(0, '#fef9c3');
    l2Grad.addColorStop(0.5, goldLight);
    l2Grad.addColorStop(1, goldDeep);
    ctx.fillStyle = l2Grad;
    ctx.fillText(input.wordmark.line2, wmX, l2Y);
  }

  const subY =
    wmTopY +
    (hasLine2
      ? Math.round(fittedWm1 * 0.92 + fittedWm2 * 1.0)
      : Math.round(fittedWm1 * 1.08));
  ctx.fillStyle = '#e2e8f0';
  const subFitted = fitTextSize(
    ctx,
    'Compra • Venda • Troca',
    wmMaxW,
    subFont,
    s(10.5),
    700,
    true,
    FONT_BODY
  );
  ctx.font = `italic 700 ${subFitted}px ${FONT_BODY}`;
  ctx.fillText('Compra • Venda • Troca', wmX, subY);
  ctx.restore();

  // 3B. Header Right: Angled Editorial Tagline with Curved Gold Underline Swoosh (matches reference)
  {
    const rightCenterX = width - pad - Math.round(rightLockupReserve * 0.46);
    const rightCenterY = Math.round(headerH * 0.46);
    const maxRWidth = rightLockupReserve - s(10);
    const rF1 = fitTextSize(
      ctx,
      'As melhores',
      maxRWidth,
      isVertical ? s(29) : isPortrait ? s(23) : s(19),
      s(12),
      800,
      true,
      FONT_DISPLAY_HEAVY
    );
    const rF2 = fitTextSize(
      ctx,
      'ofertas do Brasil!',
      maxRWidth,
      isVertical ? s(31) : isPortrait ? s(24) : s(20),
      s(12.5),
      900,
      true,
      FONT_DISPLAY_HEAVY
    );

    ctx.save();
    ctx.translate(rightCenterX, rightCenterY);
    ctx.rotate((-3 * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = s(6);
    ctx.shadowOffsetY = s(2);

    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 800 ${rF1}px ${FONT_DISPLAY_HEAVY}`;
    ctx.fillText('As melhores', 0, -Math.round(rF2 * 0.62));

    ctx.fillStyle = goldLight;
    ctx.font = `italic 900 ${rF2}px ${FONT_DISPLAY_HEAVY}`;
    ctx.fillText('ofertas do Brasil!', 0, Math.round(rF2 * 0.34));

    // Curved gold swoosh underline beneath tagline
    const arcW = Math.min(maxRWidth * 0.94, ctx.measureText('ofertas do Brasil!').width * 1.04);
    const arcY = Math.round(rF2 * 1.02);
    ctx.shadowBlur = 0;
    const swGrad = ctx.createLinearGradient(-arcW / 2, arcY, arcW / 2, arcY);
    swGrad.addColorStop(0, goldDeep);
    swGrad.addColorStop(0.5, '#fef08a');
    swGrad.addColorStop(1, goldLight);
    ctx.strokeStyle = swGrad;
    ctx.lineWidth = Math.max(2.5, s(4.5));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-arcW * 0.48, arcY + s(3));
    ctx.quadraticCurveTo(0, arcY - s(6), arcW * 0.48, arcY - s(1));
    ctx.stroke();
    ctx.restore();
  }

  // 3C. Floating Slanted Status Kicker Pill tucked neatly in top-left of photo stage (below curved header)
  if (input.showBadge && input.badgeText.trim() && visMode.id !== 'foco-caminhao') {
    const label = input.badgeText.trim().toUpperCase();
    const chipH = isVertical ? s(52) : isPortrait ? s(40) : s(34);
    const circleR = Math.round(chipH * 0.34);
    const bFont = Math.max(s(12), Math.round(chipH * 0.46));
    const fittedBadge = fitTextWithEllipsis(
      ctx,
      label,
      width * 0.46 - circleR * 2 - s(36),
      bFont,
      s(11),
      900,
      true,
      FONT_DISPLAY_HEAVY
    );
    ctx.save();
    ctx.font = `italic 900 ${fittedBadge.fontSize}px ${FONT_DISPLAY_HEAVY}`;
    const textW = ctx.measureText(fittedBadge.text).width;
    const slant = Math.round(chipH * 0.28);
    const chipW = circleR * 2 + textW + s(34) + slant;
    const bx = pad;
    const by = heroTopY + curveDrop + s(12);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = s(12);
    ctx.shadowOffsetY = s(4);
    const chipGrad = ctx.createLinearGradient(bx, by, bx + chipW, by + chipH);
    chipGrad.addColorStop(0, '#fef08a');
    chipGrad.addColorStop(0.55, goldLight);
    chipGrad.addColorStop(1, goldDeep);
    ctx.beginPath();
    ctx.moveTo(bx + slant, by);
    ctx.lineTo(bx + chipW, by);
    ctx.lineTo(bx + chipW - slant, by + chipH);
    ctx.lineTo(bx, by + chipH);
    ctx.closePath();
    ctx.fillStyle = chipGrad;
    ctx.fill();
    ctx.restore();

    const checkCx = bx + slant * 0.55 + circleR + s(6);
    const cy = by + chipH / 2;
    drawCheckCircleIcon(ctx, checkCx, cy, circleR, '#04122d', '#fef08a');
    ctx.save();
    ctx.fillStyle = '#04122d';
    ctx.font = `italic 900 ${fittedBadge.fontSize}px ${FONT_DISPLAY_HEAVY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fittedBadge.text, checkCx + circleR + s(8), cy + s(0.5));
    ctx.restore();
  }

  // 4. Dedicated Vehicle Title Dock (Brand + Outfit 900 Gold Model + Traction + Year Pill + /// Stripes)
  {
    const row1H = Math.round(titleDockH * 0.28);
    const row1CenterY = titleTopY + Math.round(row1H * 0.5);
    let curBadgeX = pad;
    const chipH = Math.max(s(22), Math.round(row1H * 0.86));
    const chipY = row1CenterY - chipH / 2;

    // Show attention badge or compact status chip cleanly in dock row1
    const attSpec = getAttentionBadgeSpec(input.attentionBadge);
    if (attSpec.id !== 'none' && attSpec.ribbonText) {
      const aFont = Math.max(s(12), Math.round(chipH * 0.46));
      ctx.save();
      ctx.font = `800 ${aFont}px ${FONT_DISPLAY_HEAVY}`;
      const tW = ctx.measureText(attSpec.ribbonText).width;
      const chipW = Math.min(contentW * 0.42, tW + s(26));
      const aGrad = ctx.createLinearGradient(curBadgeX, chipY, curBadgeX + chipW, chipY + chipH);
      aGrad.addColorStop(0, attSpec.bgStart);
      aGrad.addColorStop(1, attSpec.bgEnd);
      drawRoundedRect(ctx, curBadgeX, chipY, chipW, chipH, s(8));
      ctx.fillStyle = aGrad;
      ctx.fill();
      ctx.strokeStyle = attSpec.borderColor;
      ctx.lineWidth = Math.max(1.2, s(1.6));
      ctx.stroke();

      ctx.fillStyle = attSpec.textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(attSpec.ribbonText, curBadgeX + chipW / 2, row1CenterY + s(0.5));
      ctx.restore();
      curBadgeX += chipW + s(10);
    } else if (visMode.id === 'foco-caminhao' && input.showBadge && input.badgeText.trim()) {
      const label = input.badgeText.trim().toUpperCase();
      const bFont = Math.max(s(11.5), Math.round(chipH * 0.44));
      ctx.save();
      ctx.font = `800 ${bFont}px ${FONT_DISPLAY_HEAVY}`;
      const chipW = Math.min(contentW * 0.44, ctx.measureText(label).width + s(26));
      drawRoundedRect(ctx, curBadgeX, chipY, chipW, chipH, s(8));
      ctx.fillStyle = goldLight;
      ctx.fill();
      ctx.fillStyle = '#04122d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, curBadgeX + chipW / 2, row1CenterY + s(0.5));
      ctx.restore();
      curBadgeX += chipW + s(10);
    }

    const brandText = (input.headlineParts.brandLine || '').trim().toUpperCase();
    const yearLabel = (input.headlineParts.yearLine || '').trim();
    const yearReserve = yearLabel ? s(180) : 0;

    // 4A. Brand Eyebrow on Left
    if (brandText) {
      const brandY = curBadgeX === pad ? titleTopY + s(6) : titleTopY + row1H + s(2);
      const brandFont = isVertical ? s(34) : isPortrait ? s(26) : s(22);
      const { availableWidth: brandMaxW } = allocateHorizontalSlot(
        pad,
        yearReserve,
        width - pad,
        s(16)
      );
      const fittedBrand = fitTextSize(
        ctx,
        brandText,
        Math.max(s(180), brandMaxW),
        brandFont,
        s(15),
        800,
        true,
        FONT_DISPLAY_HEAVY
      );
      ctx.save();
      ctx.fillStyle = '#f8fafc';
      ctx.font = `italic 800 ${fittedBrand}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(brandText, pad, brandY);
      ctx.restore();
    }

    // 4B. Right Year Pill
    if (yearLabel) {
      const yFont = Math.max(s(15), Math.round(chipH * 0.56));
      ctx.save();
      ctx.font = `italic 900 ${yFont}px ${FONT_DISPLAY_HEAVY}`;
      const yText = yearLabel.toUpperCase();
      const yPillW = ctx.measureText(yText).width + s(28);
      const yPillX = width - pad - yPillW;
      drawRoundedRect(ctx, yPillX, chipY, yPillW, chipH, s(8));
      ctx.fillStyle = 'rgba(13, 38, 92, 0.94)';
      ctx.fill();
      ctx.strokeStyle = `${goldLight}88`;
      ctx.lineWidth = Math.max(1.2, s(1.6));
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(yText, yPillX + yPillW / 2, row1CenterY + s(0.5));
      ctx.restore();
    }

    // 4C. Main Model Highlight (heavy metallic gold) + Traction Suffix + Signature /// Accent Bars
    const modelText = input.headlineParts.modelHighlight || 'Oferta Especial';
    const tractText = input.headlineParts.tractionSuffix || '';
    const modelTopOff = curBadgeX === pad ? (brandText ? s(44) : s(10)) : row1H + s(32);
    const modelY = titleTopY + Math.min(titleDockH - s(54), modelTopOff);
    const availModelH = titleTopY + titleDockH - modelY;
    let mf = Math.min(isVertical ? s(68) : isPortrait ? s(52) : s(44), Math.round(availModelH * 0.94));
    const barsReserve = s(96);
    const row2MaxW = contentW - barsReserve;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const tfRatio = 0.68;
    const tractWidth = tractText
      ? (() => {
          ctx.font = `italic 800 ${Math.round(mf * tfRatio)}px ${FONT_DISPLAY_HEAVY}`;
          return ctx.measureText(` ${tractText}`).width;
        })()
      : 0;

    ctx.font = `italic 900 ${mf}px ${FONT_DISPLAY_HEAVY}`;
    while (mf > s(22) && ctx.measureText(modelText).width > row2MaxW - tractWidth) {
      mf -= 2;
      ctx.font = `italic 900 ${mf}px ${FONT_DISPLAY_HEAVY}`;
    }

    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = s(8);
    ctx.shadowOffsetY = s(2);
    const mGrad = ctx.createLinearGradient(pad, modelY, pad, modelY + mf);
    mGrad.addColorStop(0, '#fef9c3');
    mGrad.addColorStop(0.5, goldLight);
    mGrad.addColorStop(1, goldDeep);
    ctx.fillStyle = mGrad;
    ctx.fillText(modelText, pad, modelY);

    if (tractText) {
      const mW = ctx.measureText(modelText).width;
      const fittedTf = Math.round(mf * tfRatio);
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 800 ${fittedTf}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(` ${tractText}`, pad + mW, modelY + Math.round((mf - fittedTf) * 0.58));
    }

    // Crisp /// Gold Architectural Accent Bars on right
    const stripeH = Math.round(mf * 0.72);
    const stripeY = modelY + Math.round((mf - stripeH) * 0.55);
    const stripeSlant = Math.round(stripeH * 0.42);
    const barW = isVertical ? s(15) : isPortrait ? s(12) : s(10);
    const barGap = isVertical ? s(8) : s(6);
    const totalBarsW = barW * 3 + barGap * 2 + stripeSlant;
    let barCurX = width - pad - totalBarsW;
    for (let b = 0; b < 3; b++) {
      const bGrad = ctx.createLinearGradient(barCurX, stripeY, barCurX + barW, stripeY + stripeH);
      bGrad.addColorStop(0, '#fef08a');
      bGrad.addColorStop(1, goldDeep);
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(barCurX + stripeSlant, stripeY);
      ctx.lineTo(barCurX + stripeSlant + barW, stripeY);
      ctx.lineTo(barCurX + barW, stripeY + stripeH);
      ctx.lineTo(barCurX, stripeY + stripeH);
      ctx.closePath();
      ctx.fill();
      barCurX += barW + barGap;
    }
    ctx.restore();
  }

  // 5. 3-Photo Clean Gold-Framed Thumbnail Strip
  if (hasThumbs) {
    const thumbCount = extraPhotos.length;
    const thumbGap = isVertical ? s(16) : s(12);
    const thumbW = Math.floor((contentW - thumbGap * (thumbCount - 1)) / thumbCount);
    const thumbRadius = isVertical ? s(18) : isPortrait ? s(14) : s(12);
    const borderThick = isVertical ? s(2.8) : s(2.2);

    extraPhotos.forEach((photo, idx) => {
      const tx = pad + idx * (thumbW + thumbGap);
      const tAdj = sanitizePhotoAdjustment(input.extraPhotoAdjustments?.[idx]);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = s(12);
      ctx.shadowOffsetY = s(4);
      drawRoundedRect(ctx, tx, thumbY, thumbW, thumbH, thumbRadius);
      ctx.fillStyle = '#071736';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, thumbW, thumbH, thumbRadius);
      ctx.clip();
      drawCoverImage(
        ctx,
        photo,
        tx,
        thumbY,
        thumbW,
        thumbH,
        'thumbnail',
        tAdj.offsetX,
        tAdj.offsetY,
        tAdj.zoom,
        photoFilterCss
      );
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, thumbW, thumbH, thumbRadius);
      ctx.strokeStyle = goldLight;
      ctx.lineWidth = borderThick;
      ctx.stroke();
      ctx.restore();
    });
  }

  // 6. Horizontal Spec Bar with Proportional Columns + Golden Vector Icons + Crisp Body Type
  {
    const barRadius = Math.round(specBarH * 0.34);
    ctx.save();
    drawRoundedRect(ctx, pad, specY, contentW, specBarH, barRadius);
    const barGrad = ctx.createLinearGradient(pad, specY, pad, specY + specBarH);
    barGrad.addColorStop(0, 'rgba(9, 25, 62, 0.94)');
    barGrad.addColorStop(1, 'rgba(4, 13, 34, 0.96)');
    ctx.fillStyle = barGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.36)';
    ctx.lineWidth = Math.max(1.2, s(1.8));
    ctx.stroke();

    const list = input.specs.slice(0, 4);
    const iconSize = Math.round(specBarH * 0.52);
    const baseTextFont = isVertical ? s(26) : isPortrait ? s(20) : s(16.5);

    const displayStrings = list.map((item) => (item.subtext ? `${item.text}/${item.subtext}` : item.text));
    const colWidths = computeProportionalColWidths(contentW, displayStrings, 8, 22);

    let runningColX = pad;
    list.forEach((item, idx) => {
      const colW = colWidths[idx] ?? contentW / Math.max(1, list.length);
      const colX = runningColX;
      runningColX += colW;
      const centerY = specY + specBarH * 0.5;

      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(
          Math.round(colX),
          Math.round(specY + specBarH * 0.2),
          Math.max(1, s(1.5)),
          Math.round(specBarH * 0.6)
        );
      }

      const iconPad = Math.max(s(8), Math.round(colW * 0.06));
      const textMaxW = Math.max(s(40), colW - iconPad * 2 - iconSize - s(8));
      const displayStr = displayStrings[idx];

      ctx.font = `700 ${baseTextFont}px ${FONT_BODY}`;
      const fitsSingleLine = ctx.measureText(displayStr).width <= textMaxW;

      if (fitsSingleLine || displayStr.length <= 16) {
        const fitted = fitTextWithEllipsis(
          ctx,
          displayStr,
          textMaxW,
          baseTextFont,
          s(12),
          700,
          false,
          FONT_BODY
        );
        ctx.font = `700 ${fitted.fontSize}px ${FONT_BODY}`;
        const textW = ctx.measureText(fitted.text).width;
        const groupW = iconSize + s(8) + textW;
        const startX = colX + Math.max(s(8), (colW - groupW) / 2);

        drawGoldenSpecIcon(ctx, item.icon, startX + iconSize * 0.5, centerY, iconSize, goldLight);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(fitted.text, startX + iconSize + s(8), centerY + s(0.5));
      } else {
        const twoLineFont = Math.max(s(12), Math.round(baseTextFont * 0.74));
        ctx.font = `700 ${twoLineFont}px ${FONT_BODY}`;
        const lines = wrapBalancedTwoLines(ctx, displayStr, textMaxW);
        const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
        const groupW = iconSize + s(8) + widest;
        const startX = colX + Math.max(s(8), (colW - groupW) / 2);

        drawGoldenSpecIcon(ctx, item.icon, startX + iconSize * 0.5, centerY, iconSize, goldLight);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        if (lines.length === 2) {
          ctx.fillText(lines[0], startX + iconSize + s(8), centerY - Math.round(twoLineFont * 0.58));
          ctx.fillText(lines[1], startX + iconSize + s(8), centerY + Math.round(twoLineFont * 0.58));
        } else {
          ctx.fillText(lines[0] || displayStr, startX + iconSize + s(8), centerY);
        }
      }
    });
    ctx.restore();
  }

  // 7. Signature Slanted 3D-Folded Metallic Gold Price Ribbon + Floating Angled Value Copy (NO dark box!)
  if (hasPrice) {
    const cardW = Math.round(contentW * 0.63);
    const slant = Math.round(priceRowH * 0.16);
    const rad = Math.min(s(22), Math.round(priceRowH * 0.16));

    ctx.save();
    ctx.shadowColor = 'rgba(250, 204, 21, 0.34)';
    ctx.shadowBlur = s(22);
    ctx.shadowOffsetY = s(6);

    const ribGrad = ctx.createLinearGradient(pad, priceY, pad + cardW, priceY + priceRowH);
    ribGrad.addColorStop(0, '#fef08a');
    ribGrad.addColorStop(0.42, goldLight);
    ribGrad.addColorStop(1, goldDeep);

    ctx.beginPath();
    ctx.moveTo(pad + slant + rad, priceY);
    ctx.lineTo(pad + cardW - rad, priceY);
    ctx.quadraticCurveTo(pad + cardW, priceY, pad + cardW - s(4), priceY + rad);
    ctx.lineTo(pad + cardW - slant, priceY + priceRowH - rad);
    ctx.quadraticCurveTo(pad + cardW - slant - s(4), priceY + priceRowH, pad + cardW - slant - rad, priceY + priceRowH);
    ctx.lineTo(pad + rad, priceY + priceRowH);
    ctx.quadraticCurveTo(pad, priceY + priceRowH, pad + s(4), priceY + priceRowH - rad);
    ctx.lineTo(pad + slant, priceY + rad);
    ctx.quadraticCurveTo(pad + slant + s(4), priceY, pad + slant + rad, priceY);
    ctx.closePath();
    ctx.fillStyle = ribGrad;
    ctx.fill();
    ctx.restore();

    // Folded-ribbon subtle corner ears + specular top edge glint
    ctx.save();
    ctx.fillStyle = 'rgba(180, 118, 6, 0.36)';
    ctx.beginPath();
    ctx.moveTo(pad + s(6), priceY + priceRowH - s(24));
    ctx.lineTo(pad + s(32), priceY + priceRowH);
    ctx.lineTo(pad + s(8), priceY + priceRowH);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(pad + cardW - s(34), priceY);
    ctx.lineTo(pad + cardW - s(4), priceY + s(24));
    ctx.lineTo(pad + cardW - s(34), priceY + s(24));
    ctx.closePath();
    ctx.fill();

    const hiGrad = ctx.createLinearGradient(pad + slant, priceY, pad + cardW, priceY);
    hiGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hiGrad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    hiGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hiGrad;
    ctx.fillRect(pad + slant + s(18), priceY + s(2), Math.max(20, cardW - slant - s(48)), Math.max(2, s(3)));
    ctx.restore();

    // Heavy Italic Price Typography centered strictly inside inner parallelogram bounds
    const innerMaxW = cardW - slant * 2 - s(24);
    const prefixFont = Math.round(priceRowH * 0.32);
    let amountFont = Math.round(priceRowH * 0.68);
    const baselineY = priceY + Math.round(priceRowH * 0.74);

    ctx.save();
    if (input.pricePrefix) {
      ctx.font = `italic 900 ${prefixFont}px ${FONT_DISPLAY_HEAVY}`;
      const prefW = ctx.measureText(`${input.pricePrefix} `).width;
      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY_HEAVY}`;
      while (amountFont > s(22) && ctx.measureText(input.priceAmount).width > innerMaxW - prefW) {
        amountFont -= 2;
        ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY_HEAVY}`;
      }
      const totalW = prefW + ctx.measureText(input.priceAmount).width;
      const startX = pad + slant * 0.5 + Math.max(s(14), (cardW - slant - totalW) / 2);

      ctx.fillStyle = '#04122d';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `italic 900 ${prefixFont}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(input.pricePrefix, startX, baselineY - Math.round(amountFont * 0.14));

      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(input.priceAmount, startX + prefW, baselineY);
    } else {
      const fittedAmt = fitTextSize(
        ctx,
        input.priceAmount,
        innerMaxW,
        amountFont,
        s(20),
        900,
        true,
        FONT_DISPLAY_HEAVY
      );
      ctx.fillStyle = '#04122d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `italic 900 ${fittedAmt}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(input.priceAmount, pad + cardW / 2, priceY + priceRowH * 0.52);
    }
    ctx.restore();

    // Right-Side Floating Angled Tagline + Gold Underline Arc (NO bordered rectangle box)
    const blockLeftX = pad + cardW + s(12);
    const blockW = width - pad - blockLeftX;
    const tagFont = isVertical ? s(28) : isPortrait ? s(21) : s(17);

    let line1 = input.taglineLines?.[0] || 'Qualidade e';
    let line2 = input.taglineLines?.[1] || 'procedência em';
    let line3 = input.taglineLines?.[2] || 'um só lugar!';

    if (input.showQuickCaption && input.quickCaption?.trim()) {
      ctx.font = `italic 800 ${Math.round(tagFont * 0.86)}px ${FONT_BODY}`;
      const wrapped = wrapBalancedTwoLines(ctx, input.quickCaption.trim(), blockW - s(12));
      if (wrapped.length >= 1) {
        line1 = wrapped[0] || '';
        line2 = wrapped[1] || '';
        line3 = 'Consulte agora!';
      }
    }

    ctx.save();
    const blockCenterX = blockLeftX + blockW * 0.5;
    const blockCenterY = priceY + priceRowH * 0.48;
    ctx.translate(blockCenterX, blockCenterY);
    ctx.rotate((-2.2 * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = s(6);
    ctx.shadowOffsetY = s(2);

    const maxTagW = blockW - s(10);
    const drawFittedCenteredTag = (text: string, yOff: number, color: string, weight: number, ff: string) => {
      if (!text) return;
      const fitted = fitTextSize(ctx, text, maxTagW, tagFont, s(11.5), weight, true, ff);
      ctx.font = `italic ${weight} ${fitted}px ${ff}`;
      ctx.fillStyle = color;
      ctx.fillText(text, 0, yOff);
    };

    const rowStep = Math.round(priceRowH * 0.25);
    drawFittedCenteredTag(line1, -rowStep, '#f8fafc', 700, FONT_BODY);
    drawFittedCenteredTag(line2, 0, '#f8fafc', 700, FONT_BODY);
    drawFittedCenteredTag(line3, rowStep, goldLight, 900, FONT_DISPLAY_HEAVY);

    // Subtle golden curve underline below tagline
    ctx.shadowBlur = 0;
    ctx.strokeStyle = goldLight;
    ctx.lineWidth = Math.max(2, s(3.2));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-maxTagW * 0.42, rowStep + Math.round(tagFont * 0.65));
    ctx.quadraticCurveTo(0, rowStep + Math.round(tagFont * 0.42), maxTagW * 0.44, rowStep + Math.round(tagFont * 0.52));
    ctx.stroke();
    ctx.restore();
  } else {
    const bannerText =
      input.showQuickCaption && input.quickCaption?.trim()
        ? input.quickCaption.trim()
        : 'Qualidade e procedência em um só lugar — Consulte condições!';
    ctx.save();
    drawRoundedRect(ctx, pad, priceY, contentW, priceRowH, Math.round(priceRowH * 0.28));
    ctx.fillStyle = 'rgba(10, 28, 66, 0.84)';
    ctx.fill();
    ctx.strokeStyle = `${goldLight}77`;
    ctx.lineWidth = Math.max(1.2, s(1.8));
    ctx.stroke();

    const fitted = fitTextWithEllipsis(
      ctx,
      bannerText,
      contentW - s(36),
      isVertical ? s(24) : isPortrait ? s(19) : s(16),
      s(12),
      800,
      false,
      FONT_BODY
    );
    ctx.fillStyle = goldLight;
    ctx.font = `800 ${fitted.fontSize}px ${FONT_BODY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitted.text, pad + contentW / 2, priceY + priceRowH / 2 + s(1));
    ctx.restore();
  }

  // 8. Glossy Emerald-Green WhatsApp CTA Pill + White QR Code Card + Golden Spark Rays
  {
    const qrBoxSize = hasQr ? ctaH : 0;
    const sparkSpace = hasQr ? s(16) : 0;
    const ctaGap = hasQr ? (isVertical ? s(18) : s(14)) : 0;
    const pillW = hasQr ? contentW - qrBoxSize - ctaGap - sparkSpace : contentW;
    const pillRadius = Math.round(ctaH * 0.48);

    ctx.save();
    ctx.shadowColor = 'rgba(22, 163, 74, 0.42)';
    ctx.shadowBlur = s(20);
    ctx.shadowOffsetY = s(6);

    const waGrad = ctx.createLinearGradient(pad, ctaY, pad + pillW, ctaY + ctaH);
    waGrad.addColorStop(0, '#22c55e');
    waGrad.addColorStop(0.5, '#16a34a');
    waGrad.addColorStop(1, '#15803d');
    drawRoundedRect(ctx, pad, ctaY, pillW, ctaH, pillRadius);
    ctx.fillStyle = waGrad;
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, pad, ctaY, pillW, ctaH, pillRadius);
    ctx.clip();
    const glossGrad = ctx.createLinearGradient(pad, ctaY, pad, ctaY + ctaH * 0.46);
    glossGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    glossGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glossGrad;
    ctx.fillRect(pad, ctaY, pillW, ctaH * 0.46);
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, pad, ctaY, pillW, ctaH, pillRadius);
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.78)';
    ctx.lineWidth = Math.max(1.5, s(2.4));
    ctx.stroke();

    const iconRadius = Math.round(ctaH * 0.31);
    const iconCx = pad + Math.round(ctaH * 0.56);
    const iconCy = ctaY + ctaH * 0.5;
    drawWhatsAppBubbleIcon(ctx, iconCx, iconCy, iconRadius);

    // Subtle right chevron indicator inside green pill
    const chevX = pad + pillW - Math.round(ctaH * 0.34);
    const chevH = Math.round(ctaH * 0.14);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(2.5, Math.round(ctaH * 0.036));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(chevX - chevH * 0.6, iconCy - chevH);
    ctx.lineTo(chevX + chevH * 0.35, iconCy);
    ctx.lineTo(chevX - chevH * 0.6, iconCy + chevH);
    ctx.stroke();

    const textAreaLeft = iconCx + iconRadius + Math.round(ctaH * 0.18);
    const textAreaW = chevX - chevH - textAreaLeft - s(12);
    const hasPhoneSubtitle = Boolean(input.showWhatsapp && input.whatsappText.trim());
    const ctaLine1 = input.showWhatsapp ? 'Entre em contato pelo WhatsApp' : 'Veja fotos e detalhes completos';

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textCenterX = textAreaLeft + textAreaW * 0.5;

    if (hasPhoneSubtitle) {
      const f1 = fitTextWithEllipsis(
        ctx,
        ctaLine1,
        textAreaW,
        Math.round(ctaH * 0.25),
        s(12),
        800,
        false,
        FONT_DISPLAY_HEAVY
      );
      ctx.font = `800 ${f1.fontSize}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(f1.text, textCenterX, ctaY + ctaH * 0.35);

      const phoneStr = input.whatsappText.trim();
      const f2 = fitTextSize(
        ctx,
        phoneStr,
        textAreaW,
        Math.max(s(14), Math.round(ctaH * 0.25)),
        s(12),
        900,
        false,
        FONT_DISPLAY_HEAVY
      );
      ctx.font = `900 ${f2}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillStyle = '#ecfdf5';
      ctx.fillText(phoneStr, textCenterX, ctaY + ctaH * 0.69);
    } else {
      const f1 = fitTextWithEllipsis(
        ctx,
        ctaLine1,
        textAreaW,
        Math.round(ctaH * 0.29),
        s(13),
        900,
        false,
        FONT_DISPLAY_HEAVY
      );
      ctx.font = `900 ${f1.fontSize}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(f1.text, textCenterX, ctaY + ctaH * 0.51);
    }
    ctx.restore();

    if (hasQr && input.qrImage) {
      const qx = pad + pillW + ctaGap;
      const qy = ctaY;
      const qRadius = Math.min(s(18), Math.round(qrBoxSize * 0.18));
      const qPad = Math.max(s(6), Math.round(qrBoxSize * 0.08));

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.44)';
      ctx.shadowBlur = s(14);
      ctx.shadowOffsetY = s(4);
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

      ctx.save();
      drawRoundedRect(ctx, qx, qy, qrBoxSize, qrBoxSize, qRadius);
      ctx.strokeStyle = goldLight;
      ctx.lineWidth = Math.max(2, s(3));
      ctx.stroke();
      ctx.restore();

      drawQrSparks(ctx, qx + qrBoxSize + s(2), qy + qrBoxSize * 0.36, Math.round(qrBoxSize * 0.36), goldLight);
    }
  }

  // 9. 3-Pillar Trust Bar (strictly padded left of sweeping bottom-right gold/cobalt wave)
  {
    const divGrad = ctx.createLinearGradient(pad, footerTopY, width - pad, footerTopY);
    divGrad.addColorStop(0, 'rgba(250, 204, 21, 0.16)');
    divGrad.addColorStop(0.5, 'rgba(147, 197, 253, 0.48)');
    divGrad.addColorStop(1, 'rgba(250, 204, 21, 0.16)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(pad, footerTopY, contentW, Math.max(1.5, s(2)));

    // Sweeping bottom-right gold & royal-blue wave strictly right of 76% width
    ctx.save();
    const waveGrad = ctx.createLinearGradient(width * 0.72, height, width, footerTopY + footerH * 0.15);
    waveGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
    waveGrad.addColorStop(0.35, goldDeep);
    waveGrad.addColorStop(0.8, goldLight);
    waveGrad.addColorStop(1, '#fde047');
    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.68, height);
    ctx.quadraticCurveTo(width * 0.87, height - footerH * 0.06, width, footerTopY + footerH * 0.18);
    ctx.lineTo(width, footerTopY + footerH * 0.46);
    ctx.quadraticCurveTo(width * 0.9, height - footerH * 0.02, width * 0.78, height);
    ctx.closePath();
    ctx.fill();

    const blueWave = ctx.createLinearGradient(width * 0.8, height, width, footerTopY + footerH * 0.5);
    blueWave.addColorStop(0, 'rgba(30, 64, 175, 0)');
    blueWave.addColorStop(1, 'rgba(37, 99, 235, 0.6)');
    ctx.fillStyle = blueWave;
    ctx.beginPath();
    ctx.moveTo(width * 0.79, height);
    ctx.quadraticCurveTo(width * 0.92, height - footerH * 0.1, width, footerTopY + footerH * 0.52);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const trustCenterY = footerTopY + Math.round(footerH * 0.54);
    const iconSize = Math.round(footerH * 0.42);
    const fontSize = isVertical ? s(22) : isPortrait ? s(17.5) : s(14.5);
    const pillarsWidth = Math.round(width * 0.76);

    const pillars: readonly {
      icon: 'handshake' | 'shield' | 'pin';
      line1: string;
      line2: string;
      weight: number;
    }[] = [
      { icon: 'handshake', line1: 'Negociação', line2: 'Segura', weight: 0.31 },
      { icon: 'shield', line1: 'Veículos', line2: 'Revisados', weight: 0.30 },
      { icon: 'pin', line1: 'Atendimento', line2: 'Todo o Brasil', weight: 0.39 },
    ];

    let curX = pad;
    pillars.forEach((p, idx) => {
      const colW = Math.round(pillarsWidth * p.weight);

      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(
          curX,
          Math.round(footerTopY + footerH * 0.24),
          Math.max(1, s(1.5)),
          Math.round(footerH * 0.54)
        );
      }

      const iconCx = curX + Math.round(iconSize * 0.78);
      drawTrustFooterIcon(ctx, p.icon, iconCx, trustCenterY, iconSize, goldLight);

      const textX = iconCx + Math.round(iconSize * 0.72);
      const maxTextW = Math.max(s(70), curX + colW - textX - s(8));
      let tf = fontSize;
      ctx.font = `700 ${tf}px ${FONT_BODY}`;
      while (
        tf > s(10.5) &&
        (ctx.measureText(p.line1).width > maxTextW || ctx.measureText(p.line2).width > maxTextW)
      ) {
        tf -= 1;
        ctx.font = `700 ${tf}px ${FONT_BODY}`;
      }

      ctx.fillStyle = '#f1f5f9';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.line1, textX, trustCenterY - Math.round(tf * 0.56));
      ctx.fillText(p.line2, textX, trustCenterY + Math.round(tf * 0.58));

      curX += colW;
    });
  }

  ctx.restore();
}

