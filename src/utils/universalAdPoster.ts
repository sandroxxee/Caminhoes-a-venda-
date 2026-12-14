import type { TruckItem } from '../types';
import { releaseCanvasMemory } from './memoryOptimization';
import {
  drawOfficialBrandLogoOnCanvas,
  loadOfficialBrandLogoImage,
} from './pdfOfertaTheme';
import {
  DatasheetIconName,
  TruckDatasheetModel,
  TruckDatasheetOptions,
  buildTruckDatasheetModel,
  formatDatasheetPriceSummary,
  generateTruckQrCodeDataUrl,
  sanitizePdfText,
} from './truckDatasheet';
import {
  DATASHEET_IMAGE_RESOLUTIONS,
  DatasheetImageResolutionId,
  DatasheetImageSizeId,
  getDatasheetImageSizePreset,
} from './truckDatasheetImage';
import {
  buildSmartVehicleTitleParts,
  drawTruckBrandEmblemBadge,
} from './truckBrandEmblems';

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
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

function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  innerColor: string,
  outerColor = 'rgba(255, 255, 255, 0)'
): void {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
}

function clipTextSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (ctx.measureText(cleaned).width <= maxWidth) return cleaned;
  let cut = cleaned;
  while (cut.length > 3 && ctx.measureText(`${cut}...`).width > maxWidth) {
    cut = cut.slice(0, -1).trimEnd();
  }
  return `${cut}...`;
}

const fitTextLine = clipTextSingleLine;

function resolvePosterFontStack(fontFamily: TruckDatasheetOptions['fontFamily']): string {
  switch (fontFamily) {
    case 'times':
      return 'Georgia, "Times New Roman", serif';
    case 'courier':
      return '"JetBrains Mono", "Courier New", monospace';
    case 'helvetica':
      return '"Helvetica Neue", Arial, sans-serif';
    case 'site':
    default:
      return '"Outfit", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  }
}

function loadRawPhotoImage(url: string, timeoutMs = 7000): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      resolve(val);
    };
    const timer =
      typeof window !== 'undefined' ? window.setTimeout(() => finish(null), timeoutMs) : null;
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => finish(img);
      img.onerror = () => finish(null);
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

/**
 * Draws a crisp, rounded photo with clean white border, soft ambient elevation shadow,
 * and smart aspect-preserving cover/contain framing directly on the light sky canvas.
 */
function drawCleanFramedPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  borderPx: number
): void {
  // Soft ambient shadow beneath card
  ctx.save();
  ctx.shadowColor = 'rgba(10, 32, 76, 0.22)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  traceRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // Clip inner photo area
  ctx.save();
  traceRoundedRect(
    ctx,
    x + borderPx,
    y + borderPx,
    w - borderPx * 2,
    h - borderPx * 2,
    Math.max(4, radius - borderPx)
  );
  ctx.clip();

  const innerX = x + borderPx;
  const innerY = y + borderPx;
  const innerW = w - borderPx * 2;
  const innerH = h - borderPx * 2;

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    const srcAspect = srcW / srcH;
    const dstAspect = innerW / innerH;
    const isVerticalPortraitInWideSlot = srcAspect < 0.85 && dstAspect > 1.35;

    if (isVerticalPortraitInWideSlot) {
      // Soft blurred backdrop + uncropped vertical portrait photo
      ctx.save();
      try {
        ctx.filter = 'blur(18px) brightness(0.75) saturate(1.1)';
      } catch {
        // ignore
      }
      const bgScale = Math.max(innerW / srcW, innerH / srcH) * 1.1;
      const bw = srcW * bgScale;
      const bh = srcH * bgScale;
      ctx.drawImage(img, innerX + (innerW - bw) / 2, innerY + (innerH - bh) / 2, bw, bh);
      ctx.restore();

      const scale = Math.min(innerW / srcW, innerH / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      ctx.drawImage(img, innerX + (innerW - dw) / 2, innerY + (innerH - dh) / 2, dw, dh);
    } else {
      let sx = 0;
      let sy = 0;
      let sw = srcW;
      let sh = srcH;
      if (srcAspect > dstAspect) {
        sw = srcH * dstAspect;
        sx = (srcW - sw) / 2;
      } else if (srcAspect < dstAspect) {
        sh = srcW / dstAspect;
        sy = (srcH - sh) * 0.56;
      }
      ctx.drawImage(img, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
    }
  } else {
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(innerX, innerY, innerW, innerH);
    drawBoldNavyIcon(ctx, 'truck', innerX + innerW / 2 - 42, innerY + innerH / 2 - 42, 84, '#0b2a66');
  }

  ctx.restore();

  // Crisp white photographic border frame
  traceRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = borderPx;
  ctx.stroke();
}

/**
 * Draws the slanted deep-navy highlight ribbon on the bottom-left corner of the hero photo:
 * e.g. [Gold Check] "Excelente estado" / "Pronto para trabalhar!"
 */
function drawHeroHighlightRibbon(
  ctx: CanvasRenderingContext2D,
  photoX: number,
  photoY: number,
  photoW: number,
  photoH: number,
  photoRadius: number,
  borderPx: number,
  topText: string,
  bottomText: string,
  fontStack: string
): void {
  const innerX = photoX + borderPx;
  const innerY = photoY + borderPx;
  const innerW = photoW - borderPx * 2;
  const innerH = photoH - borderPx * 2;

  const ribbonH = Math.max(72, Math.round(innerH * 0.165));
  const topFont = Math.max(19, Math.round(ribbonH * 0.27));
  const botFont = Math.max(21, Math.round(ribbonH * 0.3));

  ctx.save();
  traceRoundedRect(ctx, innerX, innerY, innerW, innerH, Math.max(4, photoRadius - borderPx));
  ctx.clip();

  ctx.font = `italic 800 ${botFont}px ${fontStack}`;
  const textW = Math.max(
    ctx.measureText(topText).width,
    ctx.measureText(bottomText).width
  );
  const iconR = Math.round(ribbonH * 0.28);
  const ribbonW = Math.min(innerW * 0.72, Math.max(270, textW + iconR * 2 + 88));
  const ry = innerY + innerH - ribbonH;

  // Dynamic slanted deep-navy ribbon
  const rg = ctx.createLinearGradient(innerX, ry, innerX + ribbonW, ry + ribbonH);
  rg.addColorStop(0, 'rgba(3, 16, 44, 0.96)');
  rg.addColorStop(0.75, 'rgba(9, 36, 86, 0.94)');
  rg.addColorStop(1, 'rgba(13, 49, 114, 0.9)');

  ctx.beginPath();
  ctx.moveTo(innerX - 4, ry - 4);
  ctx.lineTo(innerX + ribbonW - 24, ry + 10);
  ctx.lineTo(innerX + ribbonW + 10, innerY + innerH + 4);
  ctx.lineTo(innerX - 4, innerY + innerH + 4);
  ctx.closePath();
  ctx.fillStyle = rg;
  ctx.fill();

  // Subtle bright sky specular accent along top slanted edge
  ctx.beginPath();
  ctx.moveTo(innerX - 4, ry - 4);
  ctx.lineTo(innerX + ribbonW - 24, ry + 10);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Golden checkmark ring icon
  const cx = innerX + 26 + iconR;
  const cy = ry + ribbonH * 0.54;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(3.5, iconR * 0.19);
  ctx.beginPath();
  ctx.arc(cx, cy, iconR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - iconR * 0.42, cy + iconR * 0.02);
  ctx.lineTo(cx - iconR * 0.08, cy + iconR * 0.36);
  ctx.lineTo(cx + iconR * 0.48, cy - iconR * 0.34);
  ctx.stroke();

  // 2-line italic text (white + gold)
  const tx = cx + iconR + 18;
  const maxTextW = ribbonW - (tx - innerX) - 24;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.font = `italic 700 ${topFont}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clipTextSingleLine(ctx, topText, maxTextW), tx, ry + ribbonH * 0.36);

  ctx.font = `italic 800 ${botFont}px ${fontStack}`;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(clipTextSingleLine(ctx, bottomText, maxTextW), tx, ry + ribbonH * 0.72);

  ctx.restore();
}

/**
 * Draws bold, solid-style automotive icons in deep navy (for the white Ficha Técnica card)
 * or crisp white (for dark bars), matching the high-contrast silhouette weight of the reference!
 */
function drawBoldNavyIcon(
  ctx: CanvasRenderingContext2D,
  icon: DatasheetIconName,
  x: number,
  y: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (icon) {
    case 'truck':
    case 'truckFront': {
      // Solid heavy cargo truck silhouette
      traceRoundedRect(ctx, 1.5, 5, 13, 10.5, 1.8);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(15.5, 8.2);
      ctx.lineTo(19.5, 8.2);
      ctx.lineTo(22.2, 11.4);
      ctx.lineTo(22.2, 15.5);
      ctx.lineTo(15.5, 15.5);
      ctx.closePath();
      ctx.fill();
      // Cab window cutout
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(16.8, 9.6);
      ctx.lineTo(19.0, 9.6);
      ctx.lineTo(20.6, 11.6);
      ctx.lineTo(16.8, 11.6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = color;
      // Wheels
      ctx.beginPath();
      ctx.arc(6.2, 17.6, 2.7, 0, Math.PI * 2);
      ctx.arc(18.2, 17.6, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6.2, 17.6, 1.1, 0, Math.PI * 2);
      ctx.arc(18.2, 17.6, 1.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'calendar': {
      traceRoundedRect(ctx, 2.5, 4.5, 19, 17, 2.6);
      ctx.stroke();
      ctx.fillRect(2.5, 4.5, 19, 5);
      ctx.beginPath();
      ctx.moveTo(7.5, 2);
      ctx.lineTo(7.5, 6);
      ctx.moveTo(16.5, 2);
      ctx.lineTo(16.5, 6);
      ctx.stroke();
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillRect(5.2 + c * 3.8, 11.8 + r * 3.8, 2.4, 2.4);
        }
      }
      break;
    }
    case 'fuel': {
      traceRoundedRect(ctx, 3.5, 3, 11, 18, 2.2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      traceRoundedRect(ctx, 5.5, 5.2, 7, 5.2, 1);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillRect(2, 19.6, 14, 2.2);
      ctx.beginPath();
      ctx.moveTo(14.5, 7.5);
      ctx.lineTo(18.8, 10.5);
      ctx.lineTo(18.8, 17.2);
      ctx.arc(17.2, 17.2, 1.6, 0, Math.PI);
      ctx.stroke();
      break;
    }
    case 'steeringWheel': {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(12, 12, 9.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(3.5, 11);
      ctx.lineTo(20.5, 11);
      ctx.moveTo(12, 14);
      ctx.lineTo(12, 21);
      ctx.stroke();
      break;
    }
    case 'cog': {
      ctx.beginPath();
      ctx.arc(12, 12, 7.2, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.save();
        ctx.translate(12 + Math.cos(a) * 8.4, 12 + Math.sin(a) * 8.4);
        ctx.rotate(a);
        traceRoundedRect(ctx, -2.0, -2.0, 4.0, 4.0, 0.8);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(12, 12, 3.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'gauge': {
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(12, 14, 9.2, Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();
      // Tick marks
      for (let i = 0; i <= 4; i++) {
        const a = Math.PI + (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(12 + Math.cos(a) * 6.5, 14 + Math.sin(a) * 6.5);
        ctx.lineTo(12 + Math.cos(a) * 8.6, 14 + Math.sin(a) * 8.6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(12, 14);
      ctx.lineTo(17.2, 8.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 14, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'engine': {
      traceRoundedRect(ctx, 5, 8.2, 12.5, 10, 2.2);
      ctx.fill();
      ctx.fillRect(8.5, 4.2, 6, 2.2);
      ctx.fillRect(10.5, 6.2, 2.2, 2.4);
      ctx.fillRect(2, 10.5, 3, 5.5);
      ctx.beginPath();
      ctx.moveTo(17.5, 10.4);
      ctx.lineTo(22, 9.2);
      ctx.lineTo(22, 17.2);
      ctx.lineTo(17.5, 16);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'suspension': {
      ctx.lineWidth = 2.7;
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(12, 5.5);
      ctx.moveTo(7.5, 6.5);
      ctx.lineTo(16.5, 8.8);
      ctx.lineTo(7.5, 11.2);
      ctx.lineTo(16.5, 13.6);
      ctx.lineTo(7.5, 16.0);
      ctx.lineTo(16.5, 18.2);
      ctx.moveTo(12, 19);
      ctx.lineTo(12, 22);
      ctx.stroke();
      break;
    }
    case 'axle': {
      ctx.fillRect(6, 10.6, 12, 2.8);
      traceRoundedRect(ctx, 2, 5, 4.8, 14, 1.8);
      ctx.fill();
      traceRoundedRect(ctx, 17.2, 5, 4.8, 14, 1.8);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(12, 12, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'box': {
      traceRoundedRect(ctx, 2.5, 6, 19, 13.5, 2.4);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(2.5, 11.2);
      ctx.lineTo(21.5, 11.2);
      ctx.moveTo(12, 6);
      ctx.lineTo(12, 19.5);
      ctx.stroke();
      break;
    }
    case 'mapPin': {
      ctx.beginPath();
      ctx.moveTo(12, 22);
      ctx.quadraticCurveTo(4.2, 14.5, 4.2, 9.5);
      ctx.arc(12, 9.5, 7.8, Math.PI, 0);
      ctx.quadraticCurveTo(19.8, 14.5, 12, 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(12, 9.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'shieldCheck': {
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(20.5, 5.4);
      ctx.lineTo(20.5, 12);
      ctx.quadraticCurveTo(20.5, 18.2, 12, 22);
      ctx.quadraticCurveTo(3.5, 18.2, 3.5, 12);
      ctx.lineTo(3.5, 5.4);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8.2, 12.2);
      ctx.lineTo(11, 15);
      ctx.lineTo(16.2, 9.4);
      ctx.stroke();
      break;
    }
    case 'handshake': {
      ctx.beginPath();
      ctx.moveTo(2, 11);
      ctx.lineTo(7, 7);
      ctx.lineTo(12, 10.2);
      ctx.lineTo(17, 7);
      ctx.lineTo(22, 11);
      ctx.moveTo(5.2, 13.8);
      ctx.lineTo(11.2, 18.2);
      ctx.lineTo(19, 13.8);
      ctx.stroke();
      break;
    }
    case 'palette':
    case 'tag':
    default: {
      traceRoundedRect(ctx, 3, 5, 18, 14, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(8.5, 12, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

function drawWhatsappBubbleIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(4, r * 0.17);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0.35, Math.PI * 1.85);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - r * 0.72, cy + r * 0.56);
  ctx.lineTo(cx - r * 1.04, cy + r * 1.04);
  ctx.lineTo(cx - r * 0.32, cy + r * 0.88);
  ctx.stroke();

  ctx.lineWidth = Math.max(4, r * 0.22);
  ctx.beginPath();
  ctx.arc(cx + r * 0.2, cy - r * 0.2, r * 0.5, Math.PI * 0.55, Math.PI * 1.05);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - r * 0.27, cy - r * 0.29, r * 0.15, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.27, cy + r * 0.26, r * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the signature reference Navy Header Band with official 3D logo,
 * "CAMINHÕES À VENDA / www.caminhoesavenda.com | O maior marketplace de caminhões do Brasil",
 * and smooth curved atmospheric transition into the sky-white body.
 */
function drawUniversalHeader(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  W: number,
  headerH: number,
  padX: number,
  customHeaderTitle: string | undefined,
  fontStack: string,
  compact = false
): void {
  // Deep navy header base with smooth lower curved edge
  const hg = ctx.createLinearGradient(0, 0, W, headerH);
  hg.addColorStop(0, '#020b22');
  hg.addColorStop(0.5, '#071d4b');
  hg.addColorStop(1, '#020b22');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, headerH - 18);
  ctx.bezierCurveTo(W * 0.72, headerH + 14, W * 0.3, headerH - 12, 0, headerH + 2);
  ctx.closePath();
  ctx.fillStyle = hg;
  ctx.fill();

  // Subtle electric-blue diagonal flare inside header
  ctx.clip();
  drawRadialGlow(ctx, W * 0.16, headerH * 0.35, W * 0.28, 'rgba(37, 99, 235, 0.42)', 'rgba(3, 14, 38, 0)');
  drawRadialGlow(ctx, W * 0.82, headerH * 0.25, W * 0.26, 'rgba(56, 189, 248, 0.24)', 'rgba(3, 14, 38, 0)');
  ctx.restore();

  // Soft white-sky glow rim along header curve
  ctx.beginPath();
  ctx.moveTo(0, headerH + 2);
  ctx.bezierCurveTo(W * 0.3, headerH - 12, W * 0.72, headerH + 14, W, headerH - 18);
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Official 3D Studio Brand Logo (left)
  const logoSize = Math.round(headerH * (compact ? 0.8 : 0.84));
  const logoY = Math.round((headerH - logoSize) / 2) - 4;
  drawOfficialBrandLogoOnCanvas(ctx, logoImg, padX - 8, logoY, logoSize, logoSize);

  const rawHeader = (customHeaderTitle || '').trim();
  const isDefault =
    !rawHeader ||
    rawHeader.toLowerCase() === 'ficha técnica do veículo' ||
    rawHeader.toLowerCase() === 'caminhões à venda' ||
    rawHeader.toLowerCase() === 'caminhões em oferta';

  let line1 = 'CAMINHÕES';
  let line2 = 'À VENDA';
  if (!isDefault) {
    const up = sanitizePdfText(rawHeader).toLocaleUpperCase('pt-BR');
    const words = up.split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      line1 = up;
      line2 = 'À VENDA';
    } else {
      const mid = Math.ceil(words.length / 2);
      line1 = words.slice(0, mid).join(' ');
      line2 = words.slice(mid).join(' ');
    }
  }

  const textX = padX + logoSize + (compact ? 6 : 12);
  const titleSize = compact ? 44 : 56;
  const subSize = compact ? 18 : 22;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 900 ${titleSize}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clipTextSingleLine(ctx, line1, W * 0.42), textX, headerH * 0.28);

  ctx.fillStyle = '#facc15';
  ctx.fillText(clipTextSingleLine(ctx, line2, W * 0.42), textX, headerH * 0.57);

  ctx.font = `italic 700 ${subSize}px ${fontStack}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('www.caminhoesavenda.com', textX, headerH * 0.82);

  // Clean vertical white divider + Right tagline (hidden only on very narrow if crowded, shown cleanly on all standard sizes)
  const divX = Math.round(W * 0.62);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(divX + 6, headerH * 0.16);
  ctx.lineTo(divX - 4, headerH * 0.8);
  ctx.stroke();

  const tagCenterX = divX + (W - padX - divX) / 2 + 4;
  ctx.textAlign = 'center';
  ctx.font = `italic 800 ${compact ? 22 : 28}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('O maior marketplace', tagCenterX, headerH * 0.34);
  ctx.fillText('de caminhões do Brasil', tagCenterX, headerH * 0.57);

  // Sweeping golden brushstroke swoosh below tagline
  const swooshY = headerH * 0.74;
  const sg = ctx.createLinearGradient(divX + 36, swooshY, W - padX - 10, swooshY);
  sg.addColorStop(0, '#f59e0b');
  sg.addColorStop(0.5, '#fde047');
  sg.addColorStop(1, 'rgba(250, 204, 21, 0.25)');
  ctx.beginPath();
  ctx.moveTo(divX + 44, swooshY + 8);
  ctx.quadraticCurveTo(tagCenterX, swooshY - 9, W - padX - 18, swooshY - 2);
  ctx.quadraticCurveTo(tagCenterX + 10, swooshY - 1, divX + 52, swooshY + 14);
  ctx.closePath();
  ctx.fillStyle = sg;
  ctx.fill();
}

/**
 * Draws the floating white "FICHA TÉCNICA" card with slanted deep-navy header tab,
 * crisp bold navy icons, subtle column/row dividers, and ZERO underlines under words.
 */
function drawUniversalSpecCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  specs: TruckDatasheetModel['universalSpecItems'],
  cols: number,
  rows: number,
  fontStack: string,
  scaleFactor = 1
): void {
  const tabH = Math.round(52 * scaleFactor);
  const tabW = Math.min(w * 0.45, Math.round(375 * scaleFactor));
  const cardY = y + tabH - Math.round(6 * scaleFactor);
  const cardH = h - tabH + Math.round(6 * scaleFactor);

  // Top-left slanted deep-navy "FICHA TÉCNICA" tab
  const tg = ctx.createLinearGradient(x, y, x + tabW, y + tabH);
  tg.addColorStop(0, '#051d4d');
  tg.addColorStop(0.65, '#0c3582');
  tg.addColorStop(1, '#082763');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + 22, y);
  ctx.lineTo(x + tabW - 20, y);
  ctx.quadraticCurveTo(x + tabW - 6, y, x + tabW - 2, y + 14);
  ctx.lineTo(x + tabW + 14, y + tabH + 8);
  ctx.lineTo(x, y + tabH + 8);
  ctx.lineTo(x, y + 22);
  ctx.quadraticCurveTo(x, y, x + 22, y);
  ctx.closePath();
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.restore();

  // Crisp white gear icon + "FICHA TÉCNICA" inside tab
  const cogSize = Math.round(32 * scaleFactor);
  drawBoldNavyIcon(ctx, 'cog', x + Math.round(20 * scaleFactor), y + (tabH - cogSize) / 2 - 2, cogSize, '#ffffff');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 900 ${Math.round(28 * scaleFactor)}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('FICHA TÉCNICA', x + Math.round(64 * scaleFactor), y + tabH * 0.48);

  // Elevated pure-white rounded card
  ctx.save();
  ctx.shadowColor = 'rgba(10, 32, 76, 0.16)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  traceRoundedRect(ctx, x, cardY, w, cardH, Math.round(24 * scaleFactor));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
  ctx.fill();
  ctx.restore();

  traceRoundedRect(ctx, x, cardY, w, cardH, Math.round(24 * scaleFactor));
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Column & Row layout (column-major for 3x3 to match the reference visual flow, row-major for 2-col mobile)
  const padX = Math.round(24 * scaleFactor);
  const padY = Math.round(16 * scaleFactor);
  const innerW = w - padX * 2;
  const innerH = cardH - padY * 2;
  const colW = innerW / cols;
  const rowH = innerH / rows;

  // Vertical hairline dividers between columns
  ctx.strokeStyle = 'rgba(15, 35, 75, 0.14)';
  ctx.lineWidth = 1.6;
  for (let c = 1; c < cols; c++) {
    const dx = x + padX + c * colW;
    ctx.beginPath();
    ctx.moveTo(dx, cardY + padY + 6);
    ctx.lineTo(dx, cardY + cardH - padY - 6);
    ctx.stroke();
  }

  // Subtle horizontal hairlines between rows (inside each column, NEVER under individual words!)
  ctx.strokeStyle = 'rgba(15, 35, 75, 0.08)';
  ctx.lineWidth = 1.2;
  for (let r = 1; r < rows; r++) {
    const dy = cardY + padY + r * rowH;
    for (let c = 0; c < cols; c++) {
      const cx0 = x + padX + c * colW + 10;
      const cx1 = x + padX + (c + 1) * colW - 10;
      ctx.beginPath();
      ctx.moveTo(cx0, dy);
      ctx.lineTo(cx1, dy);
      ctx.stroke();
    }
  }

  const maxItems = cols * rows;
  const list = specs.slice(0, maxItems);
  const iconSize = Math.round(46 * scaleFactor);
  const labelFont = Math.round(18 * scaleFactor);
  const valueFont = Math.round(23 * scaleFactor);

  list.forEach((item, idx) => {
    const col = cols === 3 && rows === 3 ? Math.floor(idx / rows) : idx % cols;
    const row = cols === 3 && rows === 3 ? idx % rows : Math.floor(idx / cols);

    const cellX = x + padX + col * colW + Math.round(14 * scaleFactor);
    const cellY = cardY + padY + row * rowH;

    drawBoldNavyIcon(
      ctx,
      item.icon,
      cellX,
      cellY + (rowH - iconSize) / 2,
      iconSize,
      '#07255a'
    );

    const tx = cellX + iconSize + Math.round(16 * scaleFactor);
    const maxW = x + padX + (col + 1) * colW - tx - Math.round(10 * scaleFactor);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    ctx.font = `600 ${labelFont}px ${fontStack}`;
    ctx.fillStyle = '#334155';
    ctx.fillText(
      clipTextSingleLine(ctx, sanitizePdfText(item.label), maxW),
      tx,
      cellY + rowH * 0.34
    );

    ctx.font = `800 ${valueFont}px ${fontStack}`;
    ctx.fillStyle = '#040f26';
    ctx.fillText(
      clipTextSingleLine(ctx, sanitizePdfText(item.value), maxW),
      tx,
      cellY + rowH * 0.68
    );
  });
}

/**
 * Draws the side-by-side slanted Deep Navy Price Card + Vibrant Green WhatsApp Card
 * (or cleanly stacked full-width on 9:16 mobile vertical).
 */
function drawDualCtaBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  includePrice: boolean,
  priceText: string,
  phoneText: string,
  waSubtitle: string,
  waQrImg: HTMLImageElement | null,
  fontStack: string,
  stacked = false
): void {
  if (stacked) {
    const gap = 16;
    const eachH = (h - gap) / 2;

    // Top: Deep Navy Price Card
    ctx.save();
    ctx.shadowColor = 'rgba(4, 18, 48, 0.25)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    const ng = ctx.createLinearGradient(x, y, x + w, y + eachH);
    ng.addColorStop(0, '#041436');
    ng.addColorStop(0.5, '#0c3682');
    ng.addColorStop(1, '#041436');
    traceRoundedRect(ctx, x, y, w, eachH, 22);
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `italic 700 22px ${fontStack}`;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(
      includePrice ? 'VALOR DO INVESTIMENTO' : 'CONDIÇÃO COMERCIAL',
      x + w / 2,
      y + eachH * 0.28
    );

    const displayPrice = includePrice ? priceText : 'Consulte valor';
    let pSize = displayPrice.length > 14 ? 50 : 58;
    ctx.font = `italic 900 ${pSize}px ${fontStack}`;
    while (pSize > 34 && ctx.measureText(displayPrice).width > w - 60) {
      pSize -= 2;
      ctx.font = `italic 900 ${pSize}px ${fontStack}`;
    }
    const goldG = ctx.createLinearGradient(x, y + eachH * 0.4, x, y + eachH * 0.9);
    goldG.addColorStop(0, '#fef08a');
    goldG.addColorStop(0.55, '#facc15');
    goldG.addColorStop(1, '#eab308');
    ctx.fillStyle = goldG;
    ctx.fillText(displayPrice, x + w / 2, y + eachH * 0.68);

    // Bottom: Vibrant Green WhatsApp Card
    const gy = y + eachH + gap;
    const qrGap = 14;
    const qrSize = waQrImg ? eachH : 0;
    const greenW = waQrImg ? w - qrSize - qrGap : w;

    ctx.save();
    ctx.shadowColor = 'rgba(22, 163, 74, 0.32)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    const gg = ctx.createLinearGradient(x, gy, x, gy + eachH);
    gg.addColorStop(0, '#27d968');
    gg.addColorStop(0.55, '#19b252');
    gg.addColorStop(1, '#11863d');
    traceRoundedRect(ctx, x, gy, greenW, eachH, 22);
    ctx.fillStyle = gg;
    ctx.fill();
    ctx.restore();

    const iconR = Math.round(eachH * 0.27);
    const iconCx = x + Math.round(eachH * 0.52);
    const iconCy = gy + eachH / 2;
    drawWhatsappBubbleIcon(ctx, iconCx, iconCy, iconR);

    const tx = iconCx + iconR + 24;
    const maxW = x + greenW - tx - 24;
    ctx.textAlign = 'left';
    ctx.font = `italic 800 20px ${fontStack}`;
    ctx.fillStyle = '#f0fdf4';
    ctx.fillText('FALE COM A GENTE', tx, gy + eachH * 0.24);

    let phSize = waQrImg ? 44 : 52;
    ctx.font = `italic 900 ${phSize}px ${fontStack}`;
    while (phSize > 28 && ctx.measureText(phoneText).width > maxW) {
      phSize -= 2;
      ctx.font = `italic 900 ${phSize}px ${fontStack}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(phoneText, tx, gy + eachH * 0.56);

    ctx.font = `italic 700 19px ${fontStack}`;
    ctx.fillStyle = '#dcfce7';
    ctx.fillText(clipTextSingleLine(ctx, waSubtitle, maxW), tx, gy + eachH * 0.84);

    if (waQrImg) {
      const qx = x + greenW + qrGap;
      traceRoundedRect(ctx, qx, gy, qrSize, qrSize, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.drawImage(waQrImg, qx + 8, gy + 8, qrSize - 16, qrSize - 16);
    }
    return;
  }

  // Side-by-side slanted cards matching the exact reference silhouette!
  const slant = 28;
  const gap = 16;
  const leftW = Math.round(w * 0.485);
  const rightX = x + leftW + gap;
  const rightW = w - leftW - gap;

  const traceLeftSlanted = () => {
    const r = 20;
    ctx.beginPath();
    ctx.moveTo(x + r + slant * 0.45, y);
    ctx.lineTo(x + leftW + slant * 0.5, y);
    ctx.quadraticCurveTo(x + leftW + slant * 0.5 + 10, y, x + leftW + slant * 0.5 + 6, y + 14);
    ctx.lineTo(x + leftW - slant * 0.5, y + h - 12);
    ctx.quadraticCurveTo(x + leftW - slant * 0.5 - 4, y + h, x + leftW - slant * 0.5 - 18, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x + 4, y + h - r);
    ctx.lineTo(x + slant * 0.45 + 2, y + r);
    ctx.quadraticCurveTo(x + slant * 0.45 + 6, y, x + r + slant * 0.45, y);
    ctx.closePath();
  };

  const traceRightSlanted = () => {
    const r = 20;
    ctx.beginPath();
    ctx.moveTo(rightX + slant * 0.5 + 14, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w - 2, y + r);
    ctx.lineTo(x + w - slant * 0.35, y + h - r);
    ctx.quadraticCurveTo(x + w - slant * 0.35 - 4, y + h, x + w - slant * 0.35 - r, y + h);
    ctx.lineTo(rightX - slant * 0.5 + 10, y + h);
    ctx.quadraticCurveTo(rightX - slant * 0.5 - 4, y + h, rightX - slant * 0.5, y + h - 14);
    ctx.lineTo(rightX + slant * 0.5, y + 14);
    ctx.quadraticCurveTo(rightX + slant * 0.5 + 3, y, rightX + slant * 0.5 + 14, y);
    ctx.closePath();
  };

  // Left: Slanted Navy Price Card
  ctx.save();
  ctx.shadowColor = 'rgba(4, 18, 48, 0.28)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  traceLeftSlanted();
  const ng = ctx.createLinearGradient(x, y, x + leftW, y + h);
  ng.addColorStop(0, '#041538');
  ng.addColorStop(0.55, '#0c3582');
  ng.addColorStop(1, '#041436');
  ctx.fillStyle = ng;
  ctx.fill();
  ctx.restore();

  traceLeftSlanted();
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const priceCx = x + leftW / 2 + 4;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 800 ${Math.round(h * 0.16)}px ${fontStack}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(
    includePrice ? 'VALOR DO INVESTIMENTO' : 'CONDIÇÃO COMERCIAL',
    priceCx,
    y + h * 0.25
  );

  const displayPrice = includePrice ? priceText : 'Consulte valor';
  let pFont = Math.round(h * 0.42);
  ctx.font = `italic 900 ${pFont}px ${fontStack}`;
  while (pFont > 26 && ctx.measureText(displayPrice).width > leftW - 44) {
    pFont -= 2;
    ctx.font = `italic 900 ${pFont}px ${fontStack}`;
  }
  const goldGrad = ctx.createLinearGradient(x, y + h * 0.38, x, y + h * 0.88);
  goldGrad.addColorStop(0, '#fef08a');
  goldGrad.addColorStop(0.5, '#facc15');
  goldGrad.addColorStop(1, '#eab308');
  ctx.fillStyle = goldGrad;
  ctx.fillText(displayPrice, priceCx, y + h * 0.65);

  // Right: Slanted Vibrant Green WhatsApp Card
  ctx.save();
  ctx.shadowColor = 'rgba(21, 128, 61, 0.34)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  traceRightSlanted();
  const gg = ctx.createLinearGradient(rightX, y, rightX, y + h);
  gg.addColorStop(0, '#27d968');
  gg.addColorStop(0.55, '#19b252');
  gg.addColorStop(1, '#10803a');
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.restore();

  traceRightSlanted();
  ctx.strokeStyle = 'rgba(187, 247, 208, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const waR = Math.round(h * 0.27);
  const waCx = rightX + Math.round(h * 0.48);
  const waCy = y + h * 0.52;
  drawWhatsappBubbleIcon(ctx, waCx, waCy, waR);

  const qrSize = waQrImg ? Math.round(h * 0.78) : 0;
  const tx = waCx + waR + 20;
  const rightLimit = waQrImg ? x + w - qrSize - 32 : x + w - 26;
  const maxW = Math.max(120, rightLimit - tx);

  ctx.textAlign = 'left';
  ctx.font = `italic 800 ${Math.round(h * 0.16)}px ${fontStack}`;
  ctx.fillStyle = '#f0fdf4';
  ctx.fillText('FALE COM A GENTE', tx, y + h * 0.23);

  let phFont = Math.round(h * (waQrImg ? 0.29 : 0.35));
  ctx.font = `italic 900 ${phFont}px ${fontStack}`;
  while (phFont > 22 && ctx.measureText(phoneText).width > maxW) {
    phFont -= 2;
    ctx.font = `italic 900 ${phFont}px ${fontStack}`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(phoneText, tx, y + h * 0.56);

  ctx.font = `italic 700 ${Math.round(h * 0.135)}px ${fontStack}`;
  ctx.fillStyle = '#dcfce7';
  ctx.fillText(clipTextSingleLine(ctx, waSubtitle, maxW), tx, y + h * 0.84);

  if (waQrImg) {
    const qx = x + w - qrSize - 20;
    const qy = y + (h - qrSize) / 2;
    traceRoundedRect(ctx, qx, qy, qrSize, qrSize, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.drawImage(waQrImg, qx + 6, qy + 6, qrSize - 12, qrSize - 12);
  }
}

/**
 * Draws the full-width Navy Trust Strip + Signature Golden-Yellow & Navy Split Bottom Footer.
 */
function drawUniversalFooter(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  trustH: number,
  goldH: number,
  fontStack: string
): void {
  const trustY = H - goldH - trustH;

  // 1. Deep Navy Trust Strip
  const tg = ctx.createLinearGradient(0, trustY, W, trustY);
  tg.addColorStop(0, '#020c24');
  tg.addColorStop(0.5, '#072052');
  tg.addColorStop(1, '#020c24');
  ctx.fillStyle = tg;
  ctx.fillRect(0, trustY, W, trustH);

  const trustItems: Array<{ icon: DatasheetIconName; label: string }> = [
    { icon: 'shieldCheck', label: 'Compra Segura' },
    { icon: 'handshake', label: 'Negociação Facilitada' },
    { icon: 'mapPin', label: 'Atendimento em Todo o Brasil' },
  ];

  const colW = (W - 60) / 3;
  const midY = trustY + trustH / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const trustFont = Math.round(trustH * 0.34);
  ctx.font = `700 ${trustFont}px ${fontStack}`;

  trustItems.forEach((item, idx) => {
    const startX = 30 + idx * colW;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startX, trustY + trustH * 0.24);
      ctx.lineTo(startX, trustY + trustH * 0.76);
      ctx.stroke();
    }
    const iconSize = Math.round(trustH * 0.48);
    const labelW = ctx.measureText(item.label).width;
    const totalGroupW = iconSize + 12 + labelW;
    const gx = startX + Math.max(12, (colW - totalGroupW) / 2);
    drawBoldNavyIcon(ctx, item.icon, gx, midY - iconSize / 2, iconSize, '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(item.label, gx + iconSize + 12, midY + 1);
  });

  // 2. Signature Golden-Yellow + Curved Navy Split Bottom Bar
  const fy = H - goldH;
  const goldBg = ctx.createLinearGradient(0, fy, W * 0.75, H);
  goldBg.addColorStop(0, '#fde047');
  goldBg.addColorStop(0.55, '#facc15');
  goldBg.addColorStop(1, '#f59e0b');
  ctx.fillStyle = goldBg;
  ctx.fillRect(0, fy, W, goldH);

  // Curved Midnight Navy Wedge on bottom-right
  const wedgeStart = Math.round(W * 0.65);
  const navyWedge = ctx.createLinearGradient(wedgeStart, fy, W, H);
  navyWedge.addColorStop(0, '#04163b');
  navyWedge.addColorStop(1, '#020b20');
  ctx.beginPath();
  ctx.moveTo(wedgeStart + 44, fy);
  ctx.quadraticCurveTo(wedgeStart + 10, fy + goldH * 0.18, wedgeStart - 16, H);
  ctx.lineTo(W, H);
  ctx.lineTo(W, fy);
  ctx.closePath();
  ctx.fillStyle = navyWedge;
  ctx.fill();

  // Left: "— www.caminhoesavenda.com —" in bold dark navy
  const domainText = 'www.caminhoesavenda.com';
  const domainCx = Math.round((wedgeStart - 8) / 2);
  const domainCy = fy + goldH / 2 + 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(goldH * 0.42)}px ${fontStack}`;
  const dw = ctx.measureText(domainText).width;
  ctx.fillStyle = '#04122d';
  ctx.fillText(domainText, domainCx, domainCy);

  // Flanking sleek dark horizontal dashes
  ctx.strokeStyle = '#04122d';
  ctx.lineWidth = Math.max(3.5, Math.round(goldH * 0.055));
  ctx.lineCap = 'round';
  const dashGap = 18;
  const leftDashEnd = domainCx - dw / 2 - dashGap;
  if (leftDashEnd > 34) {
    ctx.beginPath();
    ctx.moveTo(26, domainCy);
    ctx.lineTo(leftDashEnd, domainCy);
    ctx.stroke();
  }
  const rightDashStart = domainCx + dw / 2 + dashGap;
  if (rightDashStart < wedgeStart - 34) {
    ctx.beginPath();
    ctx.moveTo(rightDashStart, domainCy);
    ctx.lineTo(wedgeStart - 22, domainCy);
    ctx.stroke();
  }

  // Right navy wedge: "Seu próximo caminhão / está aqui!"
  const rightCx = wedgeStart + (W - wedgeStart) / 2 + 12;
  ctx.textAlign = 'center';
  ctx.font = `italic 800 ${Math.round(goldH * 0.28)}px ${fontStack}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Seu próximo caminhão', rightCx, fy + goldH * 0.35);
  ctx.fillText('está aqui!', rightCx, fy + goldH * 0.69);
}

/**
 * Renders the Universal Visual Announcement Poster ("Anúncio Visual Universal")
 * faithfully following the user's light-sky reference design while adapting cleanly
 * to ANY heavy vehicle brand, configuration, photo count, and aspect ratio
 * (A4 HD, Feed 4:5, Status 9:16, Quadrado 1:1).
 */
export async function renderUniversalAdCanvas(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions,
  sizeId: DatasheetImageSizeId,
  resolutionId: DatasheetImageResolutionId = 'hd',
  customScaleOverride?: number
): Promise<{ canvas: HTMLCanvasElement; model: TruckDatasheetModel; width: number; height: number }> {
  const model = buildTruckDatasheetModel(truck, siteSettings, {
    ...options,
    layoutStyle: 'vitrine',
  });
  const priceSummary = formatDatasheetPriceSummary(truck);
  const includePrice = options.includePrice !== false;
  const includeGallery = options.includeGallery !== false;
  const includeWhatsappQr = options.includeWhatsappQr === true && Boolean(model.whatsappContactUrl);
  const fontStack = resolvePosterFontStack(model.typography.fontFamily);

  const preset = getDatasheetImageSizePreset(sizeId);
  const resScale = customScaleOverride ?? (DATASHEET_IMAGE_RESOLUTIONS[resolutionId]?.scale ?? 1);
  const W = preset.width;
  const H = preset.height;
  const outW = Math.max(180, Math.round(W * resScale));
  const outH = Math.max(180, Math.round(H * resScale));
  const isFastPreview = typeof customScaleOverride === 'number' && customScaleOverride < 0.7;

  const candidateUrls = includeGallery
    ? [...(model.primaryPhoto ? [model.primaryPhoto] : []), ...model.galleryPhotos].slice(0, 4)
    : model.primaryPhoto
      ? [model.primaryPhoto]
      : [];

  const [logoImg, waQrDataUrl, loadedPhotos] = await Promise.all([
    loadOfficialBrandLogoImage(),
    includeWhatsappQr && model.whatsappContactUrl
      ? generateTruckQrCodeDataUrl(model.whatsappContactUrl, isFastPreview ? 180 : 320)
      : Promise.resolve(null),
    Promise.all(candidateUrls.map((u) => loadRawPhotoImage(u))),
  ]);

  const waQrImg = waQrDataUrl ? await loadRawPhotoImage(waQrDataUrl) : null;
  const validPhotos = loadedPhotos.filter((img): img is HTMLImageElement => Boolean(img));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('Não foi possível inicializar o motor visual no navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(resScale, resScale);

  // 1. Luminous Airy Sky-White Atmospheric Backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#dbeafe');
  bg.addColorStop(0.18, '#f0f7ff');
  bg.addColorStop(0.52, '#ffffff');
  bg.addColorStop(0.82, '#e0eeff');
  bg.addColorStop(1, '#cfe3fd');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  drawRadialGlow(ctx, W * 0.14, H * 0.34, W * 0.45, 'rgba(147, 197, 253, 0.35)', 'rgba(255,255,255,0)');
  drawRadialGlow(ctx, W * 0.88, H * 0.64, W * 0.45, 'rgba(147, 197, 253, 0.32)', 'rgba(255,255,255,0)');
  drawRadialGlow(ctx, W * 0.5, H * 0.2, W * 0.55, 'rgba(255, 255, 255, 0.72)', 'rgba(255,255,255,0)');

  const smartTitle = buildSmartVehicleTitleParts({
    marca: truck.marca,
    modelo: truck.modelo,
    titulo: model.vehicleTitle,
    tracao: truck.tracao,
    ano_fabricacao: truck.ano_fabricacao,
    ano_modelo: truck.ano_modelo,
  });
  const cleanModelHeadline = sanitizePdfText(smartTitle.modelTitle);
  const yearLabel = sanitizePdfText(smartTitle.yearLabel);

  const defaultHeroTop =
    model.statusLabel === 'VENDIDO'
      ? 'Veículo vendido'
      : model.statusLabel === 'RESERVADO'
        ? 'Veículo reservado'
        : 'Excelente estado';
  const defaultHeroBottom =
    model.statusLabel === 'VENDIDO'
      ? 'Consulte opções similares'
      : model.statusLabel === 'RESERVADO'
        ? 'Consulte disponibilidade'
        : 'Pronto para trabalhar!';

  const heroTopText = sanitizePdfText(options.customHeroHighlightTop?.trim() || defaultHeroTop);
  const heroBottomText = sanitizePdfText(
    options.customHeroHighlightBottom?.trim() || defaultHeroBottom
  );

  const phoneText = sanitizePdfText(model.sellerDisplayPhone);
  const hasSellerName =
    Boolean(model.sellerDisplayName) && model.sellerDisplayName !== 'Anunciante Independente';
  const waSubtitle = hasSellerName
    ? `${sanitizePdfText(model.sellerDisplayName)} · Atendimento Rápido`
    : 'WhatsApp · Atendimento Rápido';
  const priceText = sanitizePdfText(priceSummary.priceText);

  const drawTitleRow = (centerY: number, padX: number, fontSizeBase: number) => {
    const maxTotalW = W - padX * 2;
    const isWideOvalBrand = smartTitle.brandKey === 'ford' || smartTitle.brandKey === 'hyundai';
    const badgeR = Math.round(fontSizeBase * 0.86);
    const badgeHalfW = isWideOvalBrand ? Math.round(badgeR * 1.12) : badgeR;
    const badgeGap = 20;
    const sepText = yearLabel ? '  |  ' : '';

    let fSize = fontSizeBase;
    ctx.font = `900 ${fSize}px ${fontStack}`;
    let yearW = 0;
    let sepW = 0;
    if (yearLabel) {
      ctx.font = `400 ${fSize}px ${fontStack}`;
      sepW = ctx.measureText(sepText).width;
      ctx.font = `800 ${fSize}px ${fontStack}`;
      yearW = ctx.measureText(yearLabel).width;
    }
    ctx.font = `900 ${fSize}px ${fontStack}`;
    let fullW = badgeHalfW * 2 + badgeGap + ctx.measureText(cleanModelHeadline).width + sepW + yearW;

    while (fSize > 22 && fullW > maxTotalW) {
      fSize -= 2;
      if (yearLabel) {
        ctx.font = `400 ${fSize}px ${fontStack}`;
        sepW = ctx.measureText(sepText).width;
        ctx.font = `800 ${fSize}px ${fontStack}`;
        yearW = ctx.measureText(yearLabel).width;
      }
      ctx.font = `900 ${fSize}px ${fontStack}`;
      fullW = badgeHalfW * 2 + badgeGap + ctx.measureText(cleanModelHeadline).width + sepW + yearW;
    }

    const startX = Math.max(padX, (W - fullW) / 2);
    const badgeCx = startX + badgeHalfW;
    drawTruckBrandEmblemBadge(
      ctx,
      badgeCx,
      centerY,
      badgeR,
      smartTitle.brandKey,
      truck.marca || '',
      'light'
    );

    const tx = startX + badgeHalfW * 2 + badgeGap;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${fSize}px ${fontStack}`;
    ctx.fillStyle = '#051430';
    const titleAvail = maxTotalW - badgeHalfW * 2 - badgeGap - sepW - yearW;
    const drawnTitle = clipTextSingleLine(ctx, cleanModelHeadline, Math.max(140, titleAvail));
    ctx.fillText(drawnTitle, tx, centerY + 1);

    if (yearLabel) {
      const afterTitleX = tx + ctx.measureText(drawnTitle).width;
      ctx.fillStyle = '#64748b';
      ctx.font = `400 ${fSize}px ${fontStack}`;
      ctx.fillText(sepText, afterTitleX, centerY);

      ctx.fillStyle = '#072154';
      ctx.font = `800 ${fSize}px ${fontStack}`;
      ctx.fillText(yearLabel, afterTitleX + sepW, centerY + 1);
    }
  };

  // ============================================================================
  // LAYOUT A: A4 PORTRAIT HD (1240 x 1754) — EXACT REFERENCE ARCHITECTURE
  // ============================================================================
  if (sizeId === 'a4_portrait') {
    const padX = 34;
    const contentW = W - padX * 2;
    const headerH = 206;

    drawUniversalHeader(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, fontStack, false);

    // Title Row
    const titleY = headerH + 46;
    drawTitleRow(titleY, padX, 42);

    // 1 + 3 Asymmetric Photo Showcase
    const photoY = titleY + 46;
    const photoH = 590;
    const pGap = 16;
    if (validPhotos.length <= 1) {
      drawCleanFramedPhoto(ctx, validPhotos[0] || null, padX, photoY, contentW, photoH, 22, 5);
      drawHeroHighlightRibbon(ctx, padX, photoY, contentW, photoH, 22, 5, heroTopText, heroBottomText, fontStack);
    } else {
      const sidePhotos = validPhotos.slice(1, 4);
      const heroW = Math.round(contentW * (sidePhotos.length <= 2 ? 0.675 : 0.715));
      const sideX = padX + heroW + pGap;
      const sideW = contentW - heroW - pGap;

      drawCleanFramedPhoto(ctx, validPhotos[0], padX, photoY, heroW, photoH, 22, 5);
      drawHeroHighlightRibbon(ctx, padX, photoY, heroW, photoH, 22, 5, heroTopText, heroBottomText, fontStack);

      const subH = (photoH - pGap * (sidePhotos.length - 1)) / sidePhotos.length;
      sidePhotos.forEach((img, idx) => {
        drawCleanFramedPhoto(
          ctx,
          img,
          sideX,
          photoY + idx * (subH + pGap),
          sideW,
          subH,
          16,
          4
        );
      });
    }

    // Floating White "FICHA TÉCNICA" Card (3x3 Universal Adaptive Specs)
    const specY = photoY + photoH + 22;
    const specH = 384;
    drawUniversalSpecCard(ctx, padX, specY, contentW, specH, model.universalSpecItems, 3, 3, fontStack, 1.0);

    // Dual Slanted CTA Row (Price + WhatsApp)
    const trustH = 74;
    const goldH = 116;
    const ctaY = specY + specH + 24;
    const ctaH = H - trustH - goldH - ctaY - 22;
    drawDualCtaBand(
      ctx,
      padX,
      ctaY,
      contentW,
      Math.max(142, ctaH),
      includePrice,
      priceText,
      phoneText,
      waSubtitle,
      waQrImg,
      fontStack,
      false
    );

    drawUniversalFooter(ctx, W, H, trustH, goldH, fontStack);
  }
  // ============================================================================
  // LAYOUT B: FEED VERTICAL MOBILE (4:5 — 1080 x 1350)
  // ============================================================================
  else if (sizeId === 'feed_4_5') {
    const padX = 28;
    const contentW = W - padX * 2;
    const headerH = 162;

    drawUniversalHeader(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, fontStack, true);

    const titleY = headerH + 36;
    drawTitleRow(titleY, padX, 34);

    // 1 + 2/3 Asymmetric Photo Showcase
    const photoY = titleY + 36;
    const photoH = 440;
    const pGap = 12;
    if (validPhotos.length <= 1) {
      drawCleanFramedPhoto(ctx, validPhotos[0] || null, padX, photoY, contentW, photoH, 20, 4);
      drawHeroHighlightRibbon(ctx, padX, photoY, contentW, photoH, 20, 4, heroTopText, heroBottomText, fontStack);
    } else {
      const sidePhotos = validPhotos.slice(1, 4);
      const heroW = Math.round(contentW * (sidePhotos.length <= 2 ? 0.675 : 0.715));
      const sideX = padX + heroW + pGap;
      const sideW = contentW - heroW - pGap;
      drawCleanFramedPhoto(ctx, validPhotos[0], padX, photoY, heroW, photoH, 20, 4);
      drawHeroHighlightRibbon(ctx, padX, photoY, heroW, photoH, 20, 4, heroTopText, heroBottomText, fontStack);

      const subH = (photoH - pGap * (sidePhotos.length - 1)) / sidePhotos.length;
      sidePhotos.forEach((img, idx) => {
        drawCleanFramedPhoto(ctx, img, sideX, photoY + idx * (subH + pGap), sideW, subH, 14, 3.5);
      });
    }

    // Floating White 3x3 Ficha Técnica Card
    const specY = photoY + photoH + 16;
    const specH = 304;
    drawUniversalSpecCard(ctx, padX, specY, contentW, specH, model.universalSpecItems, 3, 3, fontStack, 0.84);

    // Dual Slanted CTA Band
    const trustH = 58;
    const goldH = 92;
    const ctaY = specY + specH + 16;
    const ctaH = Math.max(118, H - trustH - goldH - ctaY - 16);
    drawDualCtaBand(ctx, padX, ctaY, contentW, ctaH, includePrice, priceText, phoneText, waSubtitle, waQrImg, fontStack, false);

    drawUniversalFooter(ctx, W, H, trustH, goldH, fontStack);
  }
  // ============================================================================
  // LAYOUT C: STORIES / STATUS MOBILE (9:16 — 1080 x 1920)
  // ============================================================================
  else if (sizeId === 'stories_9_16') {
    const padX = 32;
    const contentW = W - padX * 2;
    const headerH = 174;

    drawUniversalHeader(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, fontStack, true);

    const titleY = headerH + 40;
    drawTitleRow(titleY, padX, 34);

    // Big Full-Width Hero + 2 or 3 Horizontal Thumbnails Below
    const thumbs = validPhotos.length > 1 ? validPhotos.slice(1, 4) : [];
    const hasThumbs = thumbs.length > 0;
    const isThreePhotoPreset = thumbs.length === 2;
    const heroY = titleY + 38;
    const heroH = hasThumbs ? (isThreePhotoPreset ? 500 : 520) : 680;
    drawCleanFramedPhoto(ctx, validPhotos[0] || null, padX, heroY, contentW, heroH, 22, 5);
    drawHeroHighlightRibbon(ctx, padX, heroY, contentW, heroH, 22, 5, heroTopText, heroBottomText, fontStack);

    let cursorY = heroY + heroH + 16;
    if (hasThumbs) {
      const tGap = 14;
      const tW = (contentW - tGap * (thumbs.length - 1)) / thumbs.length;
      const tH = isThreePhotoPreset ? 204 : 166;
      thumbs.forEach((img, idx) => {
        drawCleanFramedPhoto(ctx, img, padX + idx * (tW + tGap), cursorY, tW, tH, 16, 4);
      });
      cursorY += tH + 22;
    } else {
      cursorY += 12;
    }

    // Floating White 2x4 Ficha Técnica Card (big legible mobile specs!)
    const specH = 440;
    drawUniversalSpecCard(ctx, padX, cursorY, contentW, specH, model.universalSpecItems, 2, 4, fontStack, 0.96);

    // Stacked Full-Width Navy Price + Green WhatsApp CTAs
    const trustH = 66;
    const goldH = 104;
    const ctaY = cursorY + specH + 22;
    const ctaH = Math.max(250, H - trustH - goldH - ctaY - 22);
    drawDualCtaBand(ctx, padX, ctaY, contentW, ctaH, includePrice, priceText, phoneText, waSubtitle, waQrImg, fontStack, true);

    drawUniversalFooter(ctx, W, H, trustH, goldH, fontStack);
  }
  // ============================================================================
  // LAYOUT D: QUADRADO WHATSAPP / GRUPOS (1:1 — 1080 x 1080)
  // ============================================================================
  else {
    const padX = 24;
    const contentW = W - padX * 2;
    const headerH = 114;

    drawUniversalHeader(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, fontStack, true);

    const titleY = headerH + 24;
    drawTitleRow(titleY, padX, 29);

    // Dominant Hero Photo Showcase (436px height fills the 1:1 center cleanly edge-to-edge)
    const photoY = titleY + 24;
    const photoH = 436;
    const pGap = 12;
    if (validPhotos.length <= 1) {
      drawCleanFramedPhoto(ctx, validPhotos[0] || null, padX, photoY, contentW, photoH, 20, 4);
      drawHeroHighlightRibbon(ctx, padX, photoY, contentW, photoH, 20, 4, heroTopText, heroBottomText, fontStack);
    } else {
      const sidePhotos = validPhotos.slice(1, 3);
      const heroW = Math.round(contentW * 0.65);
      const sideX = padX + heroW + pGap;
      const sideW = contentW - heroW - pGap;
      drawCleanFramedPhoto(ctx, validPhotos[0], padX, photoY, heroW, photoH, 20, 4);
      drawHeroHighlightRibbon(ctx, padX, photoY, heroW, photoH, 20, 4, heroTopText, heroBottomText, fontStack);

      const subH = (photoH - pGap * (sidePhotos.length - 1)) / sidePhotos.length;
      sidePhotos.forEach((img, idx) => {
        drawCleanFramedPhoto(ctx, img, sideX, photoY + idx * (subH + pGap), sideW, subH, 14, 3.5);
      });
    }

    // Compact 3x2 Floating White Ficha Técnica Card (6 essential specs)
    const specY = photoY + photoH + 10;
    const specH = 188;
    drawUniversalSpecCard(ctx, padX, specY, contentW, specH, model.universalSpecItems, 3, 2, fontStack, 0.74);

    // Dual Slanted CTA Band
    const trustH = 40;
    const goldH = 60;
    const ctaY = specY + specH + 10;
    const ctaH = Math.max(98, H - trustH - goldH - ctaY - 10);
    drawDualCtaBand(ctx, padX, ctaY, contentW, ctaH, includePrice, priceText, phoneText, waSubtitle, waQrImg, fontStack, false);

    drawUniversalFooter(ctx, W, H, trustH, goldH, fontStack);
  }

  return { canvas, model, width: outW, height: outH };
}

/**
 * Helper: Draws a tactile 3D Embossed Die-Cut Sticker Panel ("tela 3D estilo adesivo com relevo")
 * featuring:
 *  - Multi-layer deep ambient drop shadow
 *  - 3D physical bottom extrusion lip (relevo)
 *  - Thick crisp white/metallic die-cut sticker outline border
 *  - Rich 3D body gradient + top glossy resin dome specular sheen
 */
interface Sticker3DStyle {
  topColor: string;
  bottomColor: string;
  extrusionColor: string;
  borderColor?: string;
  innerBorderColor?: string;
  depthPx?: number;
  borderPx?: number;
  glossOpacity?: number;
}

function draw3DEmbossedStickerPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  style: Sticker3DStyle
): void {
  const depth = style.depthPx ?? 7;
  const borderPx = style.borderPx ?? 4.5;
  const borderColor = style.borderColor ?? '#ffffff';
  const innerBorderColor = style.innerBorderColor ?? 'rgba(255, 255, 255, 0.42)';
  const glossOpacity = style.glossOpacity ?? 0.24;

  ctx.save();

  // 1. Deep multi-layer ambient drop shadow + 3D extruded bottom base
  ctx.shadowColor = 'rgba(2, 6, 23, 0.68)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = depth + 7;

  traceRoundedRect(ctx, x, y + depth, w, h, radius);
  ctx.fillStyle = style.extrusionColor;
  ctx.fill();

  // Reset shadow before drawing sticker layers
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Die-cut outer rim around the 3D extrusion base so it looks like a thick physical sticker
  traceRoundedRect(ctx, x, y + depth, w, h, radius);
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.45)';
  ctx.lineWidth = borderPx + 1;
  ctx.stroke();

  // 2. Main raised sticker body gradient
  traceRoundedRect(ctx, x, y, w, h, radius);
  const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
  bodyGrad.addColorStop(0, style.topColor);
  bodyGrad.addColorStop(1, style.bottomColor);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // 3. Glossy resin dome top specular reflection
  if (glossOpacity > 0) {
    ctx.save();
    traceRoundedRect(
      ctx,
      x + borderPx * 0.6,
      y + borderPx * 0.6,
      w - borderPx * 1.2,
      Math.max(12, h * 0.52),
      Math.max(4, radius - borderPx * 0.5)
    );
    ctx.clip();
    const glossGrad = ctx.createLinearGradient(x, y, x, y + h * 0.52);
    glossGrad.addColorStop(0, `rgba(255, 255, 255, ${glossOpacity})`);
    glossGrad.addColorStop(0.65, `rgba(255, 255, 255, ${glossOpacity * 0.22})`);
    glossGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glossGrad;
    ctx.fillRect(x, y, w, h * 0.52);
    ctx.restore();
  }

  // 4. Crisp Die-Cut Sticker Outer Border
  traceRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = borderPx;
  ctx.stroke();

  // 5. Inner Embossed Bevel Highlight Rim
  const inset = borderPx * 0.78;
  if (w > inset * 2 + 8 && h > inset * 2 + 8) {
    traceRoundedRect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(4, radius - inset));
    ctx.strokeStyle = innerBorderColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws the full-bleed truck hero photo across the entire canvas (`0, 0, W, H`)
 * keeping the real daytime sky and road crisp and visible edge-to-edge (just like
 * the reference Scania 113H 1:1 poster) with optional photo enhancement presets.
 */
/**
 * Smart internal pixel analyzer that detects the truck's visual center-of-mass (subjectCenterX, subjectCenterY)
 * inside any photo so off-center trucks (e.g., cabin on the right edge) are automatically centered in the stage.
 */
function analyzeTruckSubjectCenter(img: HTMLImageElement): {
  centerX: number;
  centerY: number;
  spanX: number;
  spanY: number;
} {
  try {
    const sampleSize = 64;
    const probe = document.createElement('canvas');
    probe.width = sampleSize;
    probe.height = sampleSize;
    const pCtx = probe.getContext('2d');
    if (!pCtx) {
      return { centerX: 0.5, centerY: 0.54, spanX: 0.88, spanY: 0.72 };
    }
    pCtx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const data = pCtx.getImageData(0, 0, sampleSize, sampleSize).data;

    // Sample average top-row (sky) and bottom-row (road) colors
    let skyR = 0;
    let skyG = 0;
    let skyB = 0;
    let roadR = 0;
    let roadG = 0;
    let roadB = 0;
    for (let x = 0; x < sampleSize; x++) {
      const topIdx = x * 4;
      skyR += data[topIdx];
      skyG += data[topIdx + 1];
      skyB += data[topIdx + 2];
      const botIdx = ((sampleSize - 1) * sampleSize + x) * 4;
      roadR += data[botIdx];
      roadG += data[botIdx + 1];
      roadB += data[botIdx + 2];
    }
    skyR /= sampleSize;
    skyG /= sampleSize;
    skyB /= sampleSize;
    roadR /= sampleSize;
    roadG /= sampleSize;
    roadB /= sampleSize;

    let sumW = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;

    for (let y = 2; y < sampleSize - 2; y++) {
      const ny = y / (sampleSize - 1);
      // Focus on the vertical band where trucks live (12%..92%)
      if (ny < 0.1 || ny > 0.93) continue;

      for (let x = 2; x < sampleSize - 2; x++) {
        const nx = x / (sampleSize - 1);
        const idx = (y * sampleSize + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        // Neighbor gradient (edges of truck grille, cabin, wheels)
        const rRight = data[idx + 4];
        const gRight = data[idx + 5];
        const bRight = data[idx + 6];
        const rDown = data[idx + sampleSize * 4];
        const gDown = data[idx + sampleSize * 4 + 1];
        const bDown = data[idx + sampleSize * 4 + 2];

        const edgeGrad =
          Math.abs(r - rRight) +
          Math.abs(g - gRight) +
          Math.abs(b - bRight) +
          Math.abs(r - rDown) +
          Math.abs(g - gDown) +
          Math.abs(b - bDown);

        // Distance from sky or road background
        const distSky = Math.abs(r - skyR) + Math.abs(g - skyG) + Math.abs(b - skyB);
        const distRoad = Math.abs(r - roadR) + Math.abs(g - roadG) + Math.abs(b - roadB);
        const bgDist = ny < 0.5 ? distSky : Math.min(distSky, distRoad * 1.15);

        const weight = edgeGrad * 1.35 + bgDist * 0.65;
        if (weight > 85) {
          sumW += weight;
          sumX += nx * weight;
          sumY += ny * weight;
          if (weight > 140) {
            if (nx < minX) minX = nx;
            if (nx > maxX) maxX = nx;
            if (ny < minY) minY = ny;
            if (ny > maxY) maxY = ny;
          }
        }
      }
    }

    releaseCanvasMemory(probe);

    if (sumW <= 0) {
      return { centerX: 0.5, centerY: 0.54, spanX: 0.88, spanY: 0.72 };
    }

    const cx = Math.max(0.32, Math.min(0.68, sumX / sumW));
    const cy = Math.max(0.35, Math.min(0.7, sumY / sumW));
    const spanX = maxX > minX ? Math.max(0.45, Math.min(0.98, maxX - minX)) : 0.88;
    const spanY = maxY > minY ? Math.max(0.4, Math.min(0.95, maxY - minY)) : 0.72;
    return { centerX: cx, centerY: cy, spanX, spanY };
  } catch {
    return { centerX: 0.5, centerY: 0.54, spanX: 0.88, spanY: 0.72 };
  }
}

/**
 * Helper: Internally recreates a standardized, organized social-media stage around the truck photo
 * and automatically centers the truck in the protected middle stage (between the top 3D crest and
 * the bottom 3D stickers) without cutting off the bumper, cabin, or rear body.
 */
function drawFullBleedTruckStage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  W: number,
  H: number,
  options: TruckDatasheetOptions = {}
): void {
  const filterPreset = options.photoFilterPreset || 'vivo_3d';
  const stageMode = options.stageBackgroundMode || 'estudio_padrao';
  const userZoom = typeof options.truckZoom === 'number' && Number.isFinite(options.truckZoom)
    ? Math.max(0.6, Math.min(1.6, options.truckZoom))
    : 1.0;
  const userOffsetXPct = typeof options.truckOffsetX === 'number' && Number.isFinite(options.truckOffsetX)
    ? Math.max(-45, Math.min(45, options.truckOffsetX))
    : 0;
  const userOffsetYPct = typeof options.truckOffsetY === 'number' && Number.isFinite(options.truckOffsetY)
    ? Math.max(-45, Math.min(45, options.truckOffsetY))
    : 0;
  const autoCenter = options.autoCenterTruck !== false;

  const cssFilter =
    filterPreset === 'sol_estrada' || filterPreset === 'warm_sunset'
      ? 'contrast(1.09) saturate(1.18) brightness(1.04) sepia(0.06)'
      : filterPreset === 'catalogo_hd' || filterPreset === 'high_contrast'
        ? 'contrast(1.14) saturate(1.12) brightness(1.02)'
        : filterPreset === 'natural'
          ? 'none'
          : 'contrast(1.08) saturate(1.14) brightness(1.02)';

  // 1. Draw the Standardized Social-Media Backdrop (Sky/Studio Dome + Horizon + Asphalt/Showroom Floor)
  if (stageMode === 'vitrine_social_navy') {
    // Standardized Dealership Dark-Navy & Gold Studio Backdrop
    const navyBg = ctx.createLinearGradient(0, 0, 0, H);
    navyBg.addColorStop(0, '#040d21');
    navyBg.addColorStop(0.32, '#0c234d');
    navyBg.addColorStop(0.64, '#133169');
    navyBg.addColorStop(0.66, '#0b1936');
    navyBg.addColorStop(1, '#030814');
    ctx.fillStyle = navyBg;
    ctx.fillRect(0, 0, W, H);

    // Golden Studio Radial Spotlight behind the centered truck
    const spot = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.04, W * 0.5, H * 0.5, W * 0.54);
    spot.addColorStop(0, 'rgba(250, 204, 21, 0.25)');
    spot.addColorStop(0.55, 'rgba(56, 189, 248, 0.12)');
    spot.addColorStop(1, 'rgba(4, 13, 33, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);

    // Subtle Gold Horizon Line
    const horizonY = Math.round(H * 0.66);
    const hLine = ctx.createLinearGradient(0, horizonY, W, horizonY);
    hLine.addColorStop(0, 'rgba(250, 204, 21, 0)');
    hLine.addColorStop(0.25, 'rgba(250, 204, 21, 0.45)');
    hLine.addColorStop(0.5, 'rgba(254, 240, 138, 0.75)');
    hLine.addColorStop(0.75, 'rgba(250, 204, 21, 0.45)');
    hLine.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = hLine;
    ctx.fillRect(0, horizonY - 1, W, 2.5);
  } else {
    // Standardized Commercial Daytime Sky & Asphalt Highway Backdrop (matches the Scania 113H reference!)
    const skyH = Math.round(H * 0.62);
    const skyGrad = ctx.createLinearGradient(0, 0, 0, skyH);
    skyGrad.addColorStop(0, '#5b9bd5');
    skyGrad.addColorStop(0.38, '#8ab9e6');
    skyGrad.addColorStop(0.78, '#bdd7ee');
    skyGrad.addColorStop(1, '#dceaf7');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, skyH);

    // Soft atmospheric horizon mist
    const horizonMist = ctx.createRadialGradient(W * 0.5, skyH * 0.78, W * 0.05, W * 0.5, skyH * 0.78, W * 0.62);
    horizonMist.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    horizonMist.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = horizonMist;
    ctx.fillRect(0, 0, W, skyH);

    // Standardized Warm Asphalt Road Podium on the bottom 40%
    const roadY = Math.round(H * 0.58);
    const roadGrad = ctx.createLinearGradient(0, roadY, 0, H);
    roadGrad.addColorStop(0, '#9e978e');
    roadGrad.addColorStop(0.22, '#8b8378');
    roadGrad.addColorStop(0.65, '#6e675f');
    roadGrad.addColorStop(1, '#4a453f');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(0, roadY, W, H - roadY);
  }

  if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    drawBoldNavyIcon(ctx, 'truck', W / 2 - 70, H * 0.46 - 70, 140, '#1e3a8a');
    return;
  }

  const srcW = img.naturalWidth;
  const srcH = img.naturalHeight;
  const srcAspect = srcW / srcH;

  // Analyze the truck's subject center inside the photo so off-center trucks get centered automatically
  const subject = autoCenter
    ? analyzeTruckSubjectCenter(img)
    : { centerX: 0.5, centerY: 0.54, spanX: 0.88, spanY: 0.72 };

  // Automatic horizontal & vertical correction to bring the truck's center-of-mass to dead center (0.50)
  const autoShiftXPct = autoCenter ? (0.5 - subject.centerX) * 65 : 0;
  const autoShiftYPct = autoCenter ? (0.53 - subject.centerY) * 40 : 0;

  if (stageMode === 'vitrine_moldura_3d') {
    // Mode 3: Standardized 3D Beveled Showroom Frame in the center safe zone (zero sticker overlap)
    const frameX = Math.round(W * 0.042);
    const frameY = Math.round(H * 0.215);
    const frameW = Math.round(W * 0.916);
    const frameH = Math.round(H * 0.565);

    // 3D Die-cut White + Gold Frame around the central truck window
    ctx.save();
    ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    traceRoundedRect(ctx, frameX - 7, frameY - 7, frameW + 14, frameH + 14, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    traceRoundedRect(ctx, frameX - 3, frameY - 3, frameW + 6, frameH + 6, 22);
    const goldG = ctx.createLinearGradient(frameX, frameY, frameX, frameY + frameH);
    goldG.addColorStop(0, '#fef08a');
    goldG.addColorStop(0.5, '#eab308');
    goldG.addColorStop(1, '#a16207');
    ctx.fillStyle = goldG;
    ctx.fill();

    ctx.save();
    traceRoundedRect(ctx, frameX, frameY, frameW, frameH, 19);
    ctx.clip();

    // Soft blurred fill behind the uncropped truck inside the frame
    ctx.save();
    try {
      ctx.filter = 'blur(18px) brightness(0.85) saturate(1.12)';
    } catch {
      // ignore
    }
    const bgScale = Math.max(frameW / srcW, frameH / srcH) * 1.1;
    ctx.drawImage(
      img,
      frameX + (frameW - srcW * bgScale) / 2,
      frameY + (frameH - srcH * bgScale) / 2,
      srcW * bgScale,
      srcH * bgScale
    );
    ctx.restore();

    // Draw the full truck centered inside the frame without cutting off the sides
    const fitScale = Math.min(frameW / srcW, frameH / srcH) * 1.02 * userZoom;
    const drawW = srcW * fitScale;
    const drawH = srcH * fitScale;
    const shiftX = ((autoShiftXPct + userOffsetXPct) / 100) * frameW;
    const shiftY = ((autoShiftYPct + userOffsetYPct) / 100) * frameH;
    const drawX = frameX + (frameW - drawW) / 2 + shiftX;
    const drawY = frameY + (frameH - drawH) / 2 + shiftY;

    if (cssFilter !== 'none') {
      try {
        ctx.filter = cssFilter;
      } catch {
        // ignore
      }
    }
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
    return;
  }

  if (stageMode === 'tela_cheia_ajustada') {
    // Mode 4: Full-bleed photo with smart subject centering + user zoom/offset
    const coverScale = Math.max(W / srcW, H / srcH) * userZoom;
    const drawW = srcW * coverScale;
    const drawH = srcH * coverScale;
    const shiftX = ((autoShiftXPct + userOffsetXPct) / 100) * W;
    const shiftY = ((autoShiftYPct + userOffsetYPct) / 100) * H;
    const drawX = (W - drawW) / 2 + shiftX;
    const drawY = (H - drawH) / 2 + shiftY;

    ctx.save();
    if (cssFilter !== 'none') {
      try {
        ctx.filter = cssFilter;
      } catch {
        // ignore
      }
    }
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
    return;
  }

  // Mode 1 ('estudio_padrao' - DEFAULT) & Mode 2 ('vitrine_social_navy'):
  // Standardized Social Media Stage Recreation:
  // 1. Creates a seamless atmospheric horizon band in the middle (y = 16%..81%) blended into the
  //    standardized sky canopy (top) and standardized asphalt road podium (bottom).
  // 2. Fits 100% of the truck photo (both width AND height, using Math.min) inside the unobstructed
  //    central showroom window (maxW = 90% of W, maxH = 54% of H, centered at Y = 48.5% of H)
  //    so the truck is NEVER cropped on the left/right and NEVER hidden behind top or bottom stickers!
  const targetStageCenterY = H * 0.488;
  const maxStageW = W * 0.91;
  const maxStageH = H * 0.545;

  // Background horizon harmony layer (softly extends the photo's environment across the central band)
  if (stageMode === 'estudio_padrao') {
    const envLayer = document.createElement('canvas');
    envLayer.width = W;
    envLayer.height = H;
    const eCtx = envLayer.getContext('2d');
    if (eCtx) {
      eCtx.save();
      try {
        eCtx.filter = 'blur(26px) saturate(1.12) brightness(0.96)';
      } catch {
        // ignore
      }
      const envScale = Math.max(W / srcW, (H * 0.66) / srcH) * 1.08;
      const envW = srcW * envScale;
      const envH = srcH * envScale;
      eCtx.drawImage(img, (W - envW) / 2, targetStageCenterY - envH / 2, envW, envH);
      eCtx.restore();

      eCtx.globalCompositeOperation = 'destination-in';
      const envMask = eCtx.createLinearGradient(0, Math.round(H * 0.14), 0, Math.round(H * 0.84));
      envMask.addColorStop(0, 'rgba(0,0,0,0)');
      envMask.addColorStop(0.24, 'rgba(0,0,0,0.62)');
      envMask.addColorStop(0.76, 'rgba(0,0,0,0.62)');
      envMask.addColorStop(1, 'rgba(0,0,0,0)');
      eCtx.fillStyle = envMask;
      eCtx.fillRect(0, 0, W, H);

      ctx.drawImage(envLayer, 0, 0);
      releaseCanvasMemory(envLayer);
    }
  }

  // Strict uncropped fit inside (maxStageW x maxStageH) so neither width nor height overflows into stickers
  const baseScale = Math.min(maxStageW / srcW, maxStageH / srcH);
  const finalScale = baseScale * userZoom;
  const drawW = Math.round(srcW * finalScale);
  const drawH = Math.round(srcH * finalScale);

  const shiftX = ((autoShiftXPct * 0.55 + userOffsetXPct) / 100) * W;
  const shiftY = ((autoShiftYPct * 0.45 + userOffsetYPct) / 100) * H;

  const drawX = Math.round((W - drawW) / 2 + shiftX);
  const drawY = Math.round(targetStageCenterY - drawH / 2 + shiftY);

  // Realistic Ground Contact Shadow under the centered truck
  const shadowCy = Math.min(H * 0.81, drawY + drawH * 0.93);
  ctx.save();
  const groundShadow = ctx.createRadialGradient(
    W * 0.5 + shiftX * 0.5,
    shadowCy,
    W * 0.04,
    W * 0.5 + shiftX * 0.5,
    shadowCy,
    Math.max(W * 0.32, drawW * 0.48)
  );
  groundShadow.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
  groundShadow.addColorStop(0.62, 'rgba(15, 23, 42, 0.24)');
  groundShadow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = groundShadow;
  ctx.fillRect(0, Math.round(shadowCy - H * 0.07), W, Math.round(H * 0.14));
  ctx.restore();

  // Render the centered, uncropped truck onto an offscreen layer with smooth edge feathering
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const lCtx = layer.getContext('2d');
  if (lCtx) {
    lCtx.imageSmoothingEnabled = true;
    lCtx.imageSmoothingQuality = 'high';
    if (cssFilter !== 'none') {
      try {
        lCtx.filter = cssFilter;
      } catch {
        // ignore
      }
    }
    lCtx.drawImage(img, drawX, drawY, drawW, drawH);
    lCtx.filter = 'none';

    lCtx.globalCompositeOperation = 'destination-in';

    const vMask = lCtx.createLinearGradient(0, drawY, 0, drawY + drawH);
    vMask.addColorStop(0, 'rgba(0,0,0,0)');
    vMask.addColorStop(0.08, 'rgba(0,0,0,1)');
    vMask.addColorStop(0.91, 'rgba(0,0,0,1)');
    vMask.addColorStop(1, 'rgba(0,0,0,0)');
    lCtx.fillStyle = vMask;
    lCtx.fillRect(0, 0, W, H);

    const hMask = lCtx.createLinearGradient(drawX, 0, drawX + drawW, 0);
    hMask.addColorStop(0, 'rgba(0,0,0,0)');
    hMask.addColorStop(0.06, 'rgba(0,0,0,1)');
    hMask.addColorStop(0.94, 'rgba(0,0,0,1)');
    hMask.addColorStop(1, 'rgba(0,0,0,0)');
    lCtx.fillStyle = hMask;
    lCtx.fillRect(0, 0, W, H);

    ctx.drawImage(layer, 0, 0);
    releaseCanvasMemory(layer);
  } else {
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }

  // Subtle bottom road gradient so bottom 3D stickers always have crisp contrast
  const groundShade = ctx.createLinearGradient(0, Math.round(H * 0.82), 0, H);
  groundShade.addColorStop(0, 'rgba(15, 23, 42, 0)');
  groundShade.addColorStop(1, 'rgba(15, 23, 42, 0.38)');
  ctx.fillStyle = groundShade;
  ctx.fillRect(0, Math.round(H * 0.82), W, H - Math.round(H * 0.82));
}

/**
 * Helper: Draws 3D extruded metallic letters (gold or silver) with thick dark navy contour,
 * 3D vertical bevel extrusion, and glossy metallic fill.
 */
function draw3DMetallicText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontPx: number,
  fontStack: string,
  metal: 'gold' | 'silver',
  align: CanvasTextAlign = 'center',
  depthPx = 5
): void {
  ctx.save();
  ctx.font = `900 ${fontPx}px ${fontStack}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // 1. Deep 3D extrusion layers
  for (let d = depthPx; d >= 1; d--) {
    ctx.fillStyle = d > depthPx * 0.5 ? '#040d21' : metal === 'gold' ? '#78350f' : '#1e293b';
    ctx.fillText(text, x, y + d);
  }

  // 2. Dark navy outer stroke around the letters
  ctx.strokeStyle = '#061533';
  ctx.lineWidth = Math.max(4, Math.round(fontPx * 0.14));
  ctx.strokeText(text, x, y);

  // 3. Metallic vertical gradient fill
  const grad = ctx.createLinearGradient(x, y - fontPx * 0.48, x, y + fontPx * 0.48);
  if (metal === 'gold') {
    grad.addColorStop(0, '#fffbeb');
    grad.addColorStop(0.24, '#fde047');
    grad.addColorStop(0.55, '#eab308');
    grad.addColorStop(0.82, '#ca8a04');
    grad.addColorStop(1, '#fef08a');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, '#f8fafc');
    grad.addColorStop(0.7, '#cbd5e1');
    grad.addColorStop(1, '#f1f5f9');
  }
  ctx.fillStyle = grad;
  ctx.fillText(text, x, y);

  // 4. Top specular highlight
  ctx.strokeStyle = metal === 'gold' ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.strokeText(text, x, y - 0.8);
  ctx.restore();
}

/**
 * Helper: Draws the Top-Center 3D Die-Cut Crest Sticker:
 *   Line 1 (3D Gold): "OPORTUNIDADE"
 *   Line 2 (3D Silver): "EM MÃOS"
 *   Gold Swallowtail Ribbon: "OPORTUNIDADE DE NEGÓCIO"
 */
function drawTopOpportunityCrestSticker(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  line1: string,
  line2: string,
  ribbonText: string,
  fontStack: string,
  scale = 1
): void {
  ctx.save();

  const font1 = Math.round(54 * scale);
  const font2 = Math.round(48 * scale);
  ctx.font = `900 ${font1}px ${fontStack}`;
  const w1 = ctx.measureText(line1).width;
  ctx.font = `900 ${font2}px ${fontStack}`;
  const w2 = ctx.measureText(line2).width;

  const topBoxW = Math.max(360 * scale, Math.min(620 * scale, w1 + 68 * scale));
  const topBoxH = Math.round(74 * scale);
  const midBoxW = Math.max(260 * scale, Math.min(520 * scale, w2 + 64 * scale));
  const midBoxH = Math.round(66 * scale);
  const ribbonW = Math.max(330 * scale, Math.min(540 * scale, midBoxW + 56 * scale));
  const ribbonH = Math.round(42 * scale);

  const topBoxX = cx - topBoxW / 2;
  const topBoxY = topY;
  const midBoxX = cx - midBoxW / 2;
  const midBoxY = topBoxY + topBoxH - Math.round(12 * scale);
  const ribbonX = cx - ribbonW / 2;
  const ribbonY = midBoxY + midBoxH - Math.round(10 * scale);

  // 1. Unified White Die-Cut Sticker Backdrop Contour with Drop Shadow
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.62)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#ffffff';
  const padOut = Math.round(10 * scale);
  traceRoundedRect(
    ctx,
    topBoxX - padOut,
    topBoxY - padOut,
    topBoxW + padOut * 2,
    topBoxH + padOut * 2,
    30 * scale
  );
  ctx.fill();
  traceRoundedRect(
    ctx,
    midBoxX - padOut,
    midBoxY - padOut,
    midBoxW + padOut * 2,
    midBoxH + padOut * 2,
    26 * scale
  );
  ctx.fill();
  traceRoundedRect(
    ctx,
    ribbonX - padOut - 18 * scale,
    ribbonY - padOut * 0.6,
    ribbonW + (padOut + 18 * scale) * 2,
    ribbonH + padOut * 1.4,
    18 * scale
  );
  ctx.fill();
  ctx.restore();

  // 2. Dark Navy 3D Shield Backing for Tier 1 & Tier 2 with Gold Rim
  const drawNavyTier = (bx: number, by: number, bw: number, bh: number, r: number) => {
    traceRoundedRect(ctx, bx, by + 5 * scale, bw, bh, r);
    ctx.fillStyle = '#030b1e';
    ctx.fill();

    traceRoundedRect(ctx, bx, by, bw, bh, r);
    const g = ctx.createLinearGradient(bx, by, bx, by + bh);
    g.addColorStop(0, '#173870');
    g.addColorStop(0.55, '#0c234c');
    g.addColorStop(1, '#06132e');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3.2 * scale;
    ctx.stroke();
  };

  drawNavyTier(topBoxX, topBoxY, topBoxW, topBoxH, 24 * scale);
  drawNavyTier(midBoxX, midBoxY, midBoxW, midBoxH, 22 * scale);

  // 3. Draw 3D Extruded Letters on Tier 1 ("OPORTUNIDADE") and Tier 2 ("EM MÃOS")
  let fitFont1 = font1;
  ctx.font = `900 ${fitFont1}px ${fontStack}`;
  while (ctx.measureText(line1).width > topBoxW - 36 * scale && fitFont1 > 26) {
    fitFont1 -= 1;
    ctx.font = `900 ${fitFont1}px ${fontStack}`;
  }
  draw3DMetallicText(
    ctx,
    line1,
    cx,
    topBoxY + topBoxH * 0.48,
    fitFont1,
    fontStack,
    'gold',
    'center',
    Math.round(5 * scale)
  );

  let fitFont2 = font2;
  ctx.font = `900 ${fitFont2}px ${fontStack}`;
  while (ctx.measureText(line2).width > midBoxW - 34 * scale && fitFont2 > 24) {
    fitFont2 -= 1;
    ctx.font = `900 ${fitFont2}px ${fontStack}`;
  }
  draw3DMetallicText(
    ctx,
    line2,
    cx,
    midBoxY + midBoxH * 0.47,
    fitFont2,
    fontStack,
    'silver',
    'center',
    Math.round(5 * scale)
  );

  // 4. Gold Swallowtail Ribbon Banner ("OPORTUNIDADE DE NEGÓCIO")
  const wingW = Math.round(24 * scale);
  const drawSwallowtailWing = (isLeft: boolean) => {
    const wx = isLeft ? ribbonX - wingW + 6 * scale : ribbonX + ribbonW - 6 * scale;
    const wy = ribbonY + 5 * scale;
    ctx.beginPath();
    if (isLeft) {
      ctx.moveTo(wx + wingW, wy);
      ctx.lineTo(wx, wy);
      ctx.lineTo(wx + 11 * scale, wy + ribbonH * 0.5);
      ctx.lineTo(wx, wy + ribbonH);
      ctx.lineTo(wx + wingW, wy + ribbonH);
    } else {
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + wingW, wy);
      ctx.lineTo(wx + wingW - 11 * scale, wy + ribbonH * 0.5);
      ctx.lineTo(wx + wingW, wy + ribbonH);
      ctx.lineTo(wx, wy + ribbonH);
    }
    ctx.closePath();
    ctx.fillStyle = '#b45309';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();
  };

  drawSwallowtailWing(true);
  drawSwallowtailWing(false);

  // Main ribbon center bar
  traceRoundedRect(ctx, ribbonX, ribbonY + 4 * scale, ribbonW, ribbonH, 10 * scale);
  ctx.fillStyle = '#78350f';
  ctx.fill();

  traceRoundedRect(ctx, ribbonX, ribbonY, ribbonW, ribbonH, 10 * scale);
  const ribGrad = ctx.createLinearGradient(ribbonX, ribbonY, ribbonX + ribbonW, ribbonY);
  ribGrad.addColorStop(0, '#eab308');
  ribGrad.addColorStop(0.25, '#fde047');
  ribGrad.addColorStop(0.5, '#fef08a');
  ribGrad.addColorStop(0.75, '#fde047');
  ribGrad.addColorStop(1, '#ca8a04');
  ctx.fillStyle = ribGrad;
  ctx.fill();
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2 * scale;
  ctx.stroke();

  // Ribbon text
  ctx.font = `900 ${Math.round(20 * scale)}px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillText(
    fitTextLine(ctx, ribbonText, ribbonW - 28 * scale),
    cx,
    ribbonY + ribbonH * 0.52 + 1
  );
  ctx.fillStyle = '#071738';
  ctx.fillText(fitTextLine(ctx, ribbonText, ribbonW - 28 * scale), cx, ribbonY + ribbonH * 0.52);

  ctx.restore();
}

/**
 * Helper: Draws curved text along an arc (top or bottom of a circular seal).
 */
function drawCurvedSealText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  isTop: boolean,
  fontPx: number,
  fontStack: string,
  color: string
): void {
  const clean = text.trim();
  if (!clean) return;
  ctx.save();
  ctx.font = `900 ${fontPx}px ${fontStack}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(clean);
  const anglePerChar = Math.min(0.19, (Math.PI * 0.72) / Math.max(1, chars.length));
  const totalAngle = anglePerChar * (chars.length - 1);

  chars.forEach((ch, idx) => {
    ctx.save();
    if (isTop) {
      const theta = -Math.PI / 2 - totalAngle / 2 + idx * anglePerChar;
      ctx.translate(cx + Math.cos(theta) * radius, cy + Math.sin(theta) * radius);
      ctx.rotate(theta + Math.PI / 2);
    } else {
      const theta = Math.PI / 2 + totalAngle / 2 - idx * anglePerChar;
      ctx.translate(cx + Math.cos(theta) * radius, cy + Math.sin(theta) * radius);
      ctx.rotate(theta - Math.PI / 2);
    }
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });

  ctx.restore();
}

