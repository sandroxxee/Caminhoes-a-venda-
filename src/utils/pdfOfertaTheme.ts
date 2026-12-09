import type { jsPDF as JsPDFType } from 'jspdf';
import { releaseCanvasMemory } from './memoryOptimization';
import { drawPdfIcon, type RgbColor } from './pdfDatasheetTheme';

/**
 * Official studio brand logo asset path (transparent PNG with sculpted 3D truck + golden swoosh).
 * Used directly across the live modal preview, PNG/JPG exports, Mobile PDF, and A4 PDF —
 * replacing crude procedural canvas drawings with crisp agency-grade artwork.
 */
export const OFFICIAL_BRAND_LOGO_PATH = '/assets/brand-logo-3d-sticker.webp';
const OFFICIAL_BRAND_LOGO_FALLBACK_PATH = '/assets/brand-logo-3d-sticker.png';

/**
 * Exact millimeter geometry for the A4 commercial datasheet (210 x 297 mm).
 * Shared 1-to-1 between the 200-DPI Canvas poster plate and the jsPDF vector text/photo overlay
 * so gradients, glass cards, photos, and crisp vector typography align to the sub-millimeter.
 */
export const OFERTA_A4_W = 210;
export const OFERTA_A4_H = 297;
export const OFERTA_MARGIN = 9;
export const OFERTA_CONTENT_W = OFERTA_A4_W - OFERTA_MARGIN * 2; // 192 mm

export const OFERTA_LAYOUT = {
  // Band 1: Top Masthead (0 .. 31 mm)
  mastheadBottomY: 31,
  // Band 2: Vehicle Title + Sapphire Price Showcase (34 .. 53 mm)
  titleBandTopY: 34,
  titleBandH: 19,
  priceRibbonX: 124,
  // Band 3: 1 + 4 Bento Photo Showcase (56 .. 128 mm)
  photoTopY: 56,
  photoH: 72,
  // Band 4: Technical Specs Section Header (132 .. 140 mm)
  specHeaderY: 132,
  specHeaderH: 8,
  // Band 5: 3 x 4 Frosted-Glass Spec Cards (142 .. 204 mm)
  specGridTopY: 142,
  specCols: 3,
  specColGap: 3.5,
  specRowGap: 2.8,
  specCardH: 13.4,
  // Band 6: Advertiser Description Glass Box (208 .. 241 mm)
  descHeaderY: 208,
  descBoxTopY: 215,
  descBoxH: 25,
  // Band 7: Signature Green WhatsApp CTA Band (244.5 .. 271.5 mm)
  waBandTopY: 244.5,
  waBandH: 27,
  // Band 8: Clean Trust Footer (276 .. 297 mm)
  footerRowY: 282.5,
  bottomWaveTopY: 289,
} as const;

export const OFERTA_COLORS = {
  navyDeep: [3, 10, 26] as RgbColor,
  navyCard: [12, 28, 60] as RgbColor,
  navyCardBorder: [148, 163, 184] as RgbColor,
  cobaltGlow: [29, 78, 216] as RgbColor,
  skyFlare: [56, 189, 248] as RgbColor,
  goldBright: [251, 191, 36] as RgbColor,
  goldDeep: [217, 119, 6] as RgbColor,
  white: [255, 255, 255] as RgbColor,
  inkDark: [10, 17, 34] as RgbColor,
  waGreen: [34, 197, 94] as RgbColor,
} as const;

export interface OfertaPhotoSlot {
  x: number;
  y: number;
  w: number;
  h: number;
  aspectRatio: number;
  role: 'hero' | 'secondary';
}

/**
 * Computes the exact 1+4 Bento photo geometry matching the modern datasheet layout.
 * Adapts gracefully for 1, 2, 3, 4, or 5+ vehicle photos with zero stretching.
 */
