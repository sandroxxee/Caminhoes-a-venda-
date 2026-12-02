/**
 * Bespoke AI Editorial Renderer & Pixel-Level Color Grading Pipeline.
 *
 * Renders 6 genuinely distinct automotive art architectures across 9:16, 4:5, 1:1,
 * and 16:9 formats with real LUT-based tonal S-curve, warmth, clarity, atmospheric
 * sky grading, and Gemini-guided smart focal cropping (zero letterbox blur bars).
 */

import {
  AiArtCrop,
  AiArtProposal,
  AiPhotoGrade,
  LAB_ASPECT_RATIOS,
  LabAspectRatioId,
} from './aiImageLabEngine';

const FONT_SANS = '"Outfit", "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
const FONT_BODY = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 15, g: 23, b: 42 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function isLightHex(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.56;
}

/**
 * Pure LUT builder for exposure, contrast, and S-curve clarity.
 * Exported for deterministic unit testing.
 */
export function buildToneLut(grade: Pick<AiPhotoGrade, 'exposure' | 'contrast' | 'clarity'>): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const expScale = Math.pow(2, grade.exposure * 1.15);
  const contrastFactor = 1 + grade.contrast * 0.95;
  const sCurveAmount = grade.clarity * 0.42;

  for (let i = 0; i < 256; i++) {
    let v = i / 255;
    // Exposure
    v *= expScale;
    // Contrast around mid-gray 0.5
    v = (v - 0.5) * contrastFactor + 0.5;
    // Smooth S-curve clarity (lifts upper midtones, deepens lower midtones, protects clipping)
    if (sCurveAmount > 0.001) {
      const clamped = Math.max(0, Math.min(1, v));
      const s = clamped - Math.sin(clamped * Math.PI * 2) * (sCurveAmount * 0.14);
      v = s;
    }
    // Gentle highlight roll-off to keep white truck cabs crisp without blowing out
    if (v > 0.88) {
      v = 0.88 + (v - 0.88) * 0.65;
    }
    lut[i] = Math.max(0, Math.min(255, Math.round(v * 255)));
  }
  return lut;
}

/**
 * Computes source crop rectangle (`sx, sy, sw, sh`) to cover target (`dw, dh`)
 * centered cleanly around Gemini's normalized `(focalX, focalY)` and `zoom`.
 * Exported for deterministic unit testing.
 */
export function computeSmartCropRect(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  crop: AiArtCrop
): { sx: number; sy: number; sw: number; sh: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const targetRatio = Math.max(0.1, dstW / Math.max(1, dstH));
  const srcRatio = safeSrcW / safeSrcH;

  let baseSw = safeSrcW;
  let baseSh = safeSrcH;

  if (srcRatio > targetRatio) {
    // Source is wider than destination: crop horizontally
    baseSh = safeSrcH;
    baseSw = safeSrcH * targetRatio;
  } else {
    // Source is taller than destination: crop vertically
    baseSw = safeSrcW;
    baseSh = safeSrcW / targetRatio;
  }

  const zoom = Math.max(1.0, Math.min(1.85, crop.zoom || 1));
  const sw = Math.max(1, baseSw / zoom);
  const sh = Math.max(1, baseSh / zoom);

  const focalX = Math.max(0.1, Math.min(0.9, crop.focalX ?? 0.5));
  const focalY = Math.max(0.1, Math.min(0.9, crop.focalY ?? 0.5));

  const desiredCenterX = safeSrcW * focalX;
  const desiredCenterY = safeSrcH * focalY;

  const maxSx = Math.max(0, safeSrcW - sw);
  const maxSy = Math.max(0, safeSrcH - sh);

  const sx = Math.max(0, Math.min(maxSx, desiredCenterX - sw / 2));
  const sy = Math.max(0, Math.min(maxSy, desiredCenterY - sh / 2));

  return { sx, sy, sw, sh };
}

/**
 * Produces a pixel-graded offscreen canvas for the source photo so color grading
 * works reliably in all browsers (including Safari where ctx.filter is unsupported).
 */
