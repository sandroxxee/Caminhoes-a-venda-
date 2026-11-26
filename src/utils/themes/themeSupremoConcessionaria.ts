import {
  drawTruckSpecVectorIcon,
  type TruckSpecIconKind,
} from '../truckSpecIcons';
import { drawSmartCenteredPhoto } from '../smartPhotoFraming';
import {
  getTruckVisibilityModeSpec,
  computeTruckPhotoFilterCss,
  sanitizePhotoAdjustment,
  getAttentionBadgeSpec,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
  type PhotoFrameAdjustment,
} from '../../creative/truckVisibilityEnhance';
import {
  FONT_DISPLAY_HEAVY,
  FONT_BODY,
  fitTextSize,
  fitTextWithEllipsis,
  wrapBalancedTwoLines,
  computeProportionalColWidths,
  allocateHorizontalSlot,
  drawRoundedRectPath,
} from '../canvasThemePrimitives';

export interface SupremoHeadlineParts {
  brandLine: string;
  modelHighlight: string;
  tractionSuffix: string;
  yearLine: string;
}

export interface SupremoBrandWordmark {
  line1: string;
  line2: string;
}

export interface SupremoSpecEntry {
  icon: TruckSpecIconKind;
  text: string;
  subtext?: string;
}

export interface SupremoConcessionariaRenderInput {
  heroPhoto: HTMLImageElement | null;
  extraPhotos: HTMLImageElement[];
  brandLogoImg: HTMLImageElement | null;
  customLogoImg?: HTMLImageElement | null;
  qrImage: HTMLImageElement | null;
  wordmark: SupremoBrandWordmark;
  headlineParts: SupremoHeadlineParts;
  specs: SupremoSpecEntry[];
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

function drawSupremoCheckCircle(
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

/**
 * Renders the Ultimate Flagship 2026 Ad Poster ("Concessionária Supremo Vitrine")
 * Features:
 * - Obsidian-Midnight multi-layer luxury backdrop with deep cyber-cobalt illumination.
 * - Double-curved holographic header with platinum-gold rim & 3D emblem.
 * - Floating slanting executive status chips.
 * - Dynamic 3-photo gallery strip with gold foil framing.
 * - Proportional spec bar with golden vector icons.
 * - 3D fold-shadow gold price ribbon.
 * - Emerald WhatsApp CTA bar with high-impact badge & QR integration.
 */
export function drawSupremoConcessionariaPoster(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: SupremoConcessionariaRenderInput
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

  const pad = s(32);
  const contentW = width - pad * 2;

  const extraPhotos = input.showThumbnails ? input.extraPhotos.slice(0, 3) : [];
  const hasThumbs = extraPhotos.length > 0;
  const hasPrice = input.showPrice;
  const hasWhatsapp = input.showWhatsapp;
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

  // Vertical layout height budgets calibrated for extreme visual impact
  const headerH = isVertical ? s(210) : isPortrait ? s(160) : s(130);
  const curveDrop = Math.round(headerH * 0.16);
  const footerH = isVertical ? s(116) : isPortrait ? s(88) : s(72);
  const ctaH = hasWhatsapp ? (isVertical ? s(138) : isPortrait ? s(102) : s(82)) : 0;
  const priceRowH = hasPrice ? (isVertical ? s(156) : isPortrait ? s(114) : s(90)) : s(46);
  const specBarH = isVertical ? s(88) : isPortrait ? s(66) : s(52);
  const thumbH = hasThumbs ? (isVertical ? s(186) : isPortrait ? s(136) : s(104)) : 0;
  const titleDockH = isVertical ? s(150) : isPortrait ? s(116) : s(96);

  const gapFooter = isVertical ? s(16) : s(10);
  const gapCta = hasWhatsapp ? (isVertical ? s(16) : s(10)) : 0;
  const gapPrice = hasPrice ? (isVertical ? s(16) : s(10)) : s(6);
  const gapSpec = isVertical ? s(14) : s(10);
  const gapThumb = hasThumbs ? (isVertical ? s(14) : s(10)) : 0;
  const gapTitle = isVertical ? s(12) : s(8);

  const footerTopY = height - footerH;
  const ctaY = hasWhatsapp ? footerTopY - gapFooter - ctaH : footerTopY;
  const priceY = ctaY - gapCta - priceRowH;
  const specY = priceY - gapPrice - specBarH;
  const thumbY = hasThumbs ? specY - gapSpec - thumbH : specY - gapSpec;
  const titleTopY = (hasThumbs ? thumbY - gapThumb : specY - gapSpec) - titleDockH;
  const heroBottomY = titleTopY - gapTitle;
  const heroTopY = headerH - Math.round(curveDrop * 0.7);
  const heroH = Math.max(s(240), heroBottomY - heroTopY);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Supreme Obsidian & Royal Navy Gradient Background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#020617');
  bgGrad.addColorStop(0.35, '#051336');
  bgGrad.addColorStop(0.75, '#040d25');
  bgGrad.addColorStop(1, '#01040f');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Radiant Showroom Floor Aura
  const floorAura = ctx.createRadialGradient(
    width * 0.5,
    height * 0.62,
    s(40),
    width * 0.5,
    height * 0.62,
    width * 0.75
  );
  floorAura.addColorStop(0, 'rgba(37, 99, 235, 0.38)');
  floorAura.addColorStop(0.5, 'rgba(14, 116, 144, 0.18)');
  floorAura.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = floorAura;
  ctx.fillRect(0, heroTopY, width, height - heroTopY);

  // 2. Hero Truck Stage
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
      const spot = ctx.createRadialGradient(
        width * 0.5,
        heroTopY + heroH * 0.45,
        s(20),
        width * 0.5,
        heroTopY + heroH * 0.45,
        width * 0.6
      );
      spot.addColorStop(0, `rgba(255, 255, 255, ${(visMode.spotlightStrength * 0.24).toFixed(3)})`);
      spot.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, heroTopY, width, heroH);
    }