export function computeOfertaPhotoSlots(photoCount: number): OfertaPhotoSlot[] {
  const count = Math.max(0, Math.min(5, photoCount));
  if (count === 0) return [];

  const x0 = OFERTA_MARGIN;
  const y0 = OFERTA_LAYOUT.photoTopY;
  const totalW = OFERTA_CONTENT_W;
  const totalH = OFERTA_LAYOUT.photoH;
  const gap = 2.8;

  if (count === 1) {
    return [
      {
        x: x0,
        y: y0,
        w: totalW,
        h: totalH,
        aspectRatio: totalW / totalH,
        role: 'hero',
      },
    ];
  }

  const heroW = totalW * 0.59;
  const rightX = x0 + heroW + gap;
  const rightW = totalW - heroW - gap;

  const slots: OfertaPhotoSlot[] = [
    {
      x: x0,
      y: y0,
      w: heroW,
      h: totalH,
      aspectRatio: heroW / totalH,
      role: 'hero',
    },
  ];

  if (count === 2) {
    slots.push({
      x: rightX,
      y: y0,
      w: rightW,
      h: totalH,
      aspectRatio: rightW / totalH,
      role: 'secondary',
    });
    return slots;
  }

  if (count === 3) {
    const subH = (totalH - gap) / 2;
    for (let i = 0; i < 2; i++) {
      slots.push({
        x: rightX,
        y: y0 + i * (subH + gap),
        w: rightW,
        h: subH,
        aspectRatio: rightW / subH,
        role: 'secondary',
      });
    }
    return slots;
  }

  const subH = (totalH - gap) / 2;
  const cellW = (rightW - gap) / 2;

  if (count === 4) {
    slots.push({
      x: rightX,
      y: y0,
      w: rightW,
      h: subH,
      aspectRatio: rightW / subH,
      role: 'secondary',
    });
    slots.push({
      x: rightX,
      y: y0 + subH + gap,
      w: cellW,
      h: subH,
      aspectRatio: cellW / subH,
      role: 'secondary',
    });
    slots.push({
      x: rightX + cellW + gap,
      y: y0 + subH + gap,
      w: cellW,
      h: subH,
      aspectRatio: cellW / subH,
      role: 'secondary',
    });
    return slots;
  }

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      slots.push({
        x: rightX + c * (cellW + gap),
        y: y0 + r * (subH + gap),
        w: cellW,
        h: subH,
        aspectRatio: cellW / subH,
        role: 'secondary',
      });
    }
  }
  return slots;
}

/**
 * Applies a subtle 3x3 unsharp-mask clarity pass on canvas ImageData so truck grilles,
 * chrome details, headlights, and body lines look crisp.
 */
function applySubtleUnsharpMask(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount = 0.2
): void {
  if (width < 40 || height < 40 || amount <= 0) return;
  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const src = imgData.data;
    const copy = new Uint8ClampedArray(src);
    const stride = width * 4;

    for (let y = 1; y < height - 1; y++) {
      const rowOffset = y * stride;
      for (let x = 1; x < width - 1; x++) {
        const i = rowOffset + x * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[i + c];
          const avg =
            (copy[i - 4 + c] +
              copy[i + 4 + c] +
              copy[i - stride + c] +
              copy[i + stride + c]) *
            0.25;
          const sharpened = center + (center - avg) * amount;
          src[i + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Gracefully skip if canvas is tainted or memory-constrained
  }
}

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

let cachedBrandLogoImgPromise: Promise<HTMLImageElement | null> | null = null;
let cachedBrandLogoDataUrlPromise: Promise<string | null> | null = null;

/**
 * Loads the official transparent studio 3D brand logo PNG once and caches it
 * so Canvas image exports and previews render the exact real logo cleanly.
 */
export function loadOfficialBrandLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  if (cachedBrandLogoImgPromise) return cachedBrandLogoImgPromise;

  cachedBrandLogoImgPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let triedFallback = false;
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (!triedFallback) {
        triedFallback = true;
        img.src = OFFICIAL_BRAND_LOGO_FALLBACK_PATH;
        return;
      }
      cachedBrandLogoImgPromise = null;
      resolve(null);
    };
    img.src = OFFICIAL_BRAND_LOGO_PATH;
  });
  return cachedBrandLogoImgPromise;
}

