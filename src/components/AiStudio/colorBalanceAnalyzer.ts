/**
 * Pure pixel-level dominant color & white-balance analyzer.
 * Shared between the dedicated Web Worker (`colorAnalysis.worker.ts`) and
 * unit tests (zero DOM or browser globals).
 */

export interface DominantColorSwatch {
  hex: string;
  r: number;
  g: number;
  b: number;
  ratio: number;
}

export interface ColorBalanceProfile {
  /** Top 4 dominant scene colors ordered by pixel share */
  dominantColors: DominantColorSwatch[];
  /** Reference neutral highlight RGB estimated from bright low-saturation surfaces (e.g. white cab) */
  whiteReference: { r: number; g: number; b: number };
  /** Conservative per-channel gains to preserve the vehicle's authentic white balance during grading */
  wbGains: { r: number; g: number; b: number };
  /** Average color temperature bias in [-1 (cool), +1 (warm)] */
  temperatureBias: number;
  /** True when the photo contains prominent neutral white/silver cab highlights */
  hasNeutralCabHighlights: boolean;
  /** Suggested warmth multiplier in [0.35, 1.0] to prevent tinting white cabs yellow/blue */
  warmthDamping: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Analyzes RGBA pixel data off the main thread to extract dominant colors and
 * compute white-balance preservation coefficients for heavy vehicle photography.
 */
export function analyzeImageColorBalance(
  rgbaPixels: Uint8ClampedArray,
  width: number,
  height: number
): ColorBalanceProfile {
  const totalPixels = Math.max(1, Math.min(Math.floor(rgbaPixels.length / 4), width * height));

  // 1. 4-bit-per-channel color quantization (4096 bins) for fast dominant color extraction
  const binCounts = new Uint32Array(4096);
  const binSumR = new Float64Array(4096);
  const binSumG = new Float64Array(4096);
  const binSumB = new Float64Array(4096);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let validCount = 0;

  // Neutral highlight accumulators (detects white cabs / silver bodywork)
  let hiR = 0;
  let hiG = 0;
  let hiB = 0;
  let hiCount = 0;

  for (let p = 0; p < totalPixels; p++) {
    const idx = p * 4;
    const a = rgbaPixels[idx + 3];
    if (a < 128) continue;

    const r = rgbaPixels[idx];
    const g = rgbaPixels[idx + 1];
    const b = rgbaPixels[idx + 2];

    validCount++;
    sumR += r;
    sumG += g;
    sumB += b;

    const qr = r >> 4;
    const qg = g >> 4;
    const qb = b >> 4;
    const bin = (qr << 8) | (qg << 4) | qb;
    binCounts[bin]++;
    binSumR[bin] += r;
    binSumG[bin] += g;
    binSumB[bin] += b;

    // Bright & low-chroma pixel = likely white cab paint or neutral metallic reflection
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    if (maxC >= 175 && maxC <= 250 && chroma <= 36) {
      hiR += r;
      hiG += g;
      hiB += b;
      hiCount++;
    }
  }

  const denom = Math.max(1, validCount);
  const avgR = sumR / denom;
  const avgG = sumG / denom;
  const avgB = sumB / denom;

  // Collect candidate bins with meaningful pixel share and merge visually close colors
  const rawBins: Array<{ count: number; r: number; g: number; b: number }> = [];
  for (let b = 0; b < 4096; b++) {
    const c = binCounts[b];
    if (c === 0) continue;
    rawBins.push({
      count: c,
      r: binSumR[b] / c,
      g: binSumG[b] / c,
      b: binSumB[b] / c,
    });
  }
  rawBins.sort((a, b) => b.count - a.count);

  const dominantColors: DominantColorSwatch[] = [];
  for (const cand of rawBins) {
    if (dominantColors.length >= 4) break;
    const tooClose = dominantColors.some(
      (existing) =>
        Math.hypot(existing.r - cand.r, existing.g - cand.g, existing.b - cand.b) < 42
    );
    if (tooClose) continue;
    dominantColors.push({
      hex: rgbToHex(cand.r, cand.g, cand.b),
      r: Math.round(cand.r),
      g: Math.round(cand.g),
      b: Math.round(cand.b),
      ratio: Number((cand.count / denom).toFixed(3)),
    });
  }

  // Fallback if image is almost uniform monochrome
  if (dominantColors.length === 0) {
    dominantColors.push({
      hex: rgbToHex(avgR, avgG, avgB),
      r: Math.round(avgR),
      g: Math.round(avgG),
      b: Math.round(avgB),
      ratio: 1,
    });
  }

  const highlightShare = hiCount / denom;
  const hasNeutralCabHighlights = hiCount >= 16 && highlightShare >= 0.03;

  // Reference white point: anchor to detected neutral cab highlights when present, else scene average
  const refR = hasNeutralCabHighlights ? hiR / hiCount : avgR;
  const refG = hasNeutralCabHighlights ? hiG / hiCount : avgG;
  const refB = hasNeutralCabHighlights ? hiB / hiCount : avgB;

  const refLuma = Math.max(1, (refR + refG + refB) / 3);
  // Gentle stabilization gains that hold the original white point steady without erasing natural light
  const wbGains = {
    r: Number(clamp(refLuma / Math.max(1, refR), 0.94, 1.06).toFixed(4)),
    g: Number(clamp(refLuma / Math.max(1, refG), 0.96, 1.04).toFixed(4)),
    b: Number(clamp(refLuma / Math.max(1, refB), 0.94, 1.06).toFixed(4)),
  };

  const temperatureBias = Number(clamp((avgR - avgB) / 120, -1, 1).toFixed(3));
  // Protect white/silver truck paint from excessive warm/cool color casts during enhancement
  const warmthDamping = hasNeutralCabHighlights ? 0.45 : 0.78;

  return {
    dominantColors,
    whiteReference: {
      r: Math.round(refR),
      g: Math.round(refG),
      b: Math.round(refB),
    },
    wbGains,
    temperatureBias,
    hasNeutralCabHighlights,
    warmthDamping,
  };
}

/**
 * Computes white-balance-safe RGB channel multipliers for a requested warmth value,
 * preserving neutral vehicle highlights when `preserveWhiteBalance` is enabled.
 */
export function computeWhiteBalanceSafeChannelScale(
  warmth: number,
  profile: ColorBalanceProfile | null,
  preserveWhiteBalance: boolean
): { r: number; g: number; b: number } {
  const effectiveWarmth =
    preserveWhiteBalance && profile ? warmth * profile.warmthDamping : warmth;

  const baseR = 1 + effectiveWarmth * 0.16;
  const baseG = 1 + effectiveWarmth * 0.03;
  const baseB = 1 - effectiveWarmth * 0.18;

  if (!preserveWhiteBalance || !profile) {
    return { r: baseR, g: baseG, b: baseB };
  }

  // Blend gently toward the image's original neutral white balance
  return {
    r: baseR * profile.wbGains.r,
    g: baseG * profile.wbGains.g,
    b: baseB * profile.wbGains.b,
  };
}