/**
 * Helper: Draws the Top-Right Circular 3D Die-Cut Seal Sticker ("• GRUPOS • / ENVIO RÁPIDO"
 * with the fast lightning-truck icon in the center).
 */
function drawCircularFastSendSealSticker(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  topArcText: string,
  bottomArcText: string,
  fontStack: string
): void {
  ctx.save();

  // 1. Die-cut white outer sticker disc + drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.58)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // 2. Gold ring + dark navy main circle
  const navyR = radius - 7;
  ctx.beginPath();
  ctx.arc(cx, cy, navyR, 0, Math.PI * 2);
  const navyGrad = ctx.createLinearGradient(cx, cy - navyR, cx, cy + navyR);
  navyGrad.addColorStop(0, '#173870');
  navyGrad.addColorStop(1, '#071535');
  ctx.fillStyle = navyGrad;
  ctx.fill();
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 3. Inner cream/gold medallion circle
  const innerR = Math.round(radius * 0.54);
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  const innerGrad = ctx.createRadialGradient(cx, cy - innerR * 0.2, 4, cx, cy, innerR);
  innerGrad.addColorStop(0, '#ffffff');
  innerGrad.addColorStop(0.75, '#fef3c7');
  innerGrad.addColorStop(1, '#fde68a');
  ctx.fillStyle = innerGrad;
  ctx.fill();
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // 4. Curved texts along the navy ring ("• GRUPOS •" / "ENVIO RÁPIDO")
  const textArcR = Math.round((navyR + innerR) / 2);
  drawCurvedSealText(
    ctx,
    `• ${topArcText} •`,
    cx,
    cy,
    textArcR,
    true,
    Math.round(radius * 0.19),
    fontStack,
    '#ffffff'
  );
  drawCurvedSealText(
    ctx,
    bottomArcText,
    cx,
    cy,
    textArcR,
    false,
    Math.round(radius * 0.175),
    fontStack,
    '#fef08a'
  );

  // 5. Fast Truck + Lightning Bolt Icon inside the center medallion
  const icSize = Math.round(innerR * 1.15);
  drawBoldNavyIcon(ctx, 'truck', cx - icSize * 0.44, cy - icSize * 0.48, icSize * 0.92, '#0c234c');
  drawBoldNavyIcon(ctx, 'zap', cx - icSize * 0.18, cy - icSize * 0.34, icSize * 0.46, '#eab308');

  ctx.restore();
}