function buildGradedPhotoSurface(
  img: HTMLImageElement,
  grade: AiPhotoGrade
): HTMLCanvasElement {
  const maxDim = 1440;
  const naturalW = img.naturalWidth || img.width || 1080;
  const naturalH = img.naturalHeight || img.height || 720;
  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d', { willReadFrequently: true });
  if (!octx) return off;

  octx.drawImage(img, 0, 0, w, h);

  const needsPixelPass =
    Math.abs(grade.exposure) > 0.005 ||
    Math.abs(grade.contrast) > 0.005 ||
    Math.abs(grade.saturation) > 0.005 ||
    Math.abs(grade.warmth) > 0.005 ||
    grade.clarity > 0.005;

  if (!needsPixelPass) return off;

  try {
    const imgData = octx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const lut = buildToneLut(grade);
    const sat = 1 + grade.saturation * 0.85;
    const warmR = 1 + grade.warmth * 0.16;
    const warmG = 1 + grade.warmth * 0.03;
    const warmB = 1 - grade.warmth * 0.18;

    for (let i = 0; i < data.length; i += 4) {
      let r = lut[data[i]];
      let g = lut[data[i + 1]];
      let b = lut[data[i + 2]];

      // Color temperature (warm golden hour vs cool steel showroom)
      r *= warmR;
      g *= warmG;
      b *= warmB;

      // Perceptual saturation around Rec.709 luma
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = luma + (r - luma) * sat;
      g = luma + (g - luma) * sat;
      b = luma + (b - luma) * sat;

      data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }

    octx.putImageData(imgData, 0, 0);
  } catch {
    // Tainted cross-origin image fallback: draw without pixel manipulation
  }

  return off;
}