/**
 * Loads the official studio brand logo as a crisp PNG data URL for jsPDF embedding.
 */
export async function loadOfficialBrandLogoDataUrl(): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  if (cachedBrandLogoDataUrlPromise) return cachedBrandLogoDataUrlPromise;

  cachedBrandLogoDataUrlPromise = (async () => {
    const img = await loadOfficialBrandLogoImage();
    if (!img) {
      cachedBrandLogoDataUrlPromise = null;
      return null;
    }
    try {
      const size = 420;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        releaseCanvasMemory(canvas);
        return null;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
      const url = canvas.toDataURL('image/png');
      releaseCanvasMemory(canvas);
      return url;
    } catch {
      return null;
    }
  })();

  return cachedBrandLogoDataUrlPromise;
}

/**
 * Draws the official studio 3D brand logo onto a 2D canvas with contain aspect-fit
 * and subtle luminous ambient halo.
 */
export function drawOfficialBrandLogoOnCanvas(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  if (!logoImg || logoImg.naturalWidth <= 0 || logoImg.naturalHeight <= 0) return;
  ctx.save();
  const scale = Math.min(w / logoImg.naturalWidth, h / logoImg.naturalHeight);
  const dw = logoImg.naturalWidth * scale;
  const dh = logoImg.naturalHeight * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.shadowColor = 'rgba(56, 189, 248, 0.25)';
  ctx.shadowBlur = 18;
  ctx.drawImage(logoImg, dx, dy, dw, dh);
  ctx.restore();
}

/**
 * Returns the static asset path for UI components (instant load, zero procedural doodle).
 */
export function renderFinishedOfertaTruckLogoDataUrl(): string | null {
  return OFFICIAL_BRAND_LOGO_PATH;
}

/**
 * High-resolution automotive photo pipeline:
 * - Crisp framing (smart chassis-centered cover or blurred dark showroom contain)
 * - Subtle studio clarity unsharp-mask pass
 * - Refined rounded corners with delicate translucent rim (NO thick harsh white chalk frame!)
 */