/**
 * Helper: Draws the Tilted (-4.5°) Upper-Left 3D Embossed Vehicle Brand & Model Plaque
 * (e.g. "SCANIA" / "T 113 H 360" + bottom tag "BICUDA · CLÁSSICO").
 */
function drawTiltedModelPlaqueSticker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  brandLine: string,
  modelLine: string,
  subTag: string,
  fontStack: string
): void {
  ctx.save();
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.translate(cx, cy);
  ctx.rotate((-4.2 * Math.PI) / 180);
  ctx.translate(-cx, -cy);

  // 1. Thick white die-cut sticker border with deep shadow
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.62)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 9;
  traceRoundedRect(ctx, x - 7, y - 7, w + 14, h + 14, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // 2. Navy 3D Beveled Plaque with Gold Inner Frame
  traceRoundedRect(ctx, x, y + 5, w, h, 18);
  ctx.fillStyle = '#030b1e';
  ctx.fill();

  traceRoundedRect(ctx, x, y, w, h, 18);
  const plaqueGrad = ctx.createLinearGradient(x, y, x, y + h);
  plaqueGrad.addColorStop(0, '#1d427d');
  plaqueGrad.addColorStop(0.5, '#0e2756');
  plaqueGrad.addColorStop(1, '#061533');
  ctx.fillStyle = plaqueGrad;
  ctx.fill();
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Glossy top sheen
  ctx.save();
  traceRoundedRect(ctx, x + 4, y + 4, w - 8, h * 0.45, 14);
  ctx.clip();
  const sheen = ctx.createLinearGradient(x, y, x, y + h * 0.45);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h * 0.45);
  ctx.restore();

  // 3. Brand Headline (3D Silver-White)
  let brandFont = Math.round(h * 0.34);
  ctx.font = `900 ${brandFont}px ${fontStack}`;
  while (ctx.measureText(brandLine).width > w - 34 && brandFont > 22) {
    brandFont -= 1;
    ctx.font = `900 ${brandFont}px ${fontStack}`;
  }
  draw3DMetallicText(ctx, brandLine, cx, y + h * 0.31, brandFont, fontStack, 'silver', 'center', 4);

  // 4. Model Headline (3D Gold)
  let modelFont = Math.round(h * 0.31);
  ctx.font = `900 ${modelFont}px ${fontStack}`;
  while (ctx.measureText(modelLine).width > w - 28 && modelFont > 20) {
    modelFont -= 1;
    ctx.font = `900 ${modelFont}px ${fontStack}`;
  }
  draw3DMetallicText(ctx, modelLine, cx, y + h * 0.68, modelFont, fontStack, 'gold', 'center', 4);

  // 5. Overlapping Bottom Cream/Gold Tag Pill ("BICUDA · CLÁSSICO")
  if (subTag) {
    ctx.font = `900 15px ${fontStack}`;
    const tagW = Math.min(w - 24, Math.max(152, ctx.measureText(subTag).width + 34));
    const tagH = 30;
    const tagX = cx - tagW / 2;
    const tagY = y + h - tagH * 0.42;

    ctx.save();
    ctx.shadowColor = 'rgba(2, 6, 23, 0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    traceRoundedRect(ctx, tagX - 3, tagY - 3, tagW + 6, tagH + 6, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    traceRoundedRect(ctx, tagX, tagY, tagW, tagH, 10);
    const tagGrad = ctx.createLinearGradient(tagX, tagY, tagX, tagY + tagH);
    tagGrad.addColorStop(0, '#fffbeb');
    tagGrad.addColorStop(1, '#fef3c7');
    ctx.fillStyle = tagGrad;
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#071738';
    ctx.fillText(fitTextLine(ctx, subTag, tagW - 16), cx, tagY + tagH / 2 + 0.5);
  }

  ctx.restore();
}

