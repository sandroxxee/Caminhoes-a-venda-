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
    const mismatch = Math.max(srcAspect / dstAspect, dstAspect / srcAspect);

    if (mismatch > 1.58) {
      // Soft blurred backdrop + 100% uncropped vehicle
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
        sy = (srcH - sh) * 0.48;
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
    const padX = 26;
    const contentW = W - padX * 2;
    const headerH = 128;

    drawUniversalHeader(ctx, logoImg, W, headerH, padX, options.customHeaderTitle, fontStack, true);

    const titleY = headerH + 28;
    drawTitleRow(titleY, padX, 30);

    // 1 + 2/3 Photo Showcase (optimized aspect ratio for 3 crisp photos)
    const photoY = titleY + 28;
    const photoH = 362;
    const pGap = 12;
    if (validPhotos.length <= 1) {
      drawCleanFramedPhoto(ctx, validPhotos[0] || null, padX, photoY, contentW, photoH, 18, 4);
      drawHeroHighlightRibbon(ctx, padX, photoY, contentW, photoH, 18, 4, heroTopText, heroBottomText, fontStack);
    } else {
      const sidePhotos = validPhotos.slice(1, 4);
      const heroW = Math.round(contentW * (sidePhotos.length <= 2 ? 0.64 : 0.70));
      const sideX = padX + heroW + pGap;
      const sideW = contentW - heroW - pGap;
      drawCleanFramedPhoto(ctx, validPhotos[0], padX, photoY, heroW, photoH, 18, 4);
      drawHeroHighlightRibbon(ctx, padX, photoY, heroW, photoH, 18, 4, heroTopText, heroBottomText, fontStack);

      const subH = (photoH - pGap * (sidePhotos.length - 1)) / sidePhotos.length;
      sidePhotos.forEach((img, idx) => {
        drawCleanFramedPhoto(ctx, img, sideX, photoY + idx * (subH + pGap), sideW, subH, 12, 3.5);
      });
    }

    // Compact 3x2 Floating White Ficha Técnica Card (6 essential specs)
    const specY = photoY + photoH + 12;
    const specH = 216;
    drawUniversalSpecCard(ctx, padX, specY, contentW, specH, model.universalSpecItems, 3, 2, fontStack, 0.76);

    // Dual Slanted CTA Band
    const trustH = 46;
    const goldH = 72;
    const ctaY = specY + specH + 12;
    const ctaH = Math.max(106, H - trustH - goldH - ctaY - 12);
    drawDualCtaBand(ctx, padX, ctaY, contentW, ctaH, includePrice, priceText, phoneText, waSubtitle, waQrImg, fontStack, false);

    drawUniversalFooter(ctx, W, H, trustH, goldH, fontStack);
  }

  return { canvas, model, width: outW, height: outH };
}