export async function loadEnhancedOfertaPhotoDataUrl(
  url: string | undefined,
  targetAspectRatio: number,
  isHero: boolean,
  timeoutMs = 7000,
  options?: { accentGoldRim?: boolean; maxWidthOverride?: number }
): Promise<string | null> {
  if (!url) return null;

  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    if (url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg')) {
      return url;
    }
    return null;
  }

  const maxWidth = options?.maxWidthOverride ?? (isHero ? 1440 : 760);
  const quality = isHero ? 0.93 : 0.89;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: string | null) => {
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
      img.onload = () => {
        try {
          const srcW = Math.max(1, img.naturalWidth);
          const srcH = Math.max(1, img.naturalHeight);
          const srcAspect = srcW / srcH;

          const outW = Math.min(maxWidth, Math.max(isHero ? 720 : 420, srcW));
          const outH = Math.max(1, Math.round(outW / Math.max(0.45, targetAspectRatio)));

          const canvas = document.createElement('canvas');
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            releaseCanvasMemory(canvas);
            finish(null);
            return;
          }

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';

          // Blend outer corners cleanly into midnight navy canvas
          ctx.fillStyle = '#040d21';
          ctx.fillRect(0, 0, outW, outH);

          const cornerR = Math.round(outW * (isHero ? 0.026 : 0.055));
          const borderPx = Math.max(2, Math.round(outW * (isHero ? 0.0022 : 0.0045)));

          ctx.save();
          traceRoundedRect(
            ctx,
            borderPx,
            borderPx,
            outW - borderPx * 2,
            outH - borderPx * 2,
            Math.max(4, cornerR - borderPx)
          );
          ctx.clip();

          const aspectMismatch = Math.max(
            srcAspect / targetAspectRatio,
            targetAspectRatio / srcAspect
          );

          if (aspectMismatch > 1.52) {
            ctx.save();
            try {
              ctx.filter = 'blur(20px) brightness(0.4) saturate(1.15)';
            } catch {
              // ignore unsupported filter
            }
            const bgScale = Math.max(outW / srcW, outH / srcH) * 1.1;
            const bgW = srcW * bgScale;
            const bgH = srcH * bgScale;
            ctx.drawImage(img, (outW - bgW) / 2, (outH - bgH) / 2, bgW, bgH);
            ctx.restore();

            ctx.save();
            try {
              ctx.filter = 'contrast(1.05) saturate(1.08) brightness(1.01)';
            } catch {
              // ignore
            }
            const innerW = outW - borderPx * 2;
            const innerH = outH - borderPx * 2;
            const containScale = Math.min(innerW / srcW, innerH / srcH);
            const drawW = Math.round(srcW * containScale);
            const drawH = Math.round(srcH * containScale);
            const drawX = Math.round((outW - drawW) / 2);
            const drawY = Math.round((outH - drawH) / 2);
            ctx.drawImage(img, drawX, drawY, drawW, drawH);
            ctx.restore();
          } else {
            let cropX = 0;
            let cropY = 0;
            let cropW = srcW;
            let cropH = srcH;
            if (srcAspect > targetAspectRatio) {
              cropW = srcH * targetAspectRatio;
              cropX = (srcW - cropW) / 2;
            } else if (srcAspect < targetAspectRatio) {
              cropH = srcW / targetAspectRatio;
              cropY = (srcH - cropH) * 0.48;
            }

            ctx.save();
            try {
              ctx.filter = 'contrast(1.05) saturate(1.08) brightness(1.01)';
            } catch {
              // ignore
            }
            ctx.drawImage(
              img,
              cropX,
              cropY,
              cropW,
              cropH,
              borderPx,
              borderPx,
              outW - borderPx * 2,
              outH - borderPx * 2
            );
            ctx.restore();
          }

          applySubtleUnsharpMask(ctx, outW, outH, isHero ? 0.18 : 0.14);

          ctx.restore();

          // Subtle glass rim (delicate translucent white or subtle gold highlight)
          traceRoundedRect(
            ctx,
            borderPx * 0.5,
            borderPx * 0.5,
            outW - borderPx,
            outH - borderPx,
            cornerR
          );
          ctx.strokeStyle = options?.accentGoldRim
            ? 'rgba(251, 191, 36, 0.85)'
            : 'rgba(226, 232, 240, 0.34)';
          ctx.lineWidth = borderPx;
          ctx.stroke();

          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          releaseCanvasMemory(canvas);
          finish(dataUrl);
        } catch {
          finish(null);
        }
      };
      img.onerror = () => finish(null);
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

/**
 * Renders the 200-DPI (1654 x 2339 px) refined midnight-navy & sapphire-glass A4 backdrop:
 * - Deep automotive navy with soft royal-blue studio blooms (no garish yellow cages)
 * - Clean frosted-glass spec tiles (zero underlines!)
 * - Luminous sapphire-blue price card (matching the signature mobile style)
 * - Signature vibrant emerald-green WhatsApp CTA pill
 * - Subtle diagonal gold corner accent
 */