/**
 * Helper: Draws one of the 4 Left-Side 3D Die-Cut Feature Pill Stickers with a
 * protruding circular icon medallion on the left (e.g. "ANO: 1996 / 1996",
 * red "MECÂNICA OK · TRABALHANDO", "RODOAR · CLIMATIZADOR", "BOM DE PNEUS · PRONTO PARA RODAR").
 */
function drawLeftFeaturePillSticker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  maxW: number,
  text: string,
  variant: 'gold_award' | 'red_gear' | 'navy_check',
  fontStack: string
): void {
  const clean = text.trim();
  if (!clean) return;
  ctx.save();

  const fontPx = Math.round(h * 0.46);
  ctx.font = `900 ${fontPx}px ${fontStack}`;
  const measuredW = ctx.measureText(clean).width;
  const medalR = Math.round(h * 0.56);
  const pillW = Math.min(maxW, Math.max(210, measuredW + medalR * 2 + 34));
  const pillX = x + medalR * 0.45;
  const pillR = Math.round(h * 0.34);

  // 1. Die-cut white sticker shadow & border around pill + medallion
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  traceRoundedRect(ctx, pillX - 4, y - 4, pillW + 8, h + 8, pillR + 4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + medalR, y + h / 2, medalR + 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Pill Body (Crimson Red for 'red_gear', Glossy White/Cream for others)
  traceRoundedRect(ctx, pillX, y, pillW, h, pillR);
  if (variant === 'red_gear') {
    const rg = ctx.createLinearGradient(pillX, y, pillX, y + h);
    rg.addColorStop(0, '#dc2626');
    rg.addColorStop(1, '#991b1b');
    ctx.fillStyle = rg;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else {
    const wg = ctx.createLinearGradient(pillX, y, pillX, y + h);
    wg.addColorStop(0, '#ffffff');
    wg.addColorStop(1, '#f1f5f9');
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 3. Left Circular Medallion with Icon
  const mCx = x + medalR;
  const mCy = y + h / 2;
  ctx.beginPath();
  ctx.arc(mCx, mCy, medalR, 0, Math.PI * 2);
  const mGrad = ctx.createLinearGradient(mCx, mCy - medalR, mCx, mCy + medalR);
  mGrad.addColorStop(0, '#ffffff');
  mGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = mGrad;
  ctx.fill();
  ctx.strokeStyle =
    variant === 'gold_award' ? '#d97706' : variant === 'red_gear' ? '#dc2626' : '#0f2d6b';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  if (variant === 'gold_award') {
    ctx.beginPath();
    ctx.arc(mCx, mCy, medalR * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawBoldNavyIcon(
      ctx,
      'check',
      mCx - medalR * 0.42,
      mCy - medalR * 0.42,
      medalR * 0.84,
      '#422006'
    );
  } else if (variant === 'red_gear') {
    drawBoldNavyIcon(
      ctx,
      'cog',
      mCx - medalR * 0.56,
      mCy - medalR * 0.56,
      medalR * 1.12,
      '#dc2626'
    );
  } else {
    ctx.beginPath();
    ctx.arc(mCx, mCy, medalR * 0.72, 0, Math.PI * 2);
    ctx.strokeStyle = '#0f2d6b';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    drawBoldNavyIcon(
      ctx,
      'check',
      mCx - medalR * 0.44,
      mCy - medalR * 0.44,
      medalR * 0.88,
      '#0f2d6b'
    );
  }

  // 4. Pill Text
  const textX = mCx + medalR + 10;
  const availTextW = pillX + pillW - textX - 12;
  ctx.font = `900 ${fontPx}px ${fontStack}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = variant === 'red_gear' ? '#ffffff' : '#071738';
  ctx.fillText(fitTextLine(ctx, clean, availTextW), textX, y + h / 2 + 0.5);

  ctx.restore();
}

/**
 * Helper: Draws the Bottom-Right 3D Gold-Beveled Navy Price Plaque Sticker:
 *   Top Gold Tab: "VALOR:"
 *   Main 3D Gold Value: "R$ 178.000,00" (or "SOB CONSULTA")
 *   Subline: "OU SOB CONSULTA · ACEITA PROPOSTA"
 *   Bottom White Tag: "PRONTA ENTREGA · ENVIO IMEDIATO"
 */
function drawBottomRightPricePlaqueSticker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topLabel: string,
  priceValueText: string,
  sublineText: string,
  bottomTagText: string,
  fontStack: string
): void {
  ctx.save();
  const cx = x + w / 2;

  // 1. Deep shadow & 3D gold-beveled outer frame
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 9;
  traceRoundedRect(ctx, x - 4, y - 4, w + 8, h + 8, 22);
  const goldFrame = ctx.createLinearGradient(x, y - 4, x, y + h + 8);
  goldFrame.addColorStop(0, '#fef08a');
  goldFrame.addColorStop(0.5, '#eab308');
  goldFrame.addColorStop(1, '#a16207');
  ctx.fillStyle = goldFrame;
  ctx.fill();
  ctx.restore();

  // 2. Deep Navy Glossy Plaque Interior
  traceRoundedRect(ctx, x + 3, y + 3, w - 6, h - 6, 17);
  const navyGrad = ctx.createLinearGradient(x, y, x, y + h);
  navyGrad.addColorStop(0, '#183b73');
  navyGrad.addColorStop(0.55, '#0c2249');
  navyGrad.addColorStop(1, '#05122c');
  ctx.fillStyle = navyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 3. Overlapping Top Gold Tab ("VALOR:")
  const tabW = Math.min(w * 0.46, 132);
  const tabH = 30;
  const tabX = cx - tabW / 2;
  const tabY = y - tabH * 0.52;
  traceRoundedRect(ctx, tabX, tabY, tabW, tabH, 10);
  const tabGrad = ctx.createLinearGradient(tabX, tabY, tabX, tabY + tabH);
  tabGrad.addColorStop(0, '#fef08a');
  tabGrad.addColorStop(1, '#eab308');
  ctx.fillStyle = tabGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = `900 17px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#071738';
  ctx.fillText(fitTextLine(ctx, topLabel, tabW - 14), cx, tabY + tabH / 2 + 0.5);

  // 4. Main 3D Gold Price Value ("R$ 178.000,00")
  let priceFont = Math.round(h * 0.37);
  ctx.font = `900 ${priceFont}px ${fontStack}`;
  while (ctx.measureText(priceValueText).width > w - 28 && priceFont > 22) {
    priceFont -= 1;
    ctx.font = `900 ${priceFont}px ${fontStack}`;
  }
  draw3DMetallicText(ctx, priceValueText, cx, y + h * 0.44, priceFont, fontStack, 'gold', 'center', 4);

  // 5. Subline inside navy plaque ("OU SOB CONSULTA · ACEITA PROPOSTA")
  ctx.font = `800 13.5px ${fontStack}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(fitTextLine(ctx, sublineText, w - 24), cx, y + h * 0.76);

  // 6. Overlapping Bottom White Pill Tag ("PRONTA ENTREGA · ENVIO IMEDIATO")
  if (bottomTagText) {
    const bTagW = Math.min(w - 18, Math.max(210, w * 0.88));
    const bTagH = 28;
    const bTagX = cx - bTagW / 2;
    const bTagY = y + h - bTagH * 0.32;

    ctx.save();
    ctx.shadowColor = 'rgba(2, 6, 23, 0.5)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    traceRoundedRect(ctx, bTagX, bTagY, bTagW, bTagH, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    traceRoundedRect(ctx, bTagX, bTagY, bTagW, bTagH, 10);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = `900 13px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#071738';
    ctx.fillText(fitTextLine(ctx, bottomTagText, bTagW - 16), cx, bTagY + bTagH / 2 + 0.5);
  }

  ctx.restore();
}

/**
 * Helper: Draws the Bottom-Center 3D Navy & Gold WhatsApp Bar with Protruding 3D Green
 * WhatsApp Square Button ("FALE CONOSCO · ENVIAR MENSAGEM").
 */
function drawBottomWhatsapp3DBarSticker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ctaText: string,
  waQrImg: HTMLImageElement | null,
  fontStack: string
): void {
  ctx.save();

  // 1. Gold-Beveled Navy Bar with drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  traceRoundedRect(ctx, x - 3, y - 3, w + 6, h + 6, 20);
  const goldBorder = ctx.createLinearGradient(x, y - 3, x, y + h + 6);
  goldBorder.addColorStop(0, '#fef08a');
  goldBorder.addColorStop(0.5, '#eab308');
  goldBorder.addColorStop(1, '#a16207');
  ctx.fillStyle = goldBorder;
  ctx.fill();
  ctx.restore();

  traceRoundedRect(ctx, x + 2, y + 2, w - 4, h - 4, 16);
  const barGrad = ctx.createLinearGradient(x, y, x, y + h);
  barGrad.addColorStop(0, '#183b73');
  barGrad.addColorStop(0.55, '#0c234c');
  barGrad.addColorStop(1, '#061430');
  ctx.fillStyle = barGrad;
  ctx.fill();

  // 2. Protruding 3D Glossy Green WhatsApp Square Button on Left
  const btnSize = h + 6;
  const btnX = x - 2;
  const btnY = y - 3;
  ctx.save();
  ctx.shadowColor = 'rgba(2, 6, 23, 0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 4;
  traceRoundedRect(ctx, btnX, btnY, btnSize, btnSize, 18);
  const greenGrad = ctx.createLinearGradient(btnX, btnY, btnX, btnY + btnSize);
  greenGrad.addColorStop(0, '#4ade80');
  greenGrad.addColorStop(0.5, '#22c55e');
  greenGrad.addColorStop(1, '#15803d');
  ctx.fillStyle = greenGrad;
  ctx.fill();
  ctx.restore();

  traceRoundedRect(ctx, btnX, btnY, btnSize, btnSize, 18);
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const iconPad = Math.round(btnSize * 0.19);
  drawBoldNavyIcon(
    ctx,
    'whatsapp',
    btnX + iconPad,
    btnY + iconPad,
    btnSize - iconPad * 2,
    '#ffffff'
  );

  // 3. Optional QR Code on Right
  const qrSize = waQrImg ? Math.min(h - 10, 62) : 0;
  if (waQrImg && qrSize > 0) {
    const qrX = x + w - qrSize - 10;
    const qrY = y + (h - qrSize) / 2;
    traceRoundedRect(ctx, qrX, qrY, qrSize, qrSize, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.drawImage(waQrImg, qrX + 3, qrY + 3, qrSize - 6, qrSize - 6);
  }

  // 4. Bold White CTA Text Centered in Remaining Space
  const textAreaX = btnX + btnSize + 14;
  const textAreaW = w - (btnSize + 14) - (qrSize ? qrSize + 20 : 16);
  let ctaFont = Math.round(h * 0.43);
  ctx.font = `900 ${ctaFont}px ${fontStack}`;
  while (ctx.measureText(ctaText).width > textAreaW && ctaFont > 17) {
    ctaFont -= 1;
    ctx.font = `900 ${ctaFont}px ${fontStack}`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(2, 6, 23, 0.7)';
  ctx.fillText(
    fitTextLine(ctx, ctaText, textAreaW),
    textAreaX + textAreaW / 2,
    y + h / 2 + 2
  );
  ctx.fillStyle = '#ffffff';
  ctx.fillText(
    fitTextLine(ctx, ctaText, textAreaW),
    textAreaX + textAreaW / 2,
    y + h / 2 + 0.5
  );

  ctx.restore();
}

/**
 * Renders the "Oportunidade 3D · Negócio em Mãos" visual announcement model
 * faithfully matching the reference 3D die-cut sticker layout:
 *  - Full-screen daytime truck photo stage
 *  - Top-Center 3D Crest Sticker ("OPORTUNIDADE" / "EM MÃOS" + Gold Ribbon "OPORTUNIDADE DE NEGÓCIO")
 *  - Top-Right Circular 3D Seal Sticker ("GRUPOS · ENVIO RÁPIDO")
 *  - Upper-Left Tilted (-4.2°) 3D Brand & Model Plaque ("SCANIA / T 113 H 360" + "BICUDA · CLÁSSICO")
 *  - Bottom-Left 4 Stacked 3D Feature Pill Stickers (Ano, Mecânica OK em vermelho, Rodoar, Bom de Pneus)
 *  - Bottom-Right 3D Gold-Beveled Navy Price Plaque ("VALOR: R$ ... / OU SOB CONSULTA · ACEITA PROPOSTA / PRONTA ENTREGA")
 *  - Bottom-Center 3D Navy & Green WhatsApp Bar ("FALE CONOSCO · ENVIAR MENSAGEM")
 */
export async function renderOportunidade3DAdCanvas(
  truck: TruckItem,
  siteSettings: { phone: string; email: string },
  options: TruckDatasheetOptions,
  sizeId: DatasheetImageSizeId,
  resolutionId: DatasheetImageResolutionId = 'hd',
  customScaleOverride?: number
): Promise<{ canvas: HTMLCanvasElement; model: TruckDatasheetModel; width: number; height: number }> {
  const model = buildTruckDatasheetModel(truck, siteSettings, {
    ...options,
    layoutStyle: 'oportunidade3d',
  });
  const priceSummary = formatDatasheetPriceSummary(truck);
  const includePrice = options.includePrice !== false;
  const includeYearBadge = options.includeYearBadge !== false;
  const includeSpecsBadges = options.includeSpecsBadges !== false;
  const includeOpportunityBadge = options.includeOpportunityBadge !== false;
  const includeRoundSeal = options.includeRoundSeal !== false;
  const includeGallery = options.includeGallery !== false;
  const includeWhatsappQr = options.includeWhatsappQr === true && Boolean(model.whatsappContactUrl);
  const fontStack = resolvePosterFontStack(model.typography.fontFamily);

  const preset = getDatasheetImageSizePreset(sizeId);
  const resScale = customScaleOverride ?? (DATASHEET_IMAGE_RESOLUTIONS[resolutionId]?.scale ?? 1);
  const W = preset.width;
  const H = preset.height;
  const outW = Math.max(180, Math.round(W * resScale));
  const outH = Math.max(180, Math.round(H * resScale));
  const isFastPreview = typeof customScaleOverride === 'number' && customScaleOverride < 0.7;

  const candidateUrls = includeGallery
    ? [...(model.primaryPhoto ? [model.primaryPhoto] : []), ...model.galleryPhotos].slice(0, 3)
    : model.primaryPhoto
      ? [model.primaryPhoto]
      : [];

  const [, waQrDataUrl, loadedPhotos] = await Promise.all([
    loadOfficialBrandLogoImage(),
    includeWhatsappQr && model.whatsappContactUrl
      ? generateTruckQrCodeDataUrl(model.whatsappContactUrl, isFastPreview ? 180 : 320)
      : Promise.resolve(null),
    Promise.all(candidateUrls.map((u) => loadRawPhotoImage(u))),
  ]);

  const waQrImg = waQrDataUrl ? await loadRawPhotoImage(waQrDataUrl) : null;
  const validPhotos = loadedPhotos.filter((img): img is HTMLImageElement => Boolean(img));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    releaseCanvasMemory(canvas);
    throw new Error('Não foi possível inicializar o motor visual 3D no navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(resScale, resScale);

  // 1. STANDARDIZED SOCIAL-MEDIA STAGE & AUTO-CENTERED TRUCK RECREATION
  drawFullBleedTruckStage(ctx, validPhotos[0] || null, W, H, options);

  // Smart vehicle title parts for defaults
  const smartTitle = buildSmartVehicleTitleParts({
    marca: truck.marca,
    modelo: truck.modelo,
    titulo: model.vehicleTitle,
    tracao: truck.tracao,
    ano_fabricacao: truck.ano_fabricacao,
    ano_modelo: truck.ano_modelo,
  });

  // Resolve customizable 3D sticker texts
  const topLine1 = sanitizePdfText(options.stickerTopLine1?.trim() || 'OPORTUNIDADE').toLocaleUpperCase('pt-BR');
  const topLine2 = sanitizePdfText(options.stickerTopLine2?.trim() || 'EM MÃOS').toLocaleUpperCase('pt-BR');
  const topRibbon = sanitizePdfText(
    options.stickerTopRibbon?.trim() ||
      options.customHeroHighlightTop?.trim() ||
      'OPORTUNIDADE DE NEGÓCIO'
  ).toLocaleUpperCase('pt-BR');

  const sealTop = sanitizePdfText(options.stickerRoundSealTop?.trim() || 'GRUPOS').toLocaleUpperCase('pt-BR');
  const sealBottom = sanitizePdfText(
    options.stickerRoundSealBottom?.trim() || 'ENVIO RÁPIDO'
  ).toLocaleUpperCase('pt-BR');

  const brandLine = sanitizePdfText(
    options.stickerBrandLine?.trim() || smartTitle.brandDisplayName || truck.marca || 'CAMINHÃO'
  ).toLocaleUpperCase('pt-BR');

  // Strip leading brand from modelTitle so Brand is on Line 1 and Model is on Line 2
  const rawModelOnly = (() => {
    if (options.stickerModelLine?.trim()) return options.stickerModelLine.trim();
    const full = (smartTitle.modelTitle || truck.modelo || model.vehicleTitle).trim();
    const bLower = brandLine.toLowerCase();
    if (full.toLowerCase().startsWith(bLower)) {
      const stripped = full.slice(brandLine.length).trim();
      if (stripped) return stripped;
    }
    return truck.modelo?.trim() || full;
  })();
  const modelLine = sanitizePdfText(rawModelOnly).toLocaleUpperCase('pt-BR');

  const defaultModelTag = [
    truck.carroceria && truck.carroceria !== 'Outra' ? truck.carroceria : '',
    truck.tracao || '',
  ]
    .filter(Boolean)
    .join(' · ') || 'PRONTO PARA RODAR';
  const modelTag = sanitizePdfText(
    options.stickerModelTag !== undefined ? options.stickerModelTag : defaultModelTag
  ).toLocaleUpperCase('pt-BR');

  // 2. TOP-CENTER 3D CREST STICKER ("OPORTUNIDADE / EM MÃOS / OPORTUNIDADE DE NEGÓCIO")
  // Positioned in the Top Header Zone (y = 18..190) so the central truck stage (y = 198..768) is 100% open!
  if (includeOpportunityBadge) {
    const crestY = sizeId === 'stories_9_16' ? 36 : 18;
    const crestScale = sizeId === 'quadrado_1_1' ? 0.78 : 0.88;
    const crestCx = sizeId === 'quadrado_1_1' ? W * 0.525 : W * 0.51;
    drawTopOpportunityCrestSticker(
      ctx,
      crestCx,
      crestY,
      topLine1,
      topLine2,
      topRibbon,
      fontStack,
      crestScale
    );
  }

  // 3. TOP-RIGHT CIRCULAR 3D SEAL STICKER ("• GRUPOS • / ENVIO RÁPIDO")
  if (includeRoundSeal) {
    const sealR = sizeId === 'quadrado_1_1' ? 80 : 90;
    const sealCx = W - 26 - sealR;
    const sealCy = sizeId === 'stories_9_16' ? 148 : 112;
    drawCircularFastSendSealSticker(ctx, sealCx, sealCy, sealR, sealTop, sealBottom, fontStack);
  }

  // 4. TOP-LEFT TILTED (-4.2°) 3D BRAND & MODEL PLAQUE STICKER
  // Placed in the top-left sky corner (y = 34..164) so it never covers the left side of the truck!
  const plaqueW = sizeId === 'quadrado_1_1' ? 256 : 284;
  const plaqueH = sizeId === 'quadrado_1_1' ? 128 : 140;
  const plaqueX = 24;
  const plaqueY = sizeId === 'stories_9_16' ? 225 : 34;
  drawTiltedModelPlaqueSticker(
    ctx,
    plaqueX,
    plaqueY,
    plaqueW,
    plaqueH,
    brandLine,
    modelLine,
    modelTag,
    fontStack
  );

  // Optional extra photo mini-stickers if gallery > 1
  if (validPhotos.length > 1) {
    const extraPhotos = validPhotos.slice(1, 3);
    const thumbW = 160;
    const thumbH = 104;
    const thumbX = W - 34 - thumbW;
    let thumbY = (sizeId === 'stories_9_16' ? 380 : 352);
    extraPhotos.forEach((extraImg) => {
      drawCleanFramedPhoto(ctx, extraImg, thumbX, thumbY, thumbW, thumbH, 16, 4.5);
      thumbY += thumbH + 12;
    });
  }

  // 5. BOTTOM-CENTER 3D WHATSAPP CTA BAR
  const bottomY = H - (sizeId === 'stories_9_16' ? 116 : 96);
  const waBarH = sizeId === 'quadrado_1_1' ? 68 : 74;
  const waBarW = Math.round(W * 0.68);
  const waBarX = Math.round((W - waBarW) / 2);
  const ctaText = sanitizePdfText(
    options.stickerCtaText?.trim() || 'FALE CONOSCO · ENVIAR MENSAGEM'
  ).toLocaleUpperCase('pt-BR');
  drawBottomWhatsapp3DBarSticker(ctx, waBarX, bottomY, waBarW, waBarH, ctaText, waQrImg, fontStack);

  // 6. BOTTOM-LEFT 4 STACKED 3D DIE-CUT FEATURE PILLS
  const pillH = sizeId === 'quadrado_1_1' ? 40 : 43;
  const pillGap = 11;
  const pillMaxW = Math.round(W * 0.56);

  const yearPillText = sanitizePdfText(
    options.stickerPill1?.trim() ||
      `ANO: ${truck.ano_fabricacao || ''} / ${truck.ano_modelo || ''}`
  ).toLocaleUpperCase('pt-BR');
  const redPillText = sanitizePdfText(
    options.stickerPill2?.trim() || 'MECÂNICA OK · TRABALHANDO'
  ).toLocaleUpperCase('pt-BR');
  const pill3Default =
    truck.cambio && truck.cambio !== 'Não informado'
      ? `${truck.cambio} · ${truck.combustivel || 'DIESEL'}`
      : 'RODOAR · CLIMATIZADOR';
  const pill3Text = sanitizePdfText(
    options.stickerPill3?.trim() || pill3Default
  ).toLocaleUpperCase('pt-BR');
  const pill4Default =
    Number.isFinite(truck.quilometragem) && truck.quilometragem > 0
      ? `${truck.quilometragem.toLocaleString('pt-BR')} KM · PRONTO PARA RODAR`
      : 'BOM DE PNEUS · PRONTO PARA RODAR';
  const pill4Text = sanitizePdfText(
    options.stickerPill4?.trim() || pill4Default
  ).toLocaleUpperCase('pt-BR');

  const pillsToDraw: Array<{ text: string; variant: 'gold_award' | 'red_gear' | 'navy_check' }> = [];
  if (includeYearBadge && yearPillText) {
    pillsToDraw.push({ text: yearPillText, variant: 'gold_award' });
  }
  if (includeSpecsBadges) {
    if (redPillText) pillsToDraw.push({ text: redPillText, variant: 'red_gear' });
    if (pill3Text) pillsToDraw.push({ text: pill3Text, variant: 'navy_check' });
    if (pill4Text) pillsToDraw.push({ text: pill4Text, variant: 'navy_check' });
  }

  const stackTotalH =
    pillsToDraw.length * pillH + Math.max(0, pillsToDraw.length - 1) * pillGap;
  const stackStartY = bottomY - 22 - stackTotalH;

  pillsToDraw.forEach((p, idx) => {
    drawLeftFeaturePillSticker(
      ctx,
      36,
      stackStartY + idx * (pillH + pillGap),
      pillH,
      pillMaxW,
      p.text,
      p.variant,
      fontStack
    );
  });

  // 7. BOTTOM-RIGHT 3D GOLD-BEVELED NAVY PRICE PLAQUE STICKER
  const priceBoxW = sizeId === 'quadrado_1_1' ? 332 : 352;
  const priceBoxH = sizeId === 'quadrado_1_1' ? 124 : 134;
  const priceBoxX = W - 36 - priceBoxW;
  const priceBoxY = bottomY - 28 - priceBoxH;

  const priceTopLabel = sanitizePdfText(options.stickerPriceLabel?.trim() || 'VALOR:').toLocaleUpperCase('pt-BR');
  const priceMainText = includePrice
    ? sanitizePdfText(options.stickerPriceCustomValue?.trim() || priceSummary.priceText)
    : 'SOB CONSULTA';
  const priceSubline = sanitizePdfText(
    options.stickerPriceSubline?.trim() ||
      (includePrice ? 'OU SOB CONSULTA · ACEITA PROPOSTA' : 'CONSULTE VALOR · ACEITA PROPOSTA')
  ).toLocaleUpperCase('pt-BR');
  const priceBottomTag = sanitizePdfText(
    options.stickerPriceBottomTag !== undefined
      ? options.stickerPriceBottomTag
      : 'PRONTA ENTREGA · ENVIO IMEDIATO'
  ).toLocaleUpperCase('pt-BR');

  drawBottomRightPricePlaqueSticker(
    ctx,
    priceBoxX,
    priceBoxY,
    priceBoxW,
    priceBoxH,
    priceTopLabel,
    priceMainText,
    priceSubline,
    priceBottomTag,
    fontStack
  );

  return { canvas, model, width: outW, height: outH };
}

