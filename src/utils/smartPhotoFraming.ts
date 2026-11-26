export interface SmartPhotoFocus {
  /** Normalized horizontal subject center [0..1] */
  focusX: number;
  /** Normalized vertical subject center [0..1] */
  focusY: number;
  /** Whether pixel saliency analysis succeeded (false on tainted cross-origin images) */
  analyzed: boolean;
}

export interface SmartCropPlan {
  mode: 'cover' | 'contain-backdrop';
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export interface SmartFramingOptions {
  /** 'hero' favors full-bleed impact with gentle subject lift; 'thumbnail' protects whole vehicle */
  role?: 'hero' | 'thumbnail';
  /** Optional focal nudge in normalized image units (e.g. +0.05 right, -0.05 up) */
  nudgeX?: number;
  nudgeY?: number;
  /** Extra zoom factor for subtle motion or tight framing (default 1) */
  zoom?: number;
  /** Override ratio mismatch threshold above which studio-backdrop contain activates */
  containThreshold?: number;
  /** Optional CSS canvas filter (e.g. showroom/vibrant enhancement) applied only to photo pixels */
  filterCss?: string;
  /** Aspect fill mode for vertical Reels stages when photo is horizontal/non-proportional */
  aspectFillMode?: 'depth-3d-smart' | 'cover-crop' | 'contain-clean';
}

const DEFAULT_FOCUS: SmartPhotoFocus = {
  focusX: 0.5,
  focusY: 0.52,
  analyzed: false,
};

const focusCache = new WeakMap<HTMLImageElement, SmartPhotoFocus>();

/**
 * Pure, testable grid saliency centroid calculator.
 * Given an RGBA pixel buffer of dimensions (w x h), computes edge-energy + chromatic contrast
 * against sky/asphalt edges with a gentle automotive center prior to locate the vehicle center.
 */
export function computeFocusFromRgbaGrid(
  data: Uint8ClampedArray | number[],
  w: number,
  h: number
): SmartPhotoFocus {
  if (w < 4 || h < 4 || data.length < w * h * 4) {
    return { ...DEFAULT_FOCUS };
  }

  // Estimate average top-row (sky/ceiling) and bottom-row (pavement/ground) colors
  let topR = 0;
  let topG = 0;
  let topB = 0;
  let botR = 0;
  let botG = 0;
  let botB = 0;
  for (let x = 0; x < w; x++) {
    const ti = x * 4;
    topR += data[ti];
    topG += data[ti + 1];
    topB += data[ti + 2];

    const bi = ((h - 1) * w + x) * 4;
    botR += data[bi];
    botG += data[bi + 1];
    botB += data[bi + 2];
  }
  topR /= w;
  topG /= w;
  topB /= w;
  botR /= w;
  botG /= w;
  botB /= w;

  const luma = (idx: number) =>
    0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];

  let sumW = 0;
  let sumX = 0;
  let sumY = 0;

  for (let y = 1; y < h - 1; y++) {
    const ny = (y + 0.5) / h;
    for (let x = 1; x < w - 1; x++) {
      const nx = (x + 0.5) / w;
      const i = (y * w + x) * 4;

      // Local edge gradient magnitude (captures cab lines, grille, wheels, chrome, lettering)
      const gx = Math.abs(luma(i + 4) - luma(i - 4));
      const gy = Math.abs(luma(i + w * 4) - luma(i - w * 4));
      const edge = gx + gy;

      // Color distance from top sky and bottom ground rows
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const distTop = (Math.abs(r - topR) + Math.abs(g - topG) + Math.abs(b - topB)) / 3;
      const distBot = (Math.abs(r - botR) + Math.abs(g - botG) + Math.abs(b - botB)) / 3;
      const bgContrast = Math.min(distTop, distBot);

      // Gentle center prior so far-edge trees/buildings do not yank the crop off the vehicle
      const dxC = (nx - 0.5) * 2;
      const dyC = (ny - 0.52) * 2;
      const centerPrior = Math.exp(-(dxC * dxC * 0.85 + dyC * dyC * 0.95));

      const score = (edge * 1.45 + bgContrast * 0.65) * (0.35 + 0.65 * centerPrior);
      if (score > 14) {
        const wgt = score * score * 0.001;
        sumW += wgt;
        sumX += nx * wgt;
        sumY += ny * wgt;
      }
    }
  }

  if (sumW <= 0.0001) {
    return { focusX: 0.5, focusY: 0.52, analyzed: true };
  }

  const rawX = sumX / sumW;
  const rawY = sumY / sumW;

  // Blend slightly toward natural center and clamp to safe photographic bounds
  const focusX = Math.max(0.24, Math.min(0.76, rawX * 0.84 + 0.5 * 0.16));
  const focusY = Math.max(0.26, Math.min(0.74, rawY * 0.84 + 0.52 * 0.16));
  return { focusX, focusY, analyzed: true };
}