export function renderOfertaA4BackdropDataUrl(hasNotes = false): string | null {
  if (typeof document === 'undefined') return null;

  try {
    const W = 1654; // 200 DPI A4 width (210 mm)
    const H = 2339; // 200 DPI A4 height (297 mm)
    const mm = (val: number) => (val / OFERTA_A4_W) * W;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      releaseCanvasMemory(canvas);
      return null;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. Deep Midnight Automotive Navy Backdrop
    const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0, '#030b1d');
    baseGrad.addColorStop(0.28, '#07193d');
    baseGrad.addColorStop(0.62, '#041028');
    baseGrad.addColorStop(1, '#020816');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    const drawRadialGlow = (
      cx: number,
      cy: number,
      radius: number,
      innerColor: string,
      outerColor = 'rgba(7, 22, 54, 0)'
    ) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      g.addColorStop(0, innerColor);
      g.addColorStop(1, outerColor);
      ctx.fillStyle = g;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    };

    drawRadialGlow(mm(34), mm(18), mm(68), 'rgba(37, 99, 235, 0.36)');
    drawRadialGlow(mm(170), mm(24), mm(64), 'rgba(29, 78, 216, 0.28)');
    drawRadialGlow(mm(105), mm(98), mm(105), 'rgba(37, 99, 235, 0.22)');
    drawRadialGlow(mm(105), mm(252), mm(95), 'rgba(16, 185, 129, 0.12)');

    // 2. Sleek subtle horizon accent arc below header
    const topArcGrad = ctx.createLinearGradient(0, mm(31), W, mm(31));
    topArcGrad.addColorStop(0, 'rgba(251, 191, 36, 0.92)');
    topArcGrad.addColorStop(0.45, 'rgba(253, 224, 71, 0.72)');
    topArcGrad.addColorStop(0.82, 'rgba(56, 189, 248, 0.45)');
    topArcGrad.addColorStop(1, 'rgba(37, 99, 235, 0.15)');

    ctx.beginPath();
    ctx.moveTo(0, mm(31.4));
    ctx.bezierCurveTo(mm(65), mm(29.2), mm(140), mm(29.8), W, mm(30.6));
    ctx.lineTo(W, mm(31.8));
    ctx.bezierCurveTo(mm(140), mm(31.0), mm(65), mm(30.7), 0, mm(32.9));
    ctx.closePath();
    ctx.fillStyle = topArcGrad;
    ctx.fill();

    // 3. Luminous Sapphire-Blue Price Card (right of title band)
    const prX = mm(OFERTA_LAYOUT.priceRibbonX);
    const prY = mm(OFERTA_LAYOUT.titleBandTopY);
    const prW = mm(OFERTA_A4_W - OFERTA_MARGIN - OFERTA_LAYOUT.priceRibbonX);
    const prH = mm(OFERTA_LAYOUT.titleBandH);

    ctx.save();
    ctx.shadowColor = 'rgba(29, 78, 216, 0.4)';
    ctx.shadowBlur = 24;
    const priceGrad = ctx.createLinearGradient(prX, prY, prX + prW, prY + prH);
    priceGrad.addColorStop(0, '#0d3178');
    priceGrad.addColorStop(0.55, '#1346a8');
    priceGrad.addColorStop(1, '#082052');
    traceRoundedRect(ctx, prX, prY, prW, prH, mm(3.6));
    ctx.fillStyle = priceGrad;
    ctx.fill();
    ctx.restore();

    traceRoundedRect(ctx, prX, prY, prW, prH, mm(3.6));
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.38)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 4. 12 Clean Frosted-Glass Spec Cards (ZERO yellow borders, ZERO underlines!)
    const specColW = (OFERTA_CONTENT_W - OFERTA_LAYOUT.specColGap * 2) / 3;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const cx = mm(OFERTA_MARGIN + c * (specColW + OFERTA_LAYOUT.specColGap));
        const cy = mm(
          OFERTA_LAYOUT.specGridTopY + r * (OFERTA_LAYOUT.specCardH + OFERTA_LAYOUT.specRowGap)
        );
        const cw = mm(specColW);
        const ch = mm(OFERTA_LAYOUT.specCardH);

        const cardGrad = ctx.createLinearGradient(cx, cy, cx, cy + ch);
        cardGrad.addColorStop(0, 'rgba(18, 41, 86, 0.78)');
        cardGrad.addColorStop(1, 'rgba(8, 21, 48, 0.86)');
        traceRoundedRect(ctx, cx, cy, cw, ch, mm(3.0));
        ctx.fillStyle = cardGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Soft sky-tinted icon container
        traceRoundedRect(ctx, cx + mm(2.2), cy + mm(2.0), mm(9.4), ch - mm(4.0), mm(2.0));
        ctx.fillStyle = 'rgba(56, 189, 248, 0.11)';
        ctx.fill();
      }
    }

    // 5. Refined Dark-Glass Description Card (harmonious dark surface, no jarring white slap)
    const descBoxTopY = mm(OFERTA_LAYOUT.descBoxTopY);
    const descBoxH = mm(hasNotes ? OFERTA_LAYOUT.descBoxH - 1.5 : OFERTA_LAYOUT.descBoxH);
    const descGrad = ctx.createLinearGradient(
      mm(OFERTA_MARGIN),
      descBoxTopY,
      mm(OFERTA_MARGIN),
      descBoxTopY + descBoxH
    );
    descGrad.addColorStop(0, 'rgba(16, 36, 76, 0.82)');
    descGrad.addColorStop(1, 'rgba(8, 20, 46, 0.9)');
    traceRoundedRect(ctx, mm(OFERTA_MARGIN), descBoxTopY, mm(OFERTA_CONTENT_W), descBoxH, mm(3.2));
    ctx.fillStyle = descGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 6. Signature Vibrant Green WhatsApp Pill CTA Container
    const waX = mm(OFERTA_MARGIN);
    const waY = mm(OFERTA_LAYOUT.waBandTopY);
    const waW = mm(OFERTA_CONTENT_W);
    const waH = mm(OFERTA_LAYOUT.waBandH);

    ctx.save();
    ctx.shadowColor = 'rgba(34, 197, 94, 0.35)';
    ctx.shadowBlur = 28;
    const waPillGrad = ctx.createLinearGradient(waX, waY, waX, waY + waH);
    waPillGrad.addColorStop(0, '#25d366');
    waPillGrad.addColorStop(0.55, '#19b252');
    waPillGrad.addColorStop(1, '#128c45');
    traceRoundedRect(ctx, waX, waY, waW, waH, mm(5.2));
    ctx.fillStyle = waPillGrad;
    ctx.fill();
    ctx.restore();

    traceRoundedRect(ctx, waX, waY, waW, waH, mm(5.2));
    ctx.strokeStyle = 'rgba(187, 247, 208, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Clean white WhatsApp ring icon on the left inside the green pill
    const waCx = waX + mm(15.5);
    const waCy = waY + waH / 2;
    const waR = mm(7.8);
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = mm(1.6);
    ctx.beginPath();
    ctx.arc(waCx, waCy, waR, 0.35, Math.PI * 1.85);
    ctx.stroke();
    // Speech tail
    ctx.beginPath();
    ctx.moveTo(waCx - waR * 0.72, waCy + waR * 0.56);
    ctx.lineTo(waCx - waR * 1.02, waCy + waR * 1.02);
    ctx.lineTo(waCx - waR * 0.32, waCy + waR * 0.88);
    ctx.stroke();
    // White phone handset inside
    ctx.lineWidth = mm(1.8);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(waCx + mm(1.6), waCy - mm(1.6), mm(4.1), Math.PI * 0.55, Math.PI * 1.05);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(waCx - mm(2.2), waCy - mm(2.3), mm(1.2), 0, Math.PI * 2);
    ctx.arc(waCx + mm(2.2), waCy + mm(2.1), mm(1.2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 7. Subtle Hairline Trust Footer Rule + Sleek Diagonal Gold Corner Accent
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(mm(OFERTA_MARGIN), mm(276.2), mm(OFERTA_CONTENT_W), 1.6);

    // Subtle sleek gold diagonal corner bars at bottom-right (matches mobile reference)
    const accentY = mm(289.5);
    const stripeGrad = ctx.createLinearGradient(mm(174), accentY, W, H);
    stripeGrad.addColorStop(0, '#fbbf24');
    stripeGrad.addColorStop(1, '#d97706');
    ctx.fillStyle = stripeGrad;
    ctx.beginPath();
    ctx.moveTo(mm(178), H);
    ctx.lineTo(mm(186), accentY);
    ctx.lineTo(mm(197), accentY);
    ctx.lineTo(mm(189), H);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(mm(192.5), H);
    ctx.lineTo(mm(200.5), accentY);
    ctx.lineTo(mm(205), accentY);
    ctx.lineTo(mm(197), H);
    ctx.closePath();
    ctx.fill();

    const dataUrl = canvas.toDataURL('image/jpeg', 0.93);
    releaseCanvasMemory(canvas);
    return dataUrl;
  } catch {
    return null;
  }
}