    const bottomShadow = ctx.createLinearGradient(0, heroBottomY - s(60), 0, heroBottomY);
    bottomShadow.addColorStop(0, 'rgba(2, 6, 23, 0)');
    bottomShadow.addColorStop(1, 'rgba(2, 6, 23, 0.88)');
    ctx.fillStyle = bottomShadow;
    ctx.fillRect(0, heroBottomY - s(60), width, s(60));
  } else {
    const fallbackGrad = ctx.createLinearGradient(0, heroTopY, width, heroBottomY);
    fallbackGrad.addColorStop(0, '#1e3a8a');
    fallbackGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, heroTopY, width, heroH);
  }
  ctx.restore();

  // Platinum Metallic Hairline Divider
  const divGrad = ctx.createLinearGradient(0, heroBottomY, width, heroBottomY);
  divGrad.addColorStop(0, goldLight);
  divGrad.addColorStop(0.5, '#38bdf8');
  divGrad.addColorStop(1, 'rgba(37, 99, 235, 0.4)');
  ctx.fillStyle = divGrad;
  ctx.fillRect(0, heroBottomY - Math.max(2, s(3)), width, Math.max(2, s(3)));

  // 3. Curved Royal Blue Header with Luxury Double-Rim
  const buildHeaderPath = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, headerH - Math.round(curveDrop * 0.5));
    ctx.bezierCurveTo(
      width * 0.68,
      headerH + curveDrop,
      width * 0.32,
      headerH + Math.round(curveDrop * 0.4),
      0,
      headerH - Math.round(curveDrop * 0.7)
    );
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = s(20);
  ctx.shadowOffsetY = s(6);
  buildHeaderPath();
  const hdrBg = ctx.createLinearGradient(0, 0, width, headerH);
  hdrBg.addColorStop(0, '#020817');
  hdrBg.addColorStop(0.4, '#0f296b');
  hdrBg.addColorStop(1, '#030d22');
  ctx.fillStyle = hdrBg;
  ctx.fill();
  ctx.restore();

  // Header Lighting FX
  ctx.save();
  buildHeaderPath();
  ctx.clip();
  const headGlow = ctx.createRadialGradient(width * 0.45, headerH * 0.4, s(15), width * 0.45, headerH * 0.4, width * 0.55);
  headGlow.addColorStop(0, 'rgba(56, 189, 248, 0.5)');
  headGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = headGlow;
  ctx.fillRect(0, 0, width, headerH + curveDrop);
  ctx.restore();

  // Gold & Cyan Header Rim Curve
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, headerH - Math.round(curveDrop * 0.7));
  ctx.bezierCurveTo(
    width * 0.32,
    headerH + Math.round(curveDrop * 0.4),
    width * 0.68,
    headerH + curveDrop,
    width,
    headerH - Math.round(curveDrop * 0.5)
  );
  const rimStroke = ctx.createLinearGradient(0, headerH, width, headerH);
  rimStroke.addColorStop(0, goldLight);
  rimStroke.addColorStop(0.5, '#fef08a');
  rimStroke.addColorStop(1, '#38bdf8');
  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = Math.max(3, s(4));
  ctx.stroke();
  ctx.restore();

  // 3A. Header Left: Logo & Wordmark
  const logoSize = Math.round(headerH * 0.74);
  const logoX = pad;
  const logoY = Math.round((headerH - logoSize) * 0.46);

  if (input.customLogoImg) {
    const cBox = Math.round(logoSize * 0.88);
    const cY = Math.round((headerH - cBox) * 0.46);
    ctx.save();
    drawRoundedRect(ctx, logoX, cY, cBox, cBox, s(16));
    ctx.clip();
    drawCoverImage(ctx, input.customLogoImg, logoX, cY, cBox, cBox, 'thumbnail');
    ctx.restore();
    drawRoundedRect(ctx, logoX, cY, cBox, cBox, s(16));
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = s(2);
    ctx.stroke();
  } else if (input.brandLogoImg) {
    drawCoverImage(ctx, input.brandLogoImg, logoX, logoY, logoSize, logoSize, 'thumbnail');
  } else {
    // Elegant fallback icon
    ctx.save();
    ctx.translate(logoX, logoY);
    ctx.fillStyle = goldLight;
    drawRoundedRect(ctx, 0, 0, logoSize, logoSize, s(16));
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.font = `900 ${Math.round(logoSize * 0.45)}px ${FONT_DISPLAY_HEAVY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VIP', logoSize / 2, logoSize / 2);
    ctx.restore();
  }

  const wmX = logoX + logoSize + s(16);
  const rightReserved = Math.round(width * 0.32);
  const { availableWidth: wmAvail } = allocateHorizontalSlot(wmX, rightReserved + pad, width, s(14));
  const wmMaxW = Math.max(s(180), wmAvail);

  const wm1Text = input.wordmark.line1 || 'CONCESSIONÁRIA';
  const wm2Text = input.wordmark.line2 || 'SUPREMO';
  const wm1Size = fitTextSize(ctx, wm1Text, wmMaxW, isVertical ? s(42) : s(28), s(16), 900, true, FONT_DISPLAY_HEAVY);
  const wm2Size = fitTextSize(ctx, wm2Text, wmMaxW, isVertical ? s(46) : s(32), s(18), 900, true, FONT_DISPLAY_HEAVY);

  const totalWmH = wm1Size + wm2Size + s(4);
  const wmY = Math.max(s(10), Math.round((headerH - totalWmH) * 0.44));

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = s(8);
  ctx.shadowOffsetY = s(2);

  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 900 ${wm1Size}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText(wm1Text, wmX, wmY);

  const wm2Grad = ctx.createLinearGradient(wmX, wmY + wm1Size, wmX, wmY + wm1Size + wm2Size);
  wm2Grad.addColorStop(0, '#fef08a');
  wm2Grad.addColorStop(0.5, goldLight);
  wm2Grad.addColorStop(1, goldDeep);
  ctx.fillStyle = wm2Grad;
  ctx.font = `italic 900 ${wm2Size}px ${FONT_DISPLAY_HEAVY}`;
  ctx.fillText(wm2Text, wmX, wmY + wm1Size - s(2));
  ctx.restore();

  // 3B. Header Right: Elite Editorial Tagline
  {
    const rightCenterX = width - pad - Math.round(rightReserved * 0.48);
    const rightCenterY = Math.round(headerH * 0.46);
    const tagF1 = fitTextSize(ctx, 'Referência Nacional', rightReserved, s(22), s(14), 800, true, FONT_DISPLAY_HEAVY);
    const tagF2 = fitTextSize(ctx, 'em Pesados!', rightReserved, s(24), s(16), 900, true, FONT_DISPLAY_HEAVY);

    ctx.save();
    ctx.translate(rightCenterX, rightCenterY);
    ctx.rotate((-2.5 * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = s(6);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `italic 800 ${tagF1}px ${FONT_DISPLAY_HEAVY}`;
    ctx.fillText('Referência Nacional', 0, -tagF2 * 0.5);

    ctx.fillStyle = goldLight;
    ctx.font = `italic 900 ${tagF2}px ${FONT_DISPLAY_HEAVY}`;
    ctx.fillText('em Pesados!', 0, tagF2 * 0.35);
    ctx.restore();
  }

  // 3C. Slanted Top-Left Status Pill
  if (input.showBadge && input.badgeText.trim() && visMode.id !== 'foco-caminhao') {
    const bText = input.badgeText.trim().toUpperCase();
    const chipH = isVertical ? s(54) : s(38);
    const circleR = Math.round(chipH * 0.35);
    const bFont = Math.max(s(12), Math.round(chipH * 0.45));
    ctx.font = `italic 900 ${bFont}px ${FONT_DISPLAY_HEAVY}`;
    const tW = ctx.measureText(bText).width;
    const slant = Math.round(chipH * 0.25);
    const chipW = circleR * 2 + tW + s(32) + slant;
    const bx = pad;
    const by = heroTopY + curveDrop + s(14);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = s(10);
    ctx.shadowOffsetY = s(3);
    const cGrad = ctx.createLinearGradient(bx, by, bx + chipW, by + chipH);
    cGrad.addColorStop(0, '#fef08a');
    cGrad.addColorStop(0.6, goldLight);
    cGrad.addColorStop(1, goldDeep);

    ctx.beginPath();
    ctx.moveTo(bx + slant, by);
    ctx.lineTo(bx + chipW, by);
    ctx.lineTo(bx + chipW - slant, by + chipH);
    ctx.lineTo(bx, by + chipH);
    ctx.closePath();
    ctx.fillStyle = cGrad;
    ctx.fill();
    ctx.restore();

    drawSupremoCheckCircle(ctx, bx + slant * 0.5 + circleR + s(6), by + chipH / 2, circleR, '#020617', '#fef08a');
    ctx.save();
    ctx.fillStyle = '#020617';
    ctx.font = `italic 900 ${bFont}px ${FONT_DISPLAY_HEAVY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(bText, bx + slant * 0.5 + circleR * 2 + s(14), by + chipH / 2 + s(0.5));
    ctx.restore();
  }

  // 4. Vehicle Title Dock
  {
    const row1H = Math.round(titleDockH * 0.3);
    const row1CenterY = titleTopY + row1H * 0.5;
    let curX = pad;
    const chipH = Math.max(s(24), Math.round(row1H * 0.85));
    const chipY = row1CenterY - chipH / 2;

    const attSpec = getAttentionBadgeSpec(input.attentionBadge);
    if (attSpec.id !== 'none' && attSpec.ribbonText) {
      const aFont = Math.max(s(12), Math.round(chipH * 0.45));
      ctx.save();
      ctx.font = `800 ${aFont}px ${FONT_DISPLAY_HEAVY}`;
      const tW = ctx.measureText(attSpec.ribbonText).width;
      const chipW = Math.min(contentW * 0.4, tW + s(24));
      drawRoundedRect(ctx, curX, chipY, chipW, chipH, s(8));
      ctx.fillStyle = attSpec.bgStart;
      ctx.fill();
      ctx.strokeStyle = attSpec.borderColor;
      ctx.lineWidth = s(1.5);
      ctx.stroke();

      ctx.fillStyle = attSpec.textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(attSpec.ribbonText, curX + chipW / 2, row1CenterY);
      ctx.restore();
      curX += chipW + s(12);
    }

    const brandLine = (input.headlineParts.brandLine || '').trim().toUpperCase();
    const yearLine = (input.headlineParts.yearLine || '').trim();
    const yearReserve = yearLine ? s(160) : 0;

    if (brandLine) {
      const brandFont = isVertical ? s(32) : s(24);
      ctx.save();
      ctx.fillStyle = '#cbd5e1';
      ctx.font = `italic 800 ${brandFont}px ${FONT_DISPLAY_HEAVY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(brandLine, pad, titleTopY + s(4));
      ctx.restore();
    }

    if (yearLine) {
      const yFont = Math.max(s(15), Math.round(chipH * 0.55));
      ctx.save();
      ctx.font = `italic 900 ${yFont}px ${FONT_DISPLAY_HEAVY}`;
      const yText = yearLine.toUpperCase();
      const yW = ctx.measureText(yText).width + s(26);
      const yX = width - pad - yW;
      drawRoundedRect(ctx, yX, chipY, yW, chipH, s(8));
      ctx.fillStyle = 'rgba(15, 39, 94, 0.95)';
      ctx.fill();
      ctx.strokeStyle = `${goldLight}88`;
      ctx.lineWidth = s(1.5);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(yText, yX + yW / 2, row1CenterY);
      ctx.restore();
    }

    // Model Highlight Row
    const modelText = input.headlineParts.modelHighlight || 'Caminhão Premium';
    const tractText = input.headlineParts.tractionSuffix || '';
    const modelY = titleTopY + Math.min(titleDockH - s(50), brandLine ? s(40) : s(8));
    const availH = titleTopY + titleDockH - modelY;
    let mf = Math.min(isVertical ? s(64) : s(48), Math.round(availH * 0.95));

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.font = `italic 900 ${mf}px ${FONT_DISPLAY_HEAVY}`;
    while (mf > s(22) && ctx.measureText(modelText).width > contentW - s(80)) {
      mf -= 2;
      ctx.font = `italic 900 ${mf}px ${FONT_DISPLAY_HEAVY}`;
    }

    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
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
      const tf = Math.round(mf * 0.7);
      ctx.fillStyle = '#ffffff';
      ctx.font = `italic 800 ${tf}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(` ${tractText}`, pad + mW, modelY + Math.round((mf - tf) * 0.6));
    }
    ctx.restore();
  }

  // 5. 3-Photo Thumbnail Gallery Strip
  if (hasThumbs) {
    const tCount = extraPhotos.length;
    const tGap = isVertical ? s(16) : s(12);
    const tW = Math.floor((contentW - tGap * (tCount - 1)) / tCount);
    const tRadius = s(14);

    extraPhotos.forEach((photo, idx) => {
      const tx = pad + idx * (tW + tGap);
      const tAdj = sanitizePhotoAdjustment(input.extraPhotoAdjustments?.[idx]);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = s(10);
      ctx.shadowOffsetY = s(4);
      drawRoundedRect(ctx, tx, thumbY, tW, thumbH, tRadius);
      ctx.fillStyle = '#051336';
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, tW, thumbH, tRadius);
      ctx.clip();
      drawCoverImage(
        ctx,
        photo,
        tx,
        thumbY,
        tW,
        thumbH,
        'thumbnail',
        tAdj.offsetX,
        tAdj.offsetY,
        tAdj.zoom,
        photoFilterCss
      );
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, tx, thumbY, tW, thumbH, tRadius);
      ctx.strokeStyle = goldLight;
      ctx.lineWidth = s(2.2);
      ctx.stroke();
      ctx.restore();
    });
  }

  // 6. Proportional Spec Bar
  {
    const barR = Math.round(specBarH * 0.35);
    ctx.save();
    drawRoundedRect(ctx, pad, specY, contentW, specBarH, barR);
    const barBg = ctx.createLinearGradient(pad, specY, pad, specY + specBarH);
    barBg.addColorStop(0, 'rgba(11, 31, 74, 0.95)');
    barBg.addColorStop(1, 'rgba(4, 13, 34, 0.98)');
    ctx.fillStyle = barBg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = s(1.8);
    ctx.stroke();

    const specs = input.specs.slice(0, 4);
    const iconSize = Math.round(specBarH * 0.5);
    const specFont = isVertical ? s(24) : s(16);
    const displayStrs = specs.map((it) => (it.subtext ? `${it.text}/${it.subtext}` : it.text));
    const colWidths = computeProportionalColWidths(contentW, displayStrs, 8, 22);

    let curX = pad;
    specs.forEach((item, idx) => {
      const colW = colWidths[idx] ?? contentW / Math.max(1, specs.length);
      const centerY = specY + specBarH * 0.5;

      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(Math.round(curX), Math.round(specY + specBarH * 0.22), s(1.5), Math.round(specBarH * 0.56));
      }

      const textMaxW = Math.max(s(40), colW - iconSize - s(20));
      const fitted = fitTextWithEllipsis(ctx, displayStrs[idx], textMaxW, specFont, s(12), 700, false, FONT_BODY);
      ctx.font = `700 ${fitted.fontSize}px ${FONT_BODY}`;
      const textW = ctx.measureText(fitted.text).width;
      const groupW = iconSize + s(8) + textW;
      const startX = curX + Math.max(s(8), (colW - groupW) / 2);

      drawTruckSpecVectorIcon(ctx, item.icon, startX + iconSize * 0.5, centerY, iconSize, goldLight, '#04122d');
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(fitted.text, startX + iconSize + s(8), centerY);

      curX += colW;
    });
    ctx.restore();
  }

  // 7. Signature Slanted 3D Gold Price Ribbon + Tagline
  if (hasPrice) {
    const cardW = Math.round(contentW * 0.62);
    const slant = Math.round(priceRowH * 0.16);

    ctx.save();
    ctx.shadowColor = 'rgba(250, 204, 21, 0.38)';
    ctx.shadowBlur = s(24);
    ctx.shadowOffsetY = s(6);

    const ribGrad = ctx.createLinearGradient(pad, priceY, pad + cardW, priceY + priceRowH);
    ribGrad.addColorStop(0, '#fef08a');
    ribGrad.addColorStop(0.45, goldLight);
    ribGrad.addColorStop(1, goldDeep);

    ctx.beginPath();
    ctx.moveTo(pad + slant + s(10), priceY);
    ctx.lineTo(pad + cardW - s(10), priceY);
    ctx.quadraticCurveTo(pad + cardW, priceY, pad + cardW, priceY + s(10));
    ctx.lineTo(pad + cardW - slant - s(10), priceY + priceRowH);
    ctx.lineTo(pad + s(10), priceY + priceRowH);
    ctx.quadraticCurveTo(pad, priceY + priceRowH, pad + slant, priceY);
    ctx.closePath();
    ctx.fillStyle = ribGrad;
    ctx.fill();
    ctx.restore();

    // Price Text
    const prefixFont = Math.round(priceRowH * 0.32);
    let amountFont = Math.round(priceRowH * 0.68);
    const baselineY = priceY + Math.round(priceRowH * 0.72);

    ctx.save();
    if (input.pricePrefix) {
      ctx.font = `italic 900 ${prefixFont}px ${FONT_DISPLAY_HEAVY}`;
      const prefW = ctx.measureText(`${input.pricePrefix} `).width;
      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY_HEAVY}`;
      while (amountFont > s(20) && ctx.measureText(input.priceAmount).width > cardW - slant - prefW - s(24)) {
        amountFont -= 2;
        ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY_HEAVY}`;
      }
      const totalW = prefW + ctx.measureText(input.priceAmount).width;
      const startX = pad + slant * 0.5 + Math.max(s(12), (cardW - slant - totalW) / 2);

      ctx.fillStyle = '#020617';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `italic 900 ${prefixFont}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(input.pricePrefix, startX, baselineY - Math.round(amountFont * 0.12));

      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(input.priceAmount, startX + prefW, baselineY);
    } else {
      ctx.fillStyle = '#020617';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `italic 900 ${amountFont}px ${FONT_DISPLAY_HEAVY}`;
      ctx.fillText(input.priceAmount, pad + cardW / 2, priceY + priceRowH * 0.52);
    }
    ctx.restore();

    // Right Side Floating Tagline
    const blockLeftX = pad + cardW + s(14);
    const blockW = width - pad - blockLeftX;
    const tagFont = isVertical ? s(26) : s(16);

    ctx.save();
    ctx.translate(blockLeftX + blockW * 0.5, priceY + priceRowH * 0.5);
    ctx.rotate((-2 * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#f8fafc';
    ctx.font = `italic 800 ${tagFont}px ${FONT_DISPLAY_HEAVY}`;
    ctx.fillText('Atendimento VIP', 0, -tagFont * 0.6);

    ctx.fillStyle = goldLight;
    ctx.font = `italic 900 ${Math.round(tagFont * 1.1)}px ${FONT_DISPLAY_HEAVY}`;
    ctx.fillText('Consulte Agora!', 0, tagFont * 0.5);
    ctx.restore();
  }

  // 8. Emerald WhatsApp CTA Bar + QR Card
  if (hasWhatsapp) {
    const qrW = hasQr ? ctaH : 0;
    const btnW = contentW - (hasQr ? qrW + s(12) : 0);
    const btnR = Math.round(ctaH * 0.35);

    ctx.save();
    ctx.shadowColor = 'rgba(16, 185, 129, 0.45)';
    ctx.shadowBlur = s(22);
    ctx.shadowOffsetY = s(6);

    const ctaGrad = ctx.createLinearGradient(pad, ctaY, pad + btnW, ctaY + ctaH);
    ctaGrad.addColorStop(0, '#34d399');
    ctaGrad.addColorStop(0.5, '#059669');
    ctaGrad.addColorStop(1, '#047857');

    drawRoundedRect(ctx, pad, ctaY, btnW, ctaH, btnR);
    ctx.fillStyle = ctaGrad;
    ctx.fill();
    ctx.restore();

    // WhatsApp Icon + Text
    const iconR = Math.round(ctaH * 0.28);
    const iconCx = pad + s(28);
    const iconCy = ctaY + ctaH * 0.5;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, iconR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#059669';
    ctx.lineWidth = s(3);
    ctx.beginPath();
    ctx.arc(iconCx, iconCy, iconR * 0.75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const wtpText = input.whatsappText.trim() || 'WHATSAPP (11) 99999-9999';
    const wFont = fitTextSize(ctx, wtpText, btnW - iconR * 2 - s(50), isVertical ? s(32) : s(22), s(14), 900, true, FONT_DISPLAY_HEAVY);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 900 ${wFont}px ${FONT_DISPLAY_HEAVY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
    ctx.shadowBlur = s(6);
    ctx.fillText(wtpText, iconCx + iconR + s(14), iconCy);
    ctx.restore();

    // QR Code Box
    if (hasQr && input.qrImage) {
      const qx = pad + btnW + s(12);
      ctx.save();
      drawRoundedRect(ctx, qx, ctaY, qrW, ctaH, btnR);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.clip();
      ctx.drawImage(input.qrImage, qx + s(6), ctaY + s(6), qrW - s(12), ctaH - s(12));
      ctx.restore();
    }
  }

  // 9. Trust Footer Bar
  {
    const fY = footerTopY;
    const fH = footerH;
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.95)';
    ctx.fillRect(0, fY, width, fH);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = s(1.5);
    ctx.beginPath();
    ctx.moveTo(0, fY);
    ctx.lineTo(width, fY);
    ctx.stroke();

    const footerText = 'Garantia de Procedência • Laudo Pericial • Financiamento Facilitado';
    const fFont = Math.max(s(12), Math.round(fH * 0.35));
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${fFont}px ${FONT_BODY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(footerText, width / 2, fY + fH * 0.5);
    ctx.restore();
  }

  ctx.restore();
}