/**
 * Analyzes an HTMLImageElement once (cached in a WeakMap) to locate the truck's visual focal center.
 * Safe against CORS-tainted canvases: falls back smoothly without throwing.
 */
export function analyzePhotoSubjectFocus(img: HTMLImageElement): SmartPhotoFocus {
  const cached = focusCache.get(img);
  if (cached) return cached;

  if (typeof document === 'undefined') {
    return DEFAULT_FOCUS;
  }

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return DEFAULT_FOCUS;

  try {
    const gridW = 56;
    const gridH = Math.max(24, Math.min(56, Math.round((ih / iw) * gridW)));
    const probe = document.createElement('canvas');
    probe.width = gridW;
    probe.height = gridH;
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    if (!pctx) {
      focusCache.set(img, DEFAULT_FOCUS);
      return DEFAULT_FOCUS;
    }
    pctx.drawImage(img, 0, 0, gridW, gridH);
    const { data } = pctx.getImageData(0, 0, gridW, gridH);
    const result = computeFocusFromRgbaGrid(data, gridW, gridH);
    focusCache.set(img, result);
    return result;
  } catch {
    // Tainted cross-origin image: gracefully fall back to calibrated automotive center
    focusCache.set(img, DEFAULT_FOCUS);
    return DEFAULT_FOCUS;
  }
}

/**
 * Computes exact source/destination crop coordinates centered intelligently on the vehicle subject.
 * Automatically switches to soft-backdrop contain when extreme aspect mismatch would chop the truck.
 */
export function computeSmartCropRect(
  imgW: number,
  imgH: number,
  boxW: number,
  boxH: number,
  focus: SmartPhotoFocus,
  options?: SmartFramingOptions
): SmartCropPlan {
  const iw = Math.max(1, imgW);
  const ih = Math.max(1, imgH);
  const bw = Math.max(1, boxW);
  const bh = Math.max(1, boxH);

  const role = options?.role || 'thumbnail';
  const zoom = Math.max(0.65, Math.min(2.2, options?.zoom ?? 1));
  const nudgeX = options?.nudgeX || 0;
  const nudgeY = options?.nudgeY || 0;
  const imgRatio = iw / ih;
  const boxRatio = bw / bh;
  const ratioMismatch = Math.max(imgRatio / boxRatio, boxRatio / imgRatio);

  // Thumbnails use a tighter threshold (1.42) so portrait truck photos inside wide frames
  // are never awkwardly sliced; hero stages allow up to 1.68 before studio-backdrop protection,
  // unless aspectFillMode is explicitly set to 'depth-3d-smart' or 'contain-clean' (1.12) or 'cover-crop' (99).
  const modeThreshold =
    options?.aspectFillMode === 'cover-crop'
      ? 99
      : options?.aspectFillMode === 'depth-3d-smart' || options?.aspectFillMode === 'contain-clean'
        ? 1.12
        : undefined;
  const threshold =
    modeThreshold ?? options?.containThreshold ?? (role === 'thumbnail' ? 1.42 : 1.68);
  const explicitZoomOut = zoom < 0.995;
  const autoContain = ratioMismatch > threshold && zoom <= 1.25;

  if (explicitZoomOut || autoContain) {
    const baseFitScale = Math.min(bw / iw, bh / ih);
    const widthBoost =
      options?.aspectFillMode === 'depth-3d-smart' && !explicitZoomOut && role === 'hero'
        ? 1.03
        : 1.0;
    const effScale = explicitZoomOut
      ? baseFitScale * Math.max(0.6, zoom / 0.98)
      : baseFitScale * Math.max(1, zoom) * widthBoost;
    const rw = iw * effScale;
    const rh = ih * effScale;
    const verticalBiasY =
      options?.aspectFillMode === 'depth-3d-smart' && role === 'hero' ? -bh * 0.04 : 0;
    return {
      mode: 'contain-backdrop',
      sx: 0,
      sy: 0,
      sw: iw,
      sh: ih,
      dx: (bw - rw) / 2 + bw * nudgeX * 0.75,
      dy: (bh - rh) / 2 + verticalBiasY + bh * nudgeY * 0.75,
      dw: rw,
      dh: rh,
    };
  }

  // Focal-point cover crop centered on the truck subject
  const coverScale = Math.max(bw / iw, bh / ih) * zoom;
  const sw = Math.min(iw, bw / coverScale);
  const sh = Math.min(ih, bh / coverScale);

  const targetFocusX = Math.max(0.04, Math.min(0.96, focus.focusX - nudgeX));
  const targetFocusY = Math.max(0.04, Math.min(0.96, focus.focusY - nudgeY));

  const sx = Math.max(0, Math.min(iw - sw, targetFocusX * iw - sw / 2));
  const sy = Math.max(0, Math.min(ih - sh, targetFocusY * ih - sh / 2));

  return {
    mode: 'cover',
    sx,
    sy,
    sw,
    sh,
    dx: 0,
    dy: 0,
    dw: bw,
    dh: bh,
  };
}