function drawRoundedRectPath(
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
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawFocalPhotoIntoBox(
  ctx: CanvasRenderingContext2D,
  photo: HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  crop: AiArtCrop,
  grade: AiPhotoGrade,
  radius = 0
): void {
  const { sx, sy, sw, sh } = computeSmartCropRect(photo.width, photo.height, dw, dh, crop);

  ctx.save();
  if (radius > 0) {
    drawRoundedRectPath(ctx, dx, dy, dw, dh, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, sx, sy, sw, sh, dx, dy, dw, dh);

  // Subtle atmospheric sky tint over top 42% (replaces flat overcast white glare)
  if (grade.skyTintStrength > 0.01) {
    const skyGrad = ctx.createLinearGradient(dx, dy, dx, dy + dh * 0.48);
    skyGrad.addColorStop(0, rgba(grade.skyTintHex, grade.skyTintStrength * 0.85));
    skyGrad.addColorStop(0.55, rgba(grade.skyTintHex, grade.skyTintStrength * 0.25));
    skyGrad.addColorStop(1, rgba(grade.skyTintHex, 0));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(dx, dy, dw, dh * 0.48);
  }

  // Soft optical vignette around frame edges
  if (grade.vignette > 0.01) {
    const cx = dx + dw * 0.5;
    const cy = dy + dh * 0.5;
    const outerR = Math.hypot(dw, dh) * 0.58;
    const vig = ctx.createRadialGradient(cx, cy, outerR * 0.36, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${(grade.vignette * 0.72).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(dx, dy, dw, dh);
  }

  ctx.restore();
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
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let trimmed = rest;
        while (trimmed.length > 4 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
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

function fitTextFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  family: string,
  startPx: number,
  minPx: number,
  maxWidth: number
): number {
  let size = startPx;
  while (size > minPx) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minPx;
}

export function getLabCanvasDimensions(aspectRatio: LabAspectRatioId): {
  width: number;
  height: number;
} {
  const found = LAB_ASPECT_RATIOS.find((item) => item.id === aspectRatio);
  return found ? { width: found.width, height: found.height } : { width: 1080, height: 1920 };
}

/**
 * Renders the raw unedited photo cleanly inside the exact same canvas dimensions
 * so the "Antes vs. Depois" interactive split-slider compares apples-to-apples.
 */
export function renderRawComparisonToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  aspectRatio: LabAspectRatioId
): void {
  const { width, height } = getLabCanvasDimensions(aspectRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, width, height);

  const srcW = img.naturalWidth || img.width || 1080;
  const srcH = img.naturalHeight || img.height || 720;
  const scale = Math.min(width / srcW, height / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx = (width - drawW) / 2;
  const dy = (height - drawH) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

/**
 * Main AI Editorial Art Renderer supporting all 6 distinct visual architectures.
 */
export function renderAiEditorialArtToCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  proposal: AiArtProposal,
  aspectRatio: LabAspectRatioId
): void {
  const { width, height } = getLabCanvasDimensions(aspectRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const gradedPhoto = buildGradedPhotoSurface(img, proposal.grade);
  const isWide = aspectRatio === '16:9';
  const isTall = aspectRatio === '9:16';
  const unit = Math.min(width, height) / 1080;
  const px = (n: number) => Math.round(n * unit);

  const { palette } = proposal;

  // Base background fill
  ctx.fillStyle = palette.bgHex;
  ctx.fillRect(0, 0, width, height);

  switch (proposal.archetype) {
    case 'fullbleed_editorial': {
      // 100% Full-bleed edge-to-edge editorial magazine cover (zero blur bars!)
      drawFocalPhotoIntoBox(ctx, gradedPhoto, 0, 0, width, height, proposal.crop, proposal.grade, 0);

      // Smooth top & bottom cinema scrims (measured for >= 4.5:1 text contrast)
      const topScrim = ctx.createLinearGradient(0, 0, 0, height * 0.24);
      topScrim.addColorStop(0, rgba(palette.bgHex, 0.78));
      topScrim.addColorStop(1, rgba(palette.bgHex, 0));
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, width, height * 0.24);

      const bottomScrimStart = isTall ? height * 0.56 : height * 0.48;
      const botScrim = ctx.createLinearGradient(0, bottomScrimStart, 0, height);
      botScrim.addColorStop(0, rgba(palette.bgHex, 0));
      botScrim.addColorStop(0.45, rgba(palette.bgHex, 0.72));
      botScrim.addColorStop(1, rgba(palette.bgHex, 0.94));
      ctx.fillStyle = botScrim;
      ctx.fillRect(0, bottomScrimStart, width, height - bottomScrimStart);

      const pad = px(68);
      const textOnOverlay = '#f8fafc';
      const mutedOnOverlay = '#cbd5e1';

      // Top Swiss hairline masthead
      ctx.fillStyle = palette.accentHex;
      ctx.fillRect(pad, pad, px(44), px(4));

      ctx.font = `700 ${px(22)}px ${FONT_BODY}`;
      ctx.fillStyle = textOnOverlay;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(proposal.kicker.toUpperCase(), pad + px(60), pad - px(8));

      // Bottom typography block anchored cleanly to bottom safe zone
      const bottomY = height - pad;
      let cursorY = bottomY;

      if (proposal.showContact && proposal.ctaLine) {
        ctx.font = `600 ${px(25)}px ${FONT_BODY}`;
        ctx.fillStyle = mutedOnOverlay;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.ctaLine, pad, cursorY);
        cursorY -= px(46);
      }

      if (proposal.showPrice && proposal.priceLabel) {
        const priceSize = fitTextFontSize(
          ctx,
          proposal.priceLabel,
          800,
          FONT_SANS,
          px(76),
          px(46),
          width - pad * 2
        );
        ctx.font = `800 ${priceSize}px ${FONT_SANS}`;
        ctx.fillStyle = palette.accentHex;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.priceLabel, pad, cursorY);
        cursorY -= priceSize + px(18);
      }

      // Subtle hairline divider
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(pad, cursorY - px(6), width - pad * 2, Math.max(1, px(1.5)));
      cursorY -= px(26);

      if (proposal.showSpecs && proposal.subheadline) {
        ctx.font = `500 ${px(27)}px ${FONT_BODY}`;
        ctx.fillStyle = mutedOnOverlay;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        const subLines = wrapLines(ctx, proposal.subheadline, width - pad * 2, 2);
        for (let i = subLines.length - 1; i >= 0; i--) {
          ctx.fillText(subLines[i], pad, cursorY);
          cursorY -= px(36);
        }
        cursorY -= px(10);
      }

      // Oversized Hero Headline
      const headStart = isTall ? px(82) : px(68);
      ctx.font = `800 ${headStart}px ${FONT_SANS}`;
      const headLines = wrapLines(ctx, proposal.headline, width - pad * 2, 2);
      ctx.fillStyle = textOnOverlay;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      for (let i = headLines.length - 1; i >= 0; i--) {
        const lineSize = fitTextFontSize(ctx, headLines[i], 800, FONT_SANS, headStart, px(42), width - pad * 2);
        ctx.font = `800 ${lineSize}px ${FONT_SANS}`;
        ctx.fillText(headLines[i], pad, cursorY);
        cursorY -= Math.round(lineSize * 1.08);
      }
      break;
    }

    case 'swiss_dossier': {
      // Architectural 2-zone Swiss split screen (clean light or matte dark surface)
      const pad = px(56);
      const hairline = isLightHex(palette.bgHex) ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.14)';

      if (isWide) {
        // Horizontal split: Left 62% photo, Right 38% architectural dossier
        const photoW = Math.round(width * 0.62);
        drawFocalPhotoIntoBox(ctx, gradedPhoto, 0, 0, photoW, height, proposal.crop, proposal.grade, 0);

        const panelX = photoW;
        const panelW = width - photoW;
        ctx.fillStyle = palette.surfaceHex;
        ctx.fillRect(panelX, 0, panelW, height);

        ctx.fillStyle = palette.accentHex;
        ctx.fillRect(panelX, 0, px(5), height);

        const tx = panelX + pad;
        const tw = panelW - pad * 2;

        ctx.font = `700 ${px(20)}px ${FONT_BODY}`;
        ctx.fillStyle = palette.mutedHex;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(proposal.kicker.toUpperCase(), tx, pad);

        ctx.fillStyle = hairline;
        ctx.fillRect(tx, pad + px(38), tw, Math.max(1, px(1.5)));

        const headSize = px(58);
        ctx.font = `800 ${headSize}px ${FONT_SANS}`;
        const lines = wrapLines(ctx, proposal.headline, tw, 3);
        ctx.fillStyle = palette.textHex;
        let y = pad + px(68);
        for (const line of lines) {
          const fitted = fitTextFontSize(ctx, line, 800, FONT_SANS, headSize, px(36), tw);
          ctx.font = `800 ${fitted}px ${FONT_SANS}`;
          ctx.fillText(line, tx, y);
          y += Math.round(fitted * 1.12);
        }

        if (proposal.showSpecs && proposal.subheadline) {
          ctx.font = `500 ${px(24)}px ${FONT_BODY}`;
          ctx.fillStyle = palette.mutedHex;
          const subLines = wrapLines(ctx, proposal.subheadline, tw, 3);
          y += px(18);
          for (const sl of subLines) {
            ctx.fillText(sl, tx, y);
            y += px(34);
          }
        }

        // Bottom price & contact anchor
        let botY = height - pad;
        if (proposal.showContact && proposal.ctaLine) {
          ctx.font = `600 ${px(24)}px ${FONT_BODY}`;
          ctx.fillStyle = palette.mutedHex;
          ctx.textBaseline = 'bottom';
          ctx.fillText(proposal.ctaLine, tx, botY);
          botY -= px(44);
        }
        if (proposal.showPrice && proposal.priceLabel) {
          const pSize = fitTextFontSize(ctx, proposal.priceLabel, 800, FONT_SANS, px(64), px(38), tw);
          ctx.font = `800 ${pSize}px ${FONT_SANS}`;
          ctx.fillStyle = palette.accentHex;
          ctx.textBaseline = 'bottom';
          ctx.fillText(proposal.priceLabel, tx, botY);
        }
      } else {
        // Vertical architectural split: Top photo window + Bottom crisp dossier block
        const photoH = Math.round(height * (isTall ? 0.64 : 0.58));
        drawFocalPhotoIntoBox(ctx, gradedPhoto, 0, 0, width, photoH, proposal.crop, proposal.grade, 0);

        ctx.fillStyle = palette.surfaceHex;
        ctx.fillRect(0, photoH, width, height - photoH);

        // Precision accent line separating photo from dossier
        ctx.fillStyle = palette.accentHex;
        ctx.fillRect(0, photoH, width, px(6));

        const tw = width - pad * 2;
        let y = photoH + px(48);

        ctx.font = `700 ${px(21)}px ${FONT_BODY}`;
        ctx.fillStyle = palette.mutedHex;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(proposal.kicker.toUpperCase(), pad, y);
        y += px(42);

        const headStart = isTall ? px(72) : px(56);
        ctx.font = `800 ${headStart}px ${FONT_SANS}`;
        const lines = wrapLines(ctx, proposal.headline, tw, 2);
        ctx.fillStyle = palette.textHex;
        for (const line of lines) {
          const fitted = fitTextFontSize(ctx, line, 800, FONT_SANS, headStart, px(36), tw);
          ctx.font = `800 ${fitted}px ${FONT_SANS}`;
          ctx.fillText(line, pad, y);
          y += Math.round(fitted * 1.1);
        }

        if (proposal.showSpecs && proposal.subheadline) {
          y += px(14);
          ctx.font = `500 ${px(25)}px ${FONT_BODY}`;
          ctx.fillStyle = palette.mutedHex;
          const subLines = wrapLines(ctx, proposal.subheadline, tw, 2);
          for (const sl of subLines) {
            ctx.fillText(sl, pad, y);
            y += px(34);
          }
        }

        // Bottom row: price on left, contact on right
        const footerY = height - pad;
        ctx.fillStyle = hairline;
        ctx.fillRect(pad, footerY - px(84), tw, Math.max(1, px(1.5)));

        if (proposal.showPrice && proposal.priceLabel) {
          const pSize = fitTextFontSize(ctx, proposal.priceLabel, 800, FONT_SANS, px(62), px(38), tw * 0.62);
          ctx.font = `800 ${pSize}px ${FONT_SANS}`;
          ctx.fillStyle = palette.accentHex;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(proposal.priceLabel, pad, footerY);
        }
        if (proposal.showContact && proposal.ctaLine) {
          ctx.font = `600 ${px(23)}px ${FONT_BODY}`;
          ctx.fillStyle = palette.mutedHex;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText(proposal.ctaLine, width - pad, footerY - px(8));
        }
      }
      break;
    }

    case 'showroom_spotlight': {
      // Deep obsidian stage with radial overhead spotlight and crisp floating photo plate
      const stageBg = isLightHex(palette.bgHex) ? '#0b0e14' : palette.bgHex;
      const stageText = '#f8fafc';
      const stageMuted = '#94a3b8';

      ctx.fillStyle = stageBg;
      ctx.fillRect(0, 0, width, height);

      // Ambient directional showroom spotlight
      const spotGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.38,
        px(40),
        width * 0.5,
        height * 0.42,
        Math.max(width, height) * 0.62
      );
      spotGrad.addColorStop(0, rgba(palette.accentHex, 0.24));
      spotGrad.addColorStop(0.55, rgba(palette.surfaceHex, 0.14));
      spotGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, 0, width, height);

      const pad = px(64);
      const topHeaderH = isTall ? px(250) : isWide ? px(155) : px(190);
      const bottomFooterH = isTall ? px(260) : isWide ? px(165) : px(205);

      // Top centered showroom header
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `700 ${px(20)}px ${FONT_BODY}`;
      ctx.fillStyle = palette.accentHex;
      ctx.fillText(proposal.kicker.toUpperCase(), width / 2, pad);

      const headStart = isTall ? px(66) : px(52);
      const headSize = fitTextFontSize(ctx, proposal.headline, 800, FONT_SANS, headStart, px(34), width - pad * 2);
      ctx.font = `800 ${headSize}px ${FONT_SANS}`;
      ctx.fillStyle = stageText;
      ctx.fillText(proposal.headline, width / 2, pad + px(38));

      // Center stage vehicle frame with dramatic floor shadow
      const frameX = pad;
      const frameY = topHeaderH;
      const frameW = width - pad * 2;
      const frameH = Math.max(px(260), height - topHeaderH - bottomFooterH);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.68)';
      ctx.shadowBlur = px(48);
      ctx.shadowOffsetY = px(22);
      drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, px(22));
      ctx.fillStyle = '#000000';
      ctx.fill();
      ctx.restore();

      drawFocalPhotoIntoBox(ctx, gradedPhoto, frameX, frameY, frameW, frameH, proposal.crop, proposal.grade, px(22));

      // Subtle hairline rim highlight
      ctx.save();
      drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, px(22));
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = Math.max(1.5, px(2));
      ctx.stroke();
      ctx.restore();

      // Bottom showroom anchor
      const footerTop = frameY + frameH + px(34);
      if (proposal.showSpecs && proposal.subheadline) {
        ctx.font = `500 ${px(24)}px ${FONT_BODY}`;
        ctx.fillStyle = stageMuted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(proposal.subheadline, width / 2, footerTop);
      }

      if (proposal.showPrice && proposal.priceLabel) {
        const pSize = fitTextFontSize(ctx, proposal.priceLabel, 800, FONT_SANS, px(68), px(40), width - pad * 2);
        ctx.font = `800 ${pSize}px ${FONT_SANS}`;
        ctx.fillStyle = palette.accentHex;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.priceLabel, width / 2, height - pad - (proposal.showContact ? px(40) : 0));
      }

      if (proposal.showContact && proposal.ctaLine) {
        ctx.font = `600 ${px(22)}px ${FONT_BODY}`;
        ctx.fillStyle = stageMuted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.ctaLine, width / 2, height - pad);
      }
      break;
    }

    case 'auction_monolith': {
      // RM Sotheby's / Museum gallery catalog print with wide mat and hairline frame
      const matPad = px(72);
      const frameBorder = isLightHex(palette.bgHex) ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.18)';

      ctx.fillStyle = palette.bgHex;
      ctx.fillRect(0, 0, width, height);

      // Subtle outer museum hairline frame
      ctx.strokeStyle = frameBorder;
      ctx.lineWidth = Math.max(1, px(1.5));
      ctx.strokeRect(px(28), px(28), width - px(56), height - px(56));

      // Top museum plate index line
      ctx.font = `600 ${px(19)}px ${FONT_BODY}`;
      ctx.fillStyle = palette.mutedHex;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(proposal.kicker.toUpperCase(), matPad, px(54));

      if (proposal.showContact && proposal.ctaLine) {
        ctx.textAlign = 'right';
        ctx.fillText(proposal.ctaLine, width - matPad, px(54));
      }

      const photoTop = px(108);
      const bottomBlockH = isTall ? px(430) : isWide ? px(250) : px(310);
      const photoH = Math.max(px(260), height - photoTop - bottomBlockH);
      const photoW = width - matPad * 2;

      drawFocalPhotoIntoBox(ctx, gradedPhoto, matPad, photoTop, photoW, photoH, proposal.crop, proposal.grade, px(4));

      ctx.strokeStyle = frameBorder;
      ctx.lineWidth = Math.max(1, px(1.5));
      ctx.strokeRect(matPad, photoTop, photoW, photoH);

      // Curated editorial caption block below plate
      let y = photoTop + photoH + px(42);
      ctx.fillStyle = palette.accentHex;
      ctx.fillRect(matPad, y, px(48), px(3));
      y += px(24);

      const headStart = isTall ? px(66) : px(52);
      ctx.font = `800 ${headStart}px ${FONT_SANS}`;
      const lines = wrapLines(ctx, proposal.headline, photoW, 2);
      ctx.fillStyle = palette.textHex;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (const line of lines) {
        const fitted = fitTextFontSize(ctx, line, 800, FONT_SANS, headStart, px(34), photoW);
        ctx.font = `800 ${fitted}px ${FONT_SANS}`;
        ctx.fillText(line, matPad, y);
        y += Math.round(fitted * 1.12);
      }

      if (proposal.showSpecs && proposal.subheadline) {
        y += px(12);
        ctx.font = `500 ${px(24)}px ${FONT_BODY}`;
        ctx.fillStyle = palette.mutedHex;
        ctx.fillText(proposal.subheadline, matPad, y);
      }

      if (proposal.showPrice && proposal.priceLabel) {
        const pSize = fitTextFontSize(ctx, proposal.priceLabel, 800, FONT_SANS, px(58), px(36), photoW);
        ctx.font = `800 ${pSize}px ${FONT_SANS}`;
        ctx.fillStyle = palette.accentHex;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.priceLabel, matPad, height - px(58));
      }
      break;
    }

    case 'kinetic_road': {
      // Dynamic diagonal architectural wedge separating graded photo from high-contrast typographic deck
      const splitRatio = isTall ? 0.65 : isWide ? 0.62 : 0.6;
      const diagDrop = px(92);

      // Draw photo across full upper/main area first
      drawFocalPhotoIntoBox(ctx, gradedPhoto, 0, 0, width, height, proposal.crop, proposal.grade, 0);

      // Draw angled editorial deck polygon at bottom
      const deckTopLeft = Math.round(height * splitRatio);
      const deckTopRight = Math.max(px(160), deckTopLeft - diagDrop);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, deckTopLeft);
      ctx.lineTo(width, deckTopRight);
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fillStyle = palette.bgHex;
      ctx.fill();

      // Crisp diagonal accent stripe along the seam
      ctx.beginPath();
      ctx.moveTo(0, deckTopLeft);
      ctx.lineTo(width, deckTopRight);
      ctx.strokeStyle = palette.accentHex;
      ctx.lineWidth = px(8);
      ctx.stroke();
      ctx.restore();

      const pad = px(64);
      const tw = width - pad * 2;
      let y = deckTopLeft + px(38);

      ctx.font = `700 ${px(20)}px ${FONT_BODY}`;
      ctx.fillStyle = palette.accentHex;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(proposal.kicker.toUpperCase(), pad, y);
      y += px(36);

      const headStart = isTall ? px(70) : px(54);
      ctx.font = `800 ${headStart}px ${FONT_SANS}`;
      const lines = wrapLines(ctx, proposal.headline, tw, 2);
      ctx.fillStyle = palette.textHex;
      for (const line of lines) {
        const fitted = fitTextFontSize(ctx, line, 800, FONT_SANS, headStart, px(34), tw);
        ctx.font = `800 ${fitted}px ${FONT_SANS}`;
        ctx.fillText(line, pad, y);
        y += Math.round(fitted * 1.1);
      }

      if (proposal.showSpecs && proposal.subheadline) {
        y += px(10);
        ctx.font = `500 ${px(24)}px ${FONT_BODY}`;
        ctx.fillStyle = palette.mutedHex;
        ctx.fillText(proposal.subheadline, pad, y);
      }

      const botY = height - pad;
      if (proposal.showPrice && proposal.priceLabel) {
        const pSize = fitTextFontSize(ctx, proposal.priceLabel, 800, FONT_SANS, px(64), px(38), tw * 0.65);
        ctx.font = `800 ${pSize}px ${FONT_SANS}`;
        ctx.fillStyle = palette.accentHex;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.priceLabel, pad, botY);
      }
      if (proposal.showContact && proposal.ctaLine) {
        ctx.font = `600 ${px(23)}px ${FONT_BODY}`;
        ctx.fillStyle = palette.mutedHex;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.ctaLine, width - pad, botY - px(6));
      }
      break;
    }

    case 'minimal_gallery':
    default: {
      // Calm Leica/Apple product print: generous negative space + floating soft-shadow photo plate
      const pad = px(72);
      ctx.fillStyle = palette.bgHex;
      ctx.fillRect(0, 0, width, height);

      const photoTop = pad;
      const textZoneH = isTall ? px(420) : isWide ? px(240) : px(290);
      const photoW = width - pad * 2;
      const photoH = Math.max(px(260), height - pad * 2 - textZoneH);

      // Ambient floating gallery shadow
      ctx.save();
      ctx.shadowColor = isLightHex(palette.bgHex) ? 'rgba(15,23,42,0.18)' : 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = px(44);
      ctx.shadowOffsetY = px(20);
      drawRoundedRectPath(ctx, pad, photoTop, photoW, photoH, px(18));
      ctx.fillStyle = palette.surfaceHex;
      ctx.fill();
      ctx.restore();

      drawFocalPhotoIntoBox(ctx, gradedPhoto, pad, photoTop, photoW, photoH, proposal.crop, proposal.grade, px(18));

      let y = photoTop + photoH + px(48);
      ctx.font = `600 ${px(20)}px ${FONT_BODY}`;
      ctx.fillStyle = palette.mutedHex;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(proposal.kicker.toUpperCase(), pad, y);
      y += px(36);

      const headStart = isTall ? px(66) : px(52);
      ctx.font = `800 ${headStart}px ${FONT_SANS}`;
      const lines = wrapLines(ctx, proposal.headline, photoW, 2);
      ctx.fillStyle = palette.textHex;
      for (const line of lines) {
        const fitted = fitTextFontSize(ctx, line, 800, FONT_SANS, headStart, px(34), photoW);
        ctx.font = `800 ${fitted}px ${FONT_SANS}`;
        ctx.fillText(line, pad, y);
        y += Math.round(fitted * 1.12);
      }

      if (proposal.showSpecs && proposal.subheadline) {
        y += px(10);
        ctx.font = `500 ${px(24)}px ${FONT_BODY}`;
        ctx.fillStyle = palette.mutedHex;
        ctx.fillText(proposal.subheadline, pad, y);
      }

      const botY = height - pad;
      if (proposal.showPrice && proposal.priceLabel) {
        const pSize = fitTextFontSize(ctx, proposal.priceLabel, 800, FONT_SANS, px(58), px(36), photoW * 0.62);
        ctx.font = `800 ${pSize}px ${FONT_SANS}`;
        ctx.fillStyle = palette.accentHex;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.priceLabel, pad, botY);
      }
      if (proposal.showContact && proposal.ctaLine) {
        ctx.font = `600 ${px(22)}px ${FONT_BODY}`;
        ctx.fillStyle = palette.mutedHex;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(proposal.ctaLine, width - pad, botY - px(6));
      }
      break;
    }
  }
}
