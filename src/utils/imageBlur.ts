export type BlurMode = 'blur' | 'pixelate' | 'solid';

export interface BlurRegion {
  id: string;
  /** Normalized x in [0, 1] */
  x: number;
  /** Normalized y in [0, 1] */
  y: number;
  /** Normalized width in (0, 1] */
  width: number;
  /** Normalized height in (0, 1] */
  height: number;
  label?: string;
}

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function clamp01(val: number): number {
  if (Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(1, val));
}

export function normalizeRect(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  containerWidth: number,
  containerHeight: number
): Omit<BlurRegion, 'id'> {
  if (containerWidth <= 0 || containerHeight <= 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const x1 = clamp01(Math.min(startX, endX) / containerWidth);
  const y1 = clamp01(Math.min(startY, endY) / containerHeight);
  const x2 = clamp01(Math.max(startX, endX) / containerWidth);
  const y2 = clamp01(Math.max(startY, endY) / containerHeight);

  return {
    x: x1,
    y: y1,
    width: Math.max(0, x2 - x1),
    height: Math.max(0, y2 - y1),
  };
}

export function isValidRegion(
  rect: Pick<BlurRegion, 'width' | 'height'>,
  minNormalizedSize = 0.015
): boolean {
  return rect.width >= minNormalizedSize && rect.height >= minNormalizedSize;
}

export function createPlatePresetRegion(existingCount = 0): BlurRegion {
  const offsetY = (existingCount % 3) * 0.04;
  const offsetX = (existingCount % 2) * 0.03;
  const width = 0.22;
  const height = 0.09;
  const x = clamp01(Math.min(1 - width, 0.39 + offsetX));
  const y = clamp01(Math.min(1 - height, 0.67 - offsetY));

  return {
    id: `plate-${Date.now()}-${existingCount}`,
    x,
    y,
    width,
    height,
    label: existingCount === 0 ? 'Placa' : `Placa / Adesivo ${existingCount + 1}`,
  };
}

export function moveRegion(
  region: BlurRegion,
  deltaXNorm: number,
  deltaYNorm: number
): BlurRegion {
  const maxX = Math.max(0, 1 - region.width);
  const maxY = Math.max(0, 1 - region.height);
  return {
    ...region,
    x: Math.max(0, Math.min(maxX, region.x + deltaXNorm)),
    y: Math.max(0, Math.min(maxY, region.y + deltaYNorm)),
  };
}

export function hitTestRegion(
  regions: BlurRegion[],
  normX: number,
  normY: number
): BlurRegion | null {
  for (let i = regions.length - 1; i >= 0; i--) {
    const r = regions[i];
    if (normX >= r.x && normX <= r.x + r.width && normY >= r.y && normY <= r.y + r.height) {
      return r;
    }
  }
  return null;
}

export function regionToPixelRect(
  region: Pick<BlurRegion, 'x' | 'y' | 'width' | 'height'>,
  imageWidth: number,
  imageHeight: number
): PixelRect {
  const x = Math.max(0, Math.floor(region.x * imageWidth));
  const y = Math.max(0, Math.floor(region.y * imageHeight));
  const width = Math.max(1, Math.min(imageWidth - x, Math.ceil(region.width * imageWidth)));
  const height = Math.max(1, Math.min(imageHeight - y, Math.ceil(region.height * imageHeight)));
  return { x, y, width, height };
}

/**
 * Pure RGBA pixelation over an entire buffer (typically a cropped region ImageData).
 */
export function pixelateRgbaBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize: number
): Uint8ClampedArray {
  const step = Math.max(2, Math.round(blockSize));
  const out = new Uint8ClampedArray(data);

  for (let by = 0; by < height; by += step) {
    for (let bx = 0; bx < width; bx += step) {
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let count = 0;

      const maxY = Math.min(height, by + step);
      const maxX = Math.min(width, bx + step);

      for (let py = by; py < maxY; py++) {
        for (let px = bx; px < maxX; px++) {
          const idx = (py * width + px) * 4;
          rSum += data[idx];
          gSum += data[idx + 1];
          bSum += data[idx + 2];
          aSum += data[idx + 3];
          count++;
        }
      }

      if (count === 0) continue;
      const rAvg = Math.round(rSum / count);
      const gAvg = Math.round(gSum / count);
      const bAvg = Math.round(bSum / count);
      const aAvg = Math.round(aSum / count);

      for (let py = by; py < maxY; py++) {
        for (let px = bx; px < maxX; px++) {
          const idx = (py * width + px) * 4;
          out[idx] = rAvg;
          out[idx + 1] = gAvg;
          out[idx + 2] = bAvg;
          out[idx + 3] = aAvg;
        }
      }
    }
  }

  return out;
}

export function computeExportDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxDimension = 1400
): { width: number; height: number } {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    return { width: 800, height: 600 };
  }
  const longest = Math.max(naturalWidth, naturalHeight);
  if (longest <= maxDimension) {
    return { width: naturalWidth, height: naturalHeight };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.round(naturalWidth * scale),
    height: Math.round(naturalHeight * scale),
  };
}