/**
 * Draws an image into (dx, dy, dw, dh) with automatic subject-centering intelligence
 * and soft blurred studio-backdrop protection against harsh aspect-ratio cropping.
 */
export function drawSmartCenteredPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  options?: SmartFramingOptions
): void {
  const iw = img.naturalWidth || img.width || dw;
  const ih = img.naturalHeight || img.height || dh;
  const focus = analyzePhotoSubjectFocus(img);
  const plan = computeSmartCropRect(iw, ih, dw, dh, focus, options);

  const photoFilter = options?.filterCss && options.filterCss !== 'none' ? options.filterCss : 'none';

  if (plan.mode === 'contain-backdrop') {
    // Layer 1: Deep 3D Studio Atmospheric Backdrop behind the full uncropped vehicle
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    try {
      ctx.filter = 'blur(22px) brightness(0.40) saturate(1.12)';
      const bgScale = Math.max(dw / iw, dh / ih) * 1.14;
      const bgW = iw * bgScale;
      const bgH = ih * bgScale;
      ctx.drawImage(img, dx + (dw - bgW) / 2, dy + (dh - bgH) / 2, bgW, bgH);
    } catch {
      ctx.filter = 'none';
    }
    ctx.filter = 'none';
    const edgeShade = ctx.createLinearGradient(dx, dy, dx, dy + dh);
    edgeShade.addColorStop(0, 'rgba(2, 8, 23, 0.58)');
    edgeShade.addColorStop(0.28, 'rgba(4, 14, 36, 0.18)');
    edgeShade.addColorStop(0.72, 'rgba(4, 14, 36, 0.24)');
    edgeShade.addColorStop(1, 'rgba(2, 8, 23, 0.72)');
    ctx.fillStyle = edgeShade;
    ctx.fillRect(dx, dy, dw, dh);

    // Layer 2: Mid-Depth Ground Horizon Contact Shadow below vehicle
    const shadowCx = dx + plan.dx + plan.dw * 0.5;
    const shadowCy = dy + plan.dy + plan.dh * 0.94;
    const shadowRx = Math.max(20, plan.dw * 0.46);
    const shadowRy = Math.max(10, plan.dh * 0.13);
    const contactShadow = ctx.createRadialGradient(
      shadowCx,
      shadowCy,
      shadowRy * 0.15,
      shadowCx,
      shadowCy,
      shadowRx
    );
    contactShadow.addColorStop(0, 'rgba(2, 6, 18, 0.82)');
    contactShadow.addColorStop(0.55, 'rgba(2, 6, 18, 0.38)');
    contactShadow.addColorStop(1, 'rgba(2, 6, 18, 0)');
    ctx.fillStyle = contactShadow;
    ctx.beginPath();
    ctx.ellipse(shadowCx, shadowCy, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Layer 3: Full Uncropped Vehicle Subject with 3D Elevation Drop Shadow & Horizon Edge Feathering
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    if (photoFilter !== 'none') ctx.filter = photoFilter;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = Math.max(14, Math.round(dw * 0.034));
    ctx.shadowOffsetY = Math.max(4, Math.round(dh * 0.01));
    ctx.drawImage(img, dx + plan.dx, dy + plan.dy, plan.dw, plan.dh);
    ctx.filter = 'none';
    ctx.shadowBlur = 0;

    if (options?.role === 'hero' && plan.dh < dh * 0.92) {
      const featherH = Math.max(10, Math.round(plan.dh * 0.075));
      const topY = dy + plan.dy;
      const topGrad = ctx.createLinearGradient(0, topY, 0, topY + featherH);
      topGrad.addColorStop(0, 'rgba(3, 10, 26, 0.45)');
      topGrad.addColorStop(1, 'rgba(3, 10, 26, 0)');
      ctx.fillStyle = topGrad;
      ctx.fillRect(dx + plan.dx, topY, plan.dw, featherH);

      const botY = dy + plan.dy + plan.dh - featherH;
      const botGrad = ctx.createLinearGradient(0, botY, 0, botY + featherH);
      botGrad.addColorStop(0, 'rgba(3, 10, 26, 0)');
      botGrad.addColorStop(1, 'rgba(3, 10, 26, 0.48)');
      ctx.fillStyle = botGrad;
      ctx.fillRect(dx + plan.dx, botY, plan.dw, featherH);
    }
    ctx.restore();
    return;
  }

  if (photoFilter !== 'none') {
    ctx.save();
    ctx.filter = photoFilter;
    ctx.drawImage(img, plan.sx, plan.sy, plan.sw, plan.sh, dx, dy, dw, dh);
    ctx.restore();
    return;
  }

  ctx.drawImage(img, plan.sx, plan.sy, plan.sw, plan.sh, dx, dy, dw, dh);
}
