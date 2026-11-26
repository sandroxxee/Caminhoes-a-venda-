import type { TruckItem } from '../types';
import { drawSmartCenteredPhoto } from '../utils/smartPhotoFraming';
import { drawTruckSpecVectorIcon, type TruckSpecIconKind } from '../utils/truckSpecIcons';
import { patchWebmDurationBlob } from '../utils/videoContainerFixer';
import {
  formatPhoneDisplay,
  formatTruckKmCompact,
  splitBrandWordmark,
  splitImpactHeadline,
  splitPriceDisplay,
} from '../utils/socialCreativeStudio';
import { computeTruckPhotoFilterCss, sanitizePhotoAdjustment } from './truckVisibilityEnhance';
import {
  extractFeiraoCardData,
  getFeiraoFormatSpec,
  type FeiraoGridConfig,
  type FeiraoGridRenderAssets,
} from './feiraoGridRenderer';
import {
  computeFeiraoVideoFrameState,
  computeFeiraoVideoTotalDuration,
  computeSmartTruckCallout,
  type FeiraoVideoQualityId,
  type FeiraoVideoTimelineOptions,
} from './feiraoIntelligence';
import {
  drawGlossySpecularSweep,
  drawGoldenRacingStripes,
  drawShowroomBackdropDepth,
  drawShowroomTrustIcon,
  drawTransitionLightLeak,
  drawTruckPhotoDepthAndReflections,
  easeOutQuart,
} from './showroomVisualFx';

const FONT_DISPLAY = '"Outfit", "Plus Jakarta Sans", "Manrope", system-ui, -apple-system, sans-serif';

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

function drawWhatsappHandsetIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.5, r * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, -Math.PI * 0.72, Math.PI * 0.65, false);
  ctx.lineTo(-r * 0.84, r * 0.84);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.36);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.42, -r * 0.08, -r * 0.18);
  ctx.lineTo(-r * 0.18, -r * 0.06);
  ctx.quadraticCurveTo(-r * 0.06, r * 0.16, r * 0.14, r * 0.22);
  ctx.lineTo(r * 0.24, r * 0.1);
  ctx.quadraticCurveTo(r * 0.44, r * 0.18, r * 0.4, r * 0.36);
  ctx.quadraticCurveTo(r * 0.26, r * 0.5, -r * 0.04, r * 0.36);
  ctx.quadraticCurveTo(-r * 0.42, r * 0.14, -r * 0.44, -r * 0.2);
  ctx.quadraticCurveTo(-r * 0.44, -r * 0.32, -r * 0.34, -r * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBrandLogoCrisp(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
  isCustom: boolean
): void {
  if (!logoImg) return;
  ctx.save();
  if (isCustom) {
    const cx = x + boxW / 2;
    const cy = y + boxH / 2;
    const halo = ctx.createRadialGradient(cx, cy, boxH * 0.08, cx, cy, boxW * 0.58);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 8, y - 8, boxW + 16, boxH + 16);
  }
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  const iw = logoImg.naturalWidth || logoImg.width || boxW;
  const ih = logoImg.naturalHeight || logoImg.height || boxH;
  const fit = Math.min(boxW / iw, boxH / ih);
  const rw = iw * fit;
  const rh = ih * fit;
  ctx.drawImage(logoImg, x + (boxW - rw) / 2, y + (boxH - rh) / 2, rw, rh);
  ctx.restore();
}

/**
 * Draws a single commercial-grade frame of the animated multi-truck Feirão video (1..12 trucks).
 * Combines 2.5D showroom depth lighting, chrome reflections, silky transitions,
 * VW 17250 angled title block with racing stripes, and ultra-sharp typography.
 */
export function drawFeiraoAnimatedVideoFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: FeiraoGridConfig,
  trucks: readonly TruckItem[],
  assets: FeiraoGridRenderAssets,
  rawProgress: number,
  timelineOptions: FeiraoVideoTimelineOptions
): void {
  if (trucks.length === 0) return;

  const state = computeFeiraoVideoFrameState(rawProgress, trucks.length, timelineOptions);
  const showReflections = timelineOptions.showReflections ?? true;
  const isVertical = height >= width * 1.45;
  const isPortrait = height >= width * 1.12 && !isVertical;
  const scale = width / 1080;
  const s = (n: number) => Math.round(n * scale);

  const goldLight =
    !config.accentColor ||
    config.accentColor.toLowerCase() === '#eab308' ||
    config.accentColor.toLowerCase() === '#facc15'
      ? '#facc15'
      : config.accentColor;
  const goldDeep = goldLight === '#facc15' ? '#f59e0b' : goldLight;
  const photoFilterCss = computeTruckPhotoFilterCss(config.photoEnhancement);
  const pad = s(28);
  const contentW = width - pad * 2;
  const logoImg = assets.customLogoImg || assets.brandLogoImg;
  const isCustomLogo = Boolean(assets.customLogoImg);
  const wordmark = splitBrandWordmark(config.brandName || 'Caminhões à Venda');
  const phoneFormatted = formatPhoneDisplay(config.whatsapp || '');

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Rich metallic showroom backdrop with depth & subtle light beams
  drawShowroomBackdropDepth(ctx, width, height, goldLight, state.progress);

  // -------------------------------------------------------------------------
  // PHASE 1: CINEMATIC INTRO COVER ("FEIRÃO DO DIA — X OFERTAS")
  // -------------------------------------------------------------------------
  if (state.phase === 'intro') {
    const enterEase = easeOutQuart(Math.min(1, state.slideProgress / 0.45));
    const outroFade = state.slideProgress > 0.84 ? (state.slideProgress - 0.84) / 0.16 : 0;
    const previewTrucks = trucks.slice(0, 4);

    // Subtle animated photo mosaic backdrop with showroom reflections
    ctx.save();
    ctx.globalAlpha = 0.34 * (1 - outroFade * 0.5);
    const cols = previewTrucks.length >= 2 ? 2 : 1;
    const rows = previewTrucks.length >= 3 ? 2 : 1;
    const cw = width / cols;
    const ch = height / rows;
    previewTrucks.forEach((t, idx) => {
      const img = assets.photosByTruckId[t.id];
      if (!img) return;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      drawSmartCenteredPhoto(ctx, img, col * cw, row * ch, cw, ch, {
        role: 'thumbnail',
        zoom: 1.03 + state.slideProgress * 0.09,
        filterCss: photoFilterCss,
      });
    });
    ctx.restore();

    // Rich dark radial veil + chrome reflection glints
    const veil = ctx.createRadialGradient(
      width * 0.5,
      height * 0.46,
      s(60),
      width * 0.5,
      height * 0.46,
      height * 0.65
    );
    veil.addColorStop(0, 'rgba(3, 16, 46, 0.72)');
    veil.addColorStop(1, 'rgba(1, 7, 22, 0.96)');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);

    if (showReflections) {
      drawTruckPhotoDepthAndReflections(ctx, 0, 0, width, height, {
        progress: state.slideProgress * 0.75,
        showReflections: true,
        accentHex: goldLight,
        vignetteStrength: 0.28,
      });
    }

    const centerY = height * 0.45;
    const popScale = 0.91 + enterEase * 0.09;
    ctx.save();
    ctx.globalAlpha = 1 - outroFade * 0.75;
    ctx.translate(width / 2, centerY);
    ctx.scale(popScale, popScale);
    ctx.translate(-width / 2, -centerY);

    // Logo centered with halo
    const introLogoH = isVertical ? s(225) : s(165);
    const introLogoW = Math.round(introLogoH * 1.25);
    drawBrandLogoCrisp(
      ctx,
      logoImg,
      (width - introLogoW) / 2,
      centerY - introLogoH - s(130),
      introLogoW,
      introLogoH,
      isCustomLogo
    );

    // Brand name
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = s(16);
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 900 ${isVertical ? s(54) : s(44)}px ${FONT_DISPLAY}`;
    ctx.fillText(config.brandName || 'Caminhões à Venda', width / 2, centerY - s(84));

    // Giant Slanted Yellow Campaign Banner with 3D specular sweep
    const campTitle = (config.campaignTitle || 'FEIRÃO DO DIA').trim().toUpperCase();
    const banW = Math.round(contentW * 0.94);
    const banH = isVertical ? s(152) : s(120);
    const banX = (width - banW) / 2;
    const banY = centerY - s(32);
    const slant = Math.round(banH * 0.22);

    ctx.save();
    ctx.shadowColor = 'rgba(250, 204, 21, 0.45)';
    ctx.shadowBlur = s(28);
    const g = ctx.createLinearGradient(banX, banY, banX + banW, banY + banH);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.45, goldLight);
    g.addColorStop(1, goldDeep);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(banX + slant, banY);
    ctx.lineTo(banX + banW, banY);
    ctx.lineTo(banX + banW - slant, banY + banH);
    ctx.lineTo(banX, banY + banH);
    ctx.closePath();
    ctx.fill();
    ctx.clip();
    drawGlossySpecularSweep(ctx, banX, banY, banW, banH, state.slideProgress * 1.35, 0.62);
    ctx.restore();

    let cf = Math.round(banH * 0.56);
    ctx.font = `italic 900 ${cf}px ${FONT_DISPLAY}`;
    while (cf > s(24) && ctx.measureText(campTitle).width > banW - slant * 2 - s(24)) {
      cf -= 2;
      ctx.font = `italic 900 ${cf}px ${FONT_DISPLAY}`;
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#04122d';
    ctx.fillText(campTitle, width / 2, banY + banH * 0.52);

    // Count line + subtle golden racing accent below banner
    const countLabel = `SELEÇÃO ESPECIAL · ${trucks.length} CAMINHÕ${trucks.length === 1 ? 'O' : 'ES'} EM OFERTA`;
    const subY = banY + banH + s(56);
    ctx.fillStyle = '#f8fafc';
    let sf = isVertical ? s(34) : s(26);
    ctx.font = `800 ${sf}px ${FONT_DISPLAY}`;
    while (sf > s(16) && ctx.measureText(countLabel).width > contentW - s(24)) {
      sf -= 1;
      ctx.font = `800 ${sf}px ${FONT_DISPLAY}`;
    }
    ctx.fillText(countLabel, width / 2, subY);

    // Golden-framed preview strip of up to 4 trucks with depth reflections
    if (previewTrucks.length >= 2) {
      const stripY = subY + s(56);
      const thumbGap = s(16);
      const tCount = previewTrucks.length;
      const tw = Math.floor((contentW - thumbGap * (tCount - 1)) / tCount);
      const th = isVertical ? s(156) : s(112);
      previewTrucks.forEach((t, idx) => {
        const img = assets.photosByTruckId[t.id];
        const tx = pad + idx * (tw + thumbGap);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = s(18);
        drawRoundedRect(ctx, tx, stripY, tw, th, s(16));
        ctx.fillStyle = '#04122d';
        ctx.fill();
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, tx, stripY, tw, th, s(16));
        ctx.clip();
        if (img) {
          const thumbAdj = sanitizePhotoAdjustment(config.adjustmentsByTruckId?.[t.id]);
          drawSmartCenteredPhoto(ctx, img, tx, stripY, tw, th, {
            role: 'thumbnail',
            zoom: thumbAdj.zoom,
            nudgeX: thumbAdj.offsetX,
            nudgeY: thumbAdj.offsetY,
            filterCss: photoFilterCss,
          });
          drawTruckPhotoDepthAndReflections(ctx, tx, stripY, tw, th, {
            progress: state.slideProgress + idx * 0.15,
            showReflections: false,
            vignetteStrength: 0.14,
          });
        }
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, tx, stripY, tw, th, s(16));
        ctx.strokeStyle = goldLight;
        ctx.lineWidth = s(3.5);
        ctx.stroke();
        ctx.restore();
      });
    }

    ctx.restore();
    if (outroFade > 0) {
      drawTransitionLightLeak(ctx, 0, 0, width, height, outroFade * 0.5, goldLight);
    }
  }
  // -------------------------------------------------------------------------
  // PHASE 3: CINEMATIC OUTRO CONVERSION CTA
  // -------------------------------------------------------------------------
  else if (state.phase === 'outro') {
    const enterAlpha = easeOutQuart(Math.min(1, state.slideProgress / 0.22));
    if (showReflections) {
      drawTruckPhotoDepthAndReflections(ctx, 0, 0, width, height, {
        progress: state.slideProgress,
        showReflections: true,
        accentHex: goldLight,
        vignetteStrength: 0.3,
      });
    }

    ctx.save();
    ctx.globalAlpha = enterAlpha;
    const centerY = height * 0.43;
    const outroLogoH = isVertical ? s(225) : s(162);
    const outroLogoW = Math.round(outroLogoH * 1.25);

    drawBrandLogoCrisp(
      ctx,
      logoImg,
      (width - outroLogoW) / 2,
      centerY - outroLogoH - s(108),
      outroLogoW,
      outroLogoH,
      isCustomLogo
    );

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = s(14);
    ctx.fillStyle = '#ffffff';
    ctx.font = `italic 900 ${isVertical ? s(64) : s(48)}px ${FONT_DISPLAY}`;
    ctx.fillText('GOSTOU DE ALGUM?', width / 2, centerY - s(48));

    ctx.fillStyle = goldLight;
    ctx.font = `italic 900 ${isVertical ? s(46) : s(36)}px ${FONT_DISPLAY}`;
    ctx.fillText('FALE DIRETO COM A EQUIPE!', width / 2, centerY + s(20));

    // Big glossy 3D green WhatsApp button with icon & animated sheen
    const btnW = Math.round(contentW * 0.92);
    const btnH = isVertical ? s(152) : s(120);
    const btnX = (width - btnW) / 2;
    const btnY = centerY + s(78);

    ctx.save();
    ctx.shadowColor = 'rgba(34, 197, 94, 0.52)';
    ctx.shadowBlur = s(30);
    drawRoundedRect(ctx, btnX, btnY, btnW, btnH, btnH * 0.46);
    const waGrad = ctx.createLinearGradient(btnX, btnY, btnX, btnY + btnH);
    waGrad.addColorStop(0, '#4ade80');
    waGrad.addColorStop(0.28, '#22c55e');
    waGrad.addColorStop(1, '#14532d');
    ctx.fillStyle = waGrad;
    ctx.fill();
    ctx.strokeStyle = '#bbf7d0';
    ctx.lineWidth = s(3.5);
    ctx.stroke();
    ctx.clip();
    drawGlossySpecularSweep(ctx, btnX, btnY, btnW, btnH, state.slideProgress * 1.4, 0.52);
    ctx.restore();

    const waIconR = Math.round(btnH * 0.31);
    drawWhatsappHandsetIcon(ctx, btnX + Math.round(btnH * 0.62), btnY + btnH * 0.5, waIconR);

    ctx.shadowBlur = s(6);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${isVertical ? s(42) : s(32)}px ${FONT_DISPLAY}`;
    ctx.fillText(
      phoneFormatted ? `WhatsApp ${phoneFormatted}` : 'Chame no WhatsApp Agora',
      btnX + btnW * 0.55,
      btnY + btnH * 0.52
    );

    if (config.showQrCode && assets.qrImage) {
      const qrSize = isVertical ? s(236) : s(172);
      const qrX = (width - qrSize) / 2;
      const qrY = btnY + btnH + s(52);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = s(20);
      drawRoundedRect(ctx, qrX, qrY, qrSize, qrSize, s(20));
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = goldLight;
      ctx.lineWidth = s(4.5);
      ctx.stroke();
      ctx.drawImage(assets.qrImage, qrX + s(12), qrY + s(12), qrSize - s(24), qrSize - s(24));
      ctx.restore();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 ${isVertical ? s(26) : s(20)}px ${FONT_DISPLAY}`;
      ctx.fillText('Aponte a câmera para ver o estoque completo', width / 2, qrY + qrSize + s(32));
    }
    ctx.restore();
  }
  // -------------------------------------------------------------------------
  // PHASE 2: MODERN ARCHITECTURAL COMMERCIAL TRUCK SPOTLIGHT SLIDE (ZERO TRUCK OVERLAP)
  // -------------------------------------------------------------------------
  else {
    const truck = trucks[state.truckIndex] || trucks[0];
    const nextTruck = trucks[state.nextTruckIndex] || truck;
    const card = extractFeiraoCardData(truck, state.truckIndex);
    const callout = computeSmartTruckCallout(truck);
    const headlineParts = splitImpactHeadline(
      truck.titulo || `${truck.marca} ${truck.modelo}`,
      card.yearLabel ? [card.yearLabel] : []
    );
    const priceParts = splitPriceDisplay(card.priceText);

    // Calibrated unobstructed zone budgets matching Concessionária Vitrine
    const headerH = isVertical ? s(172) : isPortrait ? s(134) : s(108);
    const footerH = isVertical ? s(96) : isPortrait ? s(78) : s(64);
    const ctaH = isVertical ? s(132) : isPortrait ? s(104) : s(86);
    const priceRowH = config.showPrice
      ? isVertical
        ? s(140)
        : isPortrait
          ? s(108)
          : s(88)
      : 0;
    const specBarH = isVertical ? s(82) : isPortrait ? s(64) : s(52);
    const titleDockH = isVertical ? s(168) : isPortrait ? s(132) : s(108);

    const gapFooter = isVertical ? s(16) : s(12);
    const gapCta = isVertical ? s(18) : s(12);
    const gapPrice = config.showPrice ? (isVertical ? s(16) : s(12)) : 0;
    const gapSpec = isVertical ? s(14) : s(10);
    const gapTitle = isVertical ? s(14) : s(10);

    const footerTopY = height - footerH;
    const ctaY = footerTopY - gapFooter - ctaH;
    const priceY = ctaY - gapCta - priceRowH;
    const specY = priceY - gapPrice - specBarH;
    const titleTopY = specY - gapSpec - titleDockH;
    const photoBottomY = titleTopY - gapTitle;
    const photoTopY = headerH + s(2);
    const photoH = Math.max(s(260), photoBottomY - photoTopY);

    // 2A. 100% Unobstructed Showroom Photo Stage with Per-Truck Zoom/Pan & Silky Transitions
    const drawPhoto = (tItem: TruckItem, dx: number, zoomBoost: number, panShift: number) => {
      const img = assets.photosByTruckId[tItem.id];
      if (!img) {
        const ph = ctx.createLinearGradient(dx, photoTopY, dx, photoBottomY);
        ph.addColorStop(0, '#0f295c');
        ph.addColorStop(1, '#05122e');
        ctx.fillStyle = ph;
        ctx.fillRect(dx, photoTopY, width, photoH);
        return;
      }
      const adj = sanitizePhotoAdjustment(config.adjustmentsByTruckId?.[tItem.id]);
      const effZoom = Math.max(0.65, Math.min(2.2, adj.zoom * zoomBoost));
      drawSmartCenteredPhoto(ctx, img, dx, photoTopY, width, photoH, {
        role: 'hero',
        zoom: effZoom,
        nudgeX: adj.offsetX + panShift,
        nudgeY: adj.offsetY,
        filterCss: photoFilterCss,
      });
    };

    const panDir = state.truckIndex % 2 === 0 ? 1 : -1;
    const motionScale = rawProgress > 0.001 ? 1 : 0;
    const activeZoom = 1.0 + state.slideProgress * 0.065 * motionScale;
    const activePan = (state.slideProgress - 0.5) * panDir * 0.024 * motionScale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, photoTopY, width, photoH);
    ctx.clip();

    if (state.transitionProgress > 0.001 && nextTruck !== truck) {
      const t = state.transitionProgress;
      if (state.transitionType === 'slide-left') {
        const outX = -Math.round(width * 0.32 * t);
        const inX = Math.round(width * (1 - t));
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, photoTopY, Math.max(0, inX), photoH);
        ctx.clip();
        drawPhoto(truck, outX, activeZoom, activePan);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.rect(inX, photoTopY, Math.max(0, width - inX), photoH);
        ctx.clip();
        drawPhoto(nextTruck, inX, 1.02 + (1 - t) * 0.03, -panDir * 0.015);
        ctx.restore();

        const seamGrad = ctx.createLinearGradient(inX - s(44), photoTopY, inX, photoTopY);
        seamGrad.addColorStop(0, 'rgba(2, 8, 23, 0)');
        seamGrad.addColorStop(1, 'rgba(2, 8, 23, 0.68)');
        ctx.fillStyle = seamGrad;
        ctx.fillRect(inX - s(44), photoTopY, s(44), photoH);

        ctx.fillStyle = goldLight;
        ctx.fillRect(inX - s(2.5), photoTopY, s(5), photoH);
      } else if (state.transitionType === 'zoom-cut') {
        drawPhoto(truck, 0, activeZoom + t * 0.14, activePan);
        ctx.save();
        ctx.globalAlpha = t;
        drawPhoto(nextTruck, 0, 1.12 - t * 0.1, -panDir * 0.015);
        ctx.restore();
        drawTransitionLightLeak(ctx, 0, photoTopY, width, photoH, t, goldLight);
      } else if (state.transitionType === 'wipe') {
        const slantW = Math.round(width * 0.22);
        const sweepX = -slantW + t * (width + slantW * 2);
        drawPhoto(truck, 0, activeZoom, activePan);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, photoTopY);
        ctx.lineTo(sweepX + slantW, photoTopY);
        ctx.lineTo(sweepX, photoBottomY);
        ctx.lineTo(0, photoBottomY);
        ctx.closePath();
        ctx.clip();
        drawPhoto(nextTruck, 0, 1.03 - t * 0.02, -panDir * 0.015);
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = goldLight;
        ctx.lineWidth = s(8);
        ctx.shadowColor = goldLight;
        ctx.shadowBlur = s(22);
        ctx.beginPath();
        ctx.moveTo(sweepX + slantW, photoTopY);
        ctx.lineTo(sweepX, photoBottomY);
        ctx.stroke();
        ctx.restore();
      } else {
        drawPhoto(truck, 0, activeZoom + t * 0.03, activePan);
        ctx.save();
        ctx.globalAlpha = t;
        drawPhoto(nextTruck, 0, 1.03 - t * 0.02, -panDir * 0.02);
        ctx.restore();
        drawTransitionLightLeak(ctx, 0, photoTopY, width, photoH, t, goldLight);
      }
    } else {
      drawPhoto(truck, 0, activeZoom, activePan);
    }

    if (showReflections) {
      drawTruckPhotoDepthAndReflections(ctx, 0, photoTopY, width, photoH, {
        progress: state.slideProgress,
        showReflections: true,
        accentHex: goldLight,
        vignetteStrength: 0.06,
      });
    }
    ctx.restore();

    // Crisp luminous golden/cobalt edge hairline separating Photo from Title Dock
    const sepGrad = ctx.createLinearGradient(0, photoBottomY, width, photoBottomY);
    sepGrad.addColorStop(0, goldLight);
    sepGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.78)');
    sepGrad.addColorStop(1, 'rgba(37, 99, 235, 0.35)');
    ctx.fillStyle = sepGrad;
    ctx.fillRect(0, photoBottomY - Math.max(2, s(3)), width, Math.max(2, s(3)));

    // 2B. Sleek Straight Architectural Header (0 .. headerH — ZERO overlap over truck)
    ctx.save();
    const hGrad = ctx.createLinearGradient(0, 0, width, headerH);
    hGrad.addColorStop(0, '#030816');
    hGrad.addColorStop(0.55, '#081736');
    hGrad.addColorStop(1, '#040c1f');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, width, headerH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, headerH);
    ctx.clip();
    const beamShift = Math.sin(state.progress * Math.PI * 2) * width * 0.05;
    const beamGrad = ctx.createLinearGradient(
      width * 0.52 + beamShift,
      0,
      width * 0.78 + beamShift,
      headerH
    );
    beamGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    beamGrad.addColorStop(0.48, 'rgba(56, 189, 248, 0.18)');
    beamGrad.addColorStop(0.55, 'rgba(250, 204, 21, 0.12)');
    beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.6 + beamShift, 0);
    ctx.lineTo(width * 0.76 + beamShift, 0);
    ctx.lineTo(width * 0.62 + beamShift, headerH);
    ctx.lineTo(width * 0.48 + beamShift, headerH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const headerRuleGrad = ctx.createLinearGradient(0, headerH, width, headerH);
    headerRuleGrad.addColorStop(0, goldLight);
    headerRuleGrad.addColorStop(0.45, 'rgba(250, 204, 21, 0.78)');
    headerRuleGrad.addColorStop(0.78, 'rgba(56, 189, 248, 0.62)');
    headerRuleGrad.addColorStop(1, 'rgba(56, 189, 248, 0.2)');
    ctx.fillStyle = headerRuleGrad;
    ctx.fillRect(0, headerH - Math.max(2, s(2.5)), width, Math.max(2, s(2.5)));
    ctx.restore();

    const logoH = Math.round(headerH * 0.76);
    const logoW = Math.round(logoH * 1.15);
    const logoY = Math.round((headerH - logoH) / 2);
    drawBrandLogoCrisp(ctx, logoImg, pad, logoY, logoW, logoH, isCustomLogo);

    const wmX = logoImg ? pad + logoW + s(14) : pad;
    const rightReserve = Math.round(width * 0.36);
    const wmMaxW = Math.max(s(190), width - pad - rightReserve - wmX - s(12));
    let wmF1 = isVertical ? s(40) : isPortrait ? s(32) : s(26);
    let wmF2 = isVertical ? s(42) : isPortrait ? s(33) : s(27);
    const wmSubF = isVertical ? s(15) : isPortrait ? s(12.5) : s(10.5);
    const hasW2 = Boolean(wordmark.line2?.trim());
    const wmBlockH = hasW2
      ? Math.round(wmF1 * 0.96 + wmF2 * 1.04 + wmSubF * 1.35)
      : Math.round(wmF1 * 1.1 + wmSubF * 1.35);
    const wmY = Math.max(s(12), Math.round((headerH - wmBlockH) / 2));

    ctx.save();
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = s(8);
    ctx.font = `800 ${wmF1}px ${FONT_DISPLAY}`;
    while (wmF1 > s(17) && ctx.measureText(wordmark.line1).width > wmMaxW) {
      wmF1 -= 1;
      ctx.font = `800 ${wmF1}px ${FONT_DISPLAY}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(wordmark.line1, wmX, wmY);
    if (hasW2) {
      const w2Y = wmY + Math.round(wmF1 * 0.96);
      ctx.font = `900 ${wmF2}px ${FONT_DISPLAY}`;
      while (wmF2 > s(17) && ctx.measureText(wordmark.line2).width > wmMaxW) {
        wmF2 -= 1;
        ctx.font = `900 ${wmF2}px ${FONT_DISPLAY}`;
      }
      const g2 = ctx.createLinearGradient(wmX, w2Y, wmX, w2Y + wmF2);
      g2.addColorStop(0, '#fef08a');
      g2.addColorStop(0.55, goldLight);
      g2.addColorStop(1, goldDeep);
      ctx.fillStyle = g2;
      ctx.fillText(wordmark.line2, wmX, w2Y);
    }
    const subY =
      wmY + (hasW2 ? Math.round(wmF1 * 0.96) + Math.round(wmF2 * 1.04) : Math.round(wmF1 * 1.1));
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 ${wmSubF}px ${FONT_DISPLAY}`;
    ctx.fillText('COMPRA  ·  VENDA  ·  TROCA', wmX, subY);
    ctx.restore();

    // Top-right Editorial Campaign & Counter Lockup (No curved swoosh)
    {
      const barW = Math.max(s(4), 4);
      const barH = Math.round(headerH * 0.56);
      const barX = width - pad - barW;
      const barY = Math.round((headerH - barH) / 2);

      const accentBarGrad = ctx.createLinearGradient(barX, barY, barX, barY + barH);
      accentBarGrad.addColorStop(0, '#fef08a');
      accentBarGrad.addColorStop(0.5, goldLight);
      accentBarGrad.addColorStop(1, goldDeep);
      ctx.fillStyle = accentBarGrad;
      drawRoundedRect(ctx, barX, barY, barW, barH, barW / 2);
      ctx.fill();

      const textRightX = barX - s(14);
      const maxLockupW = Math.round(width * 0.34);
      const campTitle = (config.campaignTitle || 'FEIRÃO DO DIA').trim().toUpperCase();
      let pf = isVertical ? s(24) : isPortrait ? s(19) : s(16);
      const cf = isVertical ? s(22) : isPortrait ? s(18) : s(15);
      const kf = isVertical ? s(14) : isPortrait ? s(11.5) : s(10);

      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = s(6);
      const midY = headerH * 0.52;

      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 ${kf}px ${FONT_DISPLAY}`;
      ctx.fillText('VITRINE OFICIAL', textRightX, midY - Math.round(pf * 1.02));

      ctx.fillStyle = goldLight;
      ctx.font = `900 ${pf}px ${FONT_DISPLAY}`;
      while (pf > s(13) && ctx.measureText(campTitle).width > maxLockupW) {
        pf -= 1;
        ctx.font = `900 ${pf}px ${FONT_DISPLAY}`;
      }
      ctx.fillText(campTitle, textRightX, midY);

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${cf}px ${FONT_DISPLAY}`;
      ctx.fillText(state.counterLabel, textRightX, midY + Math.round(pf * 1.02));
      ctx.restore();
    }

    // 2C + 2D. Dedicated Modern Title, Callout Badge & Year Dock (Strictly BELOW Photo — Zero Truck Occlusion)
    {
      const enterEase = easeOutQuart(Math.min(1, state.slideProgress / 0.18));
      const row1H = Math.round(titleDockH * 0.32);
      const row1CenterY = titleTopY + Math.round(row1H * 0.52);

      // Row 1 Left: High-Conversion Callout Pill
      const bH = Math.max(s(28), Math.round(row1H * 0.84));
      const bY = row1CenterY - bH / 2;
      ctx.save();
      ctx.globalAlpha = enterEase;
      ctx.font = `900 ${Math.round(bH * 0.44)}px ${FONT_DISPLAY}`;
      const bW = Math.min(contentW * 0.56, ctx.measureText(callout.label).width + s(32));
      drawRoundedRect(ctx, pad, bY, bW, bH, s(10));
      ctx.fillStyle =
        callout.tone === 'green'
          ? '#16a34a'
          : callout.tone === 'blue'
            ? '#1d4ed8'
            : goldLight;
      ctx.fill();
      ctx.strokeStyle = callout.tone === 'gold' ? '#ffffff' : '#fef08a';
      ctx.lineWidth = s(2);
      ctx.stroke();

      ctx.fillStyle = callout.tone === 'gold' ? '#04122d' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(callout.label, pad + bW / 2, bY + bH / 2 + s(1));

      // Row 1 Right: Year Label + 3 Slanted Golden Racing Stripes
      if (card.yearLabel) {
        const yf = isVertical ? s(30) : isPortrait ? s(24) : s(20);
        ctx.font = `900 ${yf}px ${FONT_DISPLAY}`;
        const yearTxt = card.yearLabel.toUpperCase();
        const stripeAreaW = isVertical ? s(78) : s(60);
        const yearRightX = width - pad - stripeAreaW - s(12);

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(yearTxt, yearRightX, row1CenterY + s(1));

        drawGoldenRacingStripes(
          ctx,
          width - pad - stripeAreaW,
          row1CenterY - Math.round(yf * 0.42),
          Math.round(yf * 0.84),
          width - pad,
          goldLight,
          goldDeep
        );
      }
      ctx.restore();

      // Row 2: Crisp High-Impact Brand + Giant Gold Model + White Traction Headline
      const headlineY = titleTopY + row1H + (isVertical ? s(10) : s(6));
      const headlineRowH = Math.max(s(40), titleDockH - row1H - s(10));
      const brandTxt = headlineParts.brandLine ? `${headlineParts.brandLine} ` : '';
      const modelTxt = headlineParts.modelHighlight || card.title;
      const tractTxt = headlineParts.tractionSuffix || card.tractionLabel;
      const tractDisplay = tractTxt ? ` ${tractTxt}` : '';

      let mf = isVertical ? s(68) : isPortrait ? s(54) : s(44);
      let bf = Math.round(mf * 0.72);
      let tf = Math.round(mf * 0.74);

      const measureTotalHeadline = (mSize: number) => {
        const bSize = Math.round(mSize * 0.72);
        const tSize = Math.round(mSize * 0.74);
        let w = 0;
        if (brandTxt) {
          ctx.font = `800 ${bSize}px ${FONT_DISPLAY}`;
          w += ctx.measureText(brandTxt).width;
        }
        ctx.font = `italic 900 ${mSize}px ${FONT_DISPLAY}`;
        w += ctx.measureText(modelTxt).width;
        if (tractDisplay) {
          ctx.font = `900 ${tSize}px ${FONT_DISPLAY}`;
          w += ctx.measureText(tractDisplay).width;
        }
        return w;
      };

      while (mf > s(24) && measureTotalHeadline(mf) > contentW) {
        mf -= 2;
      }
      bf = Math.round(mf * 0.72);
      tf = Math.round(mf * 0.74);

      ctx.save();
      ctx.globalAlpha = enterEase;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = s(10);
      ctx.shadowOffsetY = s(3);

      const cy = headlineY + headlineRowH * 0.5;
      let curX = pad;

      if (brandTxt) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${bf}px ${FONT_DISPLAY}`;
        ctx.fillText(brandTxt, curX, cy + Math.round((mf - bf) * 0.14));
        curX += ctx.measureText(brandTxt).width;
      }

      const mGrad = ctx.createLinearGradient(curX, cy - mf * 0.5, curX, cy + mf * 0.5);
      mGrad.addColorStop(0, '#fef08a');
      mGrad.addColorStop(0.5, goldLight);
      mGrad.addColorStop(1, goldDeep);
      ctx.fillStyle = mGrad;
      ctx.font = `italic 900 ${mf}px ${FONT_DISPLAY}`;
      ctx.fillText(modelTxt, curX, cy);
      curX += ctx.measureText(modelTxt).width;

      if (tractDisplay) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${tf}px ${FONT_DISPLAY}`;
        ctx.fillText(tractDisplay, curX, cy + Math.round((mf - tf) * 0.12));
      }
      ctx.restore();
    }

    // 2E. Horizontal Glass-Bevel Spec Bar with Bright Golden Vector Icons
    {
      const barRadius = Math.round(specBarH * 0.28);
      ctx.save();
      drawRoundedRect(ctx, pad, specY, contentW, specBarH, barRadius);
      const barGrad = ctx.createLinearGradient(pad, specY, pad, specY + specBarH);
      barGrad.addColorStop(0, 'rgba(7, 26, 66, 0.95)');
      barGrad.addColorStop(1, 'rgba(2, 10, 28, 0.98)');
      ctx.fillStyle = barGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.48)';
      ctx.lineWidth = s(2.2);
      ctx.stroke();

      // Subtle glossy top rim highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(pad + barRadius, specY + s(1.5), contentW - barRadius * 2, s(2));

      const kmStr =
        truck.quilometragem > 0
          ? formatTruckKmCompact(truck.quilometragem)
          : card.tractionLabel || 'Revisado';
      const specEntries: { icon: TruckSpecIconKind; label: string }[] = [
        { icon: card.implementIcon, label: card.implementLabel },
        { icon: 'fuel', label: 'Diesel' },
        { icon: truck.quilometragem > 0 ? 'speed' : 'axle', label: kmStr },
        { icon: 'location', label: card.cityState },
      ];

      const weights = specEntries.map((e) => Math.max(8, Math.min(18, e.label.length + 3)));
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      let colX = pad;
      const iconSize = Math.round(specBarH * 0.54);

      specEntries.forEach((entry, idx) => {
        const colW = (contentW * weights[idx]) / totalW;
        const cy = specY + specBarH * 0.5;
        if (idx > 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.26)';
          ctx.fillRect(Math.round(colX), Math.round(specY + specBarH * 0.16), s(1.8), Math.round(specBarH * 0.68));
        }
        let sf = isVertical ? s(29) : isPortrait ? s(23) : s(19);
        ctx.font = `800 ${sf}px ${FONT_DISPLAY}`;
        const maxTw = Math.max(s(40), colW - iconSize - s(24));
        while (sf > s(14) && ctx.measureText(entry.label).width > maxTw) {
          sf -= 1;
          ctx.font = `800 ${sf}px ${FONT_DISPLAY}`;
        }
        const tw = ctx.measureText(entry.label).width;
        const startX = colX + Math.max(s(8), (colW - (iconSize + s(8) + tw)) / 2);
        drawTruckSpecVectorIcon(ctx, entry.icon, startX + iconSize * 0.5, cy, iconSize, goldLight, '#04122d');
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(entry.label, startX + iconSize + s(8), cy + s(1));
        colX += colW;
      });
      ctx.restore();
    }

    // 2F. Giant Slanted Yellow Price Ribbon + Right-Side Tagline & Curved Golden Swoosh (VW 17250!)
    if (config.showPrice && priceRowH > 0) {
      const ribbonW = Math.round(contentW * 0.70);
      const slant = Math.round(priceRowH * 0.22);

      ctx.save();
      ctx.shadowColor = 'rgba(250, 204, 21, 0.38)';
      ctx.shadowBlur = s(24);
      ctx.shadowOffsetY = s(6);
      const pGrad = ctx.createLinearGradient(pad, priceY, pad + ribbonW, priceY + priceRowH);
      pGrad.addColorStop(0, '#fef08a');
      pGrad.addColorStop(0.38, goldLight);
      pGrad.addColorStop(1, goldDeep);
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(pad + slant, priceY);
      ctx.lineTo(pad + ribbonW, priceY);
      ctx.lineTo(pad + ribbonW - slant, priceY + priceRowH);
      ctx.lineTo(pad, priceY + priceRowH);
      ctx.closePath();
      ctx.fill();
      ctx.clip();
      if (showReflections) {
        drawGlossySpecularSweep(ctx, pad, priceY, ribbonW, priceRowH, state.slideProgress * 1.45, 0.58);
      }
      ctx.restore();

      // Prefix + Huge Price Digits
      ctx.save();
      ctx.fillStyle = '#04122d';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const prefFont = Math.round(priceRowH * 0.36);
      let amtFont = Math.round(priceRowH * 0.68);
      const maxPriceW = ribbonW - slant * 2 - s(24);
      const prefW = priceParts.prefix
        ? (() => {
            ctx.font = `italic 900 ${prefFont}px ${FONT_DISPLAY}`;
            return ctx.measureText(`${priceParts.prefix} `).width;
          })()
        : 0;
      ctx.font = `italic 900 ${amtFont}px ${FONT_DISPLAY}`;
      while (amtFont > s(26) && ctx.measureText(priceParts.amount).width > maxPriceW - prefW) {
        amtFont -= 2;
        ctx.font = `italic 900 ${amtFont}px ${FONT_DISPLAY}`;
      }
      const totalPw = prefW + ctx.measureText(priceParts.amount).width;
      const startPx = pad + slant * 0.55 + Math.max(0, (ribbonW - slant - totalPw) / 2);
      if (priceParts.prefix) {
        ctx.font = `italic 900 ${prefFont}px ${FONT_DISPLAY}`;
        ctx.fillText(priceParts.prefix, startPx, priceY + priceRowH * 0.54);
      }
      ctx.font = `italic 900 ${amtFont}px ${FONT_DISPLAY}`;
      ctx.fillText(priceParts.amount, startPx + prefW, priceY + priceRowH * 0.52);
      ctx.restore();

      // Right-Side Tagline + Golden Swoosh
      const tagCx = pad + ribbonW + (contentW - ribbonW) * 0.52;
      const tagLines =
        truck.abaixo_fipe || (truck.preco_fipe && truck.preco_fipe > truck.preco)
          ? ['Oportunidade', 'abaixo da FIPE', 'aproveite agora!']
          : ['Qualidade e', 'procedência em', 'um só lugar!'];
      const tagFont = isVertical ? s(26) : isPortrait ? s(20) : s(17);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      tagLines.forEach((ln, idx) => {
        ctx.fillStyle = idx === 2 ? goldLight : '#ffffff';
        ctx.font = `italic ${idx === 2 ? 900 : 800} ${tagFont}px ${FONT_DISPLAY}`;
        ctx.fillText(ln, tagCx, priceY + priceRowH * (0.24 + idx * 0.25));
      });
      // Curved golden swoosh under tagline
      const swY = priceY + priceRowH * 0.93;
      const swW = (contentW - ribbonW) * 0.86;
      ctx.strokeStyle = goldLight;
      ctx.lineWidth = s(4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tagCx - swW * 0.5, swY + s(4));
      ctx.quadraticCurveTo(tagCx, swY - s(8), tagCx + swW * 0.5, swY - s(2));
      ctx.stroke();
      ctx.restore();
    }

    // 2G. Glossy 3D Green WhatsApp CTA Pill + Golden-Framed QR Code
    {
      const hasQr = Boolean(config.showQrCode && assets.qrImage);
      const qrS = hasQr ? ctaH : 0;
      const ctaW = hasQr ? contentW - qrS - s(18) : contentW;

      ctx.save();
      ctx.shadowColor = 'rgba(22, 163, 74, 0.48)';
      ctx.shadowBlur = s(22);
      drawRoundedRect(ctx, pad, ctaY, ctaW, ctaH, ctaH * 0.46);
      const wGrad = ctx.createLinearGradient(pad, ctaY, pad, ctaY + ctaH);
      wGrad.addColorStop(0, '#4ade80');
      wGrad.addColorStop(0.28, '#22c55e');
      wGrad.addColorStop(1, '#14532d');
      ctx.fillStyle = wGrad;
      ctx.fill();
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = s(2.8);
      ctx.stroke();
      ctx.clip();
      if (showReflections) {
        drawGlossySpecularSweep(ctx, pad, ctaY, ctaW, ctaH, state.slideProgress * 1.2 + 0.35, 0.42);
      }
      ctx.restore();

      const waR = Math.round(ctaH * 0.32);
      const waCx = pad + Math.round(ctaH * 0.58);
      drawWhatsappHandsetIcon(ctx, waCx, ctaY + ctaH * 0.5, waR);

      const textX = waCx + waR + s(18);
      const textMaxW = ctaW - (textX - pad) - s(20);
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      let f1 = isVertical ? s(37) : isPortrait ? s(29) : s(24);
      const l1 = 'Entre em contato pelo WhatsApp';
      ctx.font = `900 ${f1}px ${FONT_DISPLAY}`;
      while (f1 > s(16) && ctx.measureText(l1).width > textMaxW) {
        f1 -= 1;
        ctx.font = `900 ${f1}px ${FONT_DISPLAY}`;
      }
      if (phoneFormatted) {
        ctx.fillText(l1, textX, ctaY + ctaH * 0.36);
        ctx.fillStyle = '#fef08a';
        ctx.font = `800 ${Math.round(f1 * 0.84)}px ${FONT_DISPLAY}`;
        ctx.fillText(phoneFormatted, textX, ctaY + ctaH * 0.7);
      } else {
        ctx.fillText(l1, textX, ctaY + ctaH * 0.52);
      }
      ctx.restore();

      if (hasQr && assets.qrImage) {
        const qx = pad + ctaW + s(18);
        ctx.save();
        drawRoundedRect(ctx, qx, ctaY, qrS, qrS, s(16));
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = goldLight;
        ctx.lineWidth = s(3.5);
        ctx.stroke();
        ctx.drawImage(assets.qrImage, qx + s(7), ctaY + s(7), qrS - s(14), qrS - s(14));
        ctx.restore();
      }
    }

    // 2H. Vector Trust Footer Strip (Negociação Segura | Veículos Revisados | Todo o Brasil)
    {
      ctx.save();
      const footGrad = ctx.createLinearGradient(0, footerTopY, 0, height);
      footGrad.addColorStop(0, 'rgba(6, 23, 56, 0.94)');
      footGrad.addColorStop(1, '#010716');
      ctx.fillStyle = footGrad;
      ctx.fillRect(0, footerTopY, width, footerH);

      ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
      ctx.fillRect(0, footerTopY, width, s(2));

      const items: { icon: 'handshake' | 'shield' | 'pin'; l1: string; l2: string }[] = [
        { icon: 'handshake', l1: 'Negociação', l2: 'Segura' },
        { icon: 'shield', l1: 'Veículos', l2: 'Revisados' },
        { icon: 'pin', l1: 'Atendimento em', l2: 'Todo o Brasil' },
      ];
      const colW = contentW / 3;
      const iconS = Math.round(footerH * 0.46);
      const fSize = isVertical ? s(22) : isPortrait ? s(17) : s(14.5);

      items.forEach((it, idx) => {
        const cx = pad + colW * idx;
        const cy = footerTopY + footerH * 0.52;
        if (idx > 0) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
          ctx.fillRect(Math.round(cx), Math.round(footerTopY + footerH * 0.22), s(2), Math.round(footerH * 0.56));
        }
        ctx.font = `800 ${fSize}px ${FONT_DISPLAY}`;
        const tw = Math.max(ctx.measureText(it.l1).width, ctx.measureText(it.l2).width);
        const startX = cx + Math.max(s(8), (colW - (iconS + s(10) + tw)) / 2);
        drawShowroomTrustIcon(ctx, it.icon, startX + iconS * 0.5, cy, iconS, goldLight);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.l1, startX + iconS + s(10), cy - Math.round(fSize * 0.52));
        ctx.fillText(it.l2, startX + iconS + s(10), cy + Math.round(fSize * 0.55));
      });
      ctx.restore();
    }
  }

  // Top Segmented Progress Bar across all slides
  {
    const barY = s(12);
    const barH = s(6);
    const segs = Math.max(1, state.segmentCount);
    const gap = s(6);
    const segW = (contentW - gap * (segs - 1)) / segs;
    for (let i = 0; i < segs; i++) {
      const sx = pad + i * (segW + gap);
      drawRoundedRect(ctx, sx, barY, segW, barH, s(3));
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fill();

      const fill =
        i < state.segmentIndex
          ? 1
          : i === state.segmentIndex
            ? Math.max(0.08, state.slideProgress)
            : 0;
      if (fill > 0) {
        drawRoundedRect(ctx, sx, barY, Math.max(s(6), segW * fill), barH, s(3));
        ctx.fillStyle = goldLight;
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

export async function exportFeiraoAnimatedVideo(
  config: FeiraoGridConfig,
  trucks: readonly TruckItem[],
  assets: FeiraoGridRenderAssets,
  timelineOptions: FeiraoVideoTimelineOptions,
  quality: FeiraoVideoQualityId = 'fullhd',
  onProgress?: (pct: number) => void
): Promise<{
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  width: number;
  height: number;
  durationSec: number;
}> {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Gravação de vídeo não suportada neste navegador.');
  }
  if (trucks.length === 0) {
    throw new Error('Selecione ao menos 1 caminhão para gerar o vídeo do Feirão.');
  }

  const baseSpec = getFeiraoFormatSpec(config.format);
  const scaleDown = quality === 'hd' ? 720 / 1080 : 1;
  const width = Math.round(baseSpec.width * scaleDown);
  const height = Math.round(baseSpec.height * scaleDown);
  const bitrate = quality === 'hd' ? 6_500_000 : 12_000_000;
  const fps = 30;
  const durationSec = computeFeiraoVideoTotalDuration(trucks.length, timelineOptions);
  const durationMs = Math.round(durationSec * 1000);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto Canvas 2D indisponível para gravação de vídeo.');
  }

  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const chosenMime =
    candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) || 'video/webm';
  const extension: 'mp4' | 'webm' = chosenMime.includes('mp4') ? 'mp4' : 'webm';

  drawFeiraoAnimatedVideoFrame(ctx, width, height, config, trucks, assets, 0, timelineOptions);

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: chosenMime,
    videoBitsPerSecond: bitrate,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = async () => {
      try {
        let blob = new Blob(chunks, { type: chosenMime });
        if (extension === 'webm') {
          blob = await patchWebmDurationBlob(blob, durationMs);
        }
        resolve(blob);
      } catch (err) {
        reject(err);
      }
    };
    recorder.onerror = () => reject(new Error('Falha durante a codificação do vídeo do Feirão.'));
  });

  recorder.start(250);
  const startTime = performance.now();

  await new Promise<void>((resolve) => {
    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      drawFeiraoAnimatedVideoFrame(
        ctx,
        width,
        height,
        config,
        trucks,
        assets,
        progress,
        timelineOptions
      );
      if (onProgress) onProgress(Math.round(progress * 100));
      if (elapsed < durationMs) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(step);
  });

  recorder.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  const blob = await recordingDone;

  return {
    blob,
    mimeType: chosenMime,
    extension,
    width,
    height,
    durationSec,
  };
}