/**
 * Pure jsPDF vector fallback for headless Node.js execution (used by automated tests when Canvas is unavailable).
 * Preserves the refined Midnight Navy + Sapphire Glass + Emerald WhatsApp structure.
 */
export function drawOfertaVectorBackdropFallback(doc: JsPDFType, hasNotes = false): void {
  const pageW = OFERTA_A4_W;
  const pageH = OFERTA_A4_H;

  // Base midnight navy
  doc.setFillColor(...OFERTA_COLORS.navyDeep);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Sleek top horizon rule
  doc.setFillColor(...OFERTA_COLORS.goldBright);
  doc.rect(0, 31.2, pageW, 1.0, 'F');

  // Top-left icon fallback in headless Node
  drawPdfIcon(doc, 'truckFront', 10, 6, 18, OFERTA_COLORS.white);

  // Sapphire price showcase card
  doc.setFillColor(16, 62, 152);
  doc.setDrawColor(125, 211, 252);
  doc.setLineWidth(0.35);
  doc.roundedRect(
    OFERTA_LAYOUT.priceRibbonX,
    OFERTA_LAYOUT.titleBandTopY,
    pageW - OFERTA_MARGIN - OFERTA_LAYOUT.priceRibbonX,
    OFERTA_LAYOUT.titleBandH,
    3.2,
    3.2,
    'FD'
  );

  // 12 Frosted-glass spec card frames (subtle slate border, zero underlines)
  const specColW = (OFERTA_CONTENT_W - OFERTA_LAYOUT.specColGap * 2) / 3;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const cx = OFERTA_MARGIN + c * (specColW + OFERTA_LAYOUT.specColGap);
      const cy =
        OFERTA_LAYOUT.specGridTopY + r * (OFERTA_LAYOUT.specCardH + OFERTA_LAYOUT.specRowGap);
      doc.setFillColor(...OFERTA_COLORS.navyCard);
      doc.setDrawColor(71, 85, 105);
      doc.setLineWidth(0.25);
      doc.roundedRect(cx, cy, specColW, OFERTA_LAYOUT.specCardH, 2.8, 2.8, 'FD');
    }
  }

  // Dark-glass description box
  doc.setFillColor(12, 28, 60);
  doc.setDrawColor(71, 85, 105);
  doc.roundedRect(
    OFERTA_MARGIN,
    OFERTA_LAYOUT.descBoxTopY,
    OFERTA_CONTENT_W,
    hasNotes ? OFERTA_LAYOUT.descBoxH - 1.5 : OFERTA_LAYOUT.descBoxH,
    2.8,
    2.8,
    'FD'
  );

  // Signature green WhatsApp CTA pill
  doc.setFillColor(25, 178, 82);
  doc.roundedRect(
    OFERTA_MARGIN,
    OFERTA_LAYOUT.waBandTopY,
    OFERTA_CONTENT_W,
    OFERTA_LAYOUT.waBandH,
    5.0,
    5.0,
    'F'
  );
  drawPdfIcon(
    doc,
    'whatsapp',
    OFERTA_MARGIN + 9.5,
    OFERTA_LAYOUT.waBandTopY + 7.5,
    11.5,
    OFERTA_COLORS.white
  );

  // Bottom subtle gold corner accent
  doc.setFillColor(...OFERTA_COLORS.goldBright);
  doc.rect(pageW - 26, pageH - 4.5, 18, 3.0, 'F');
}
