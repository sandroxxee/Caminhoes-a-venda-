/**
 * Local 2.5D Depth Map Service (@huggingface/transformers + Fallback + In-Memory LRU Cache)
 *
 * Runs 100% locally in the browser with lazy on-demand loading of `@huggingface/transformers`
 * (`depth-estimation` pipeline) and automatic in-memory caching by image identifier.
 * Also supports separable box-blur depth map smoothing, depth-quantized layer mask generation,
 * and automatic 2D/spatial fallback if the model is still downloading or fails on the device.
 */

import {
  estimateDataUrlDecodedBytes,
  getJsHeapSnapshotMb,
  logFrameMemoryTransition,
  summarizeImageBuffers,
  type ImageBufferStateSnapshot,
} from '../utils/videoDebugLogger';

export type DepthDebugEmitter = (stage: string, meta: Record<string, unknown>) => void;

export interface DepthDebugOptions {
  traceId?: string;
  onDebug?: DepthDebugEmitter;
}

function emitDepthMemoryTransition(
  debugOpts: DepthDebugOptions | undefined,
  stage: string,
  before: ImageBufferStateSnapshot,
  after: ImageBufferStateSnapshot,
  extra?: Record<string, unknown>
): void {
  if (!debugOpts?.onDebug && !debugOpts?.traceId) return;
  if (debugOpts.onDebug) {
    const deltaBytes = after.totalBytes - before.totalBytes;
    const jsHeap = getJsHeapSnapshotMb();
    debugOpts.onDebug(stage, {
      memoryDeltaBytes: deltaBytes,
      memoryDeltaMB: Number((deltaBytes / (1024 * 1024)).toFixed(3)),
      bufferBefore: before,
      bufferAfter: after,
      ...(jsHeap ? { jsHeap } : {}),
      ...(extra || {}),
    });
    return;
  }
  if (debugOpts.traceId) {
    logFrameMemoryTransition({
      scope: 'local-render',
      traceId: debugOpts.traceId,
      stage,
      before,
      after,
      extra,
    });
  }
}

export interface DepthMapData {
  width: number;
  height: number;
  /** Normalized depth values in [0, 1], where 1.0 = closest foreground, 0.0 = farthest background */
  values: Float32Array;
  /** True when produced by the neural depth estimator, false when using instant local luminance/spatial heuristic */
  fromNeuralModel: boolean;
}

export interface DepthParallaxCameraState {
  /** Base overscan scale (>= 1.10) to prevent empty borders during 3D displacement */
  overscanScale: number;
  /** Normalized orbital camera offset X in [-1, 1] */
  orbitX: number;
  /** Normalized orbital camera offset Y in [-1, 1] */
  orbitY: number;
  /** Subtle progressive zoom factor */
  zoomOffset: number;
  /** Maximum pixel displacement amplitude ratio relative to frame dimension */
  displacementRatio: number;
}

export type DepthSurface = HTMLCanvasElement | OffscreenCanvas;
export type DepthSourceImage = HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap;
export type DepthContext2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function createDepthSurface(width: number, height: number): DepthSurface | null {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  return null;
}

export interface DepthLayerBand {
  /** Depth band center in [0, 1] (0 = background, 1 = foreground) */
  depthWeight: number;
  /** Pre-rendered soft-masked canvas for this depth slice */
  canvas: DepthSurface;
}

const MAX_DEPTH_CACHE_ENTRIES = 24;
const depthMapCache = new Map<string, DepthMapData>();
const inflightDepthPromises = new Map<string, Promise<DepthMapData | null>>();

let depthPipelinePromise: Promise<any> | null = null;
let depthPipelineFailed = false;

/**
 * Normalizes raw depth array of arbitrary numeric range into [0, 1] Float32Array
 * and optionally applies separable 2D box-blur smoothing to eliminate jagged depth edges.
 */
export function normalizeAndSmoothDepthBuffer(
  rawValues: ArrayLike<number>,
  width: number,
  height: number,
  smoothRadius: number = 2
): Float32Array {
  const total = Math.max(0, width * height);
  const normalized = new Float32Array(total);
  if (total === 0 || rawValues.length < total) {
    return normalized;
  }

  let minVal = Infinity;
  let maxVal = -Infinity;
  for (let i = 0; i < total; i++) {
    const v = Number(rawValues[i]);
    if (Number.isFinite(v)) {
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
  }

  const range = maxVal - minVal;
  if (!Number.isFinite(range) || range <= 1e-6) {
    normalized.fill(0.5);
    return normalized;
  }

  for (let i = 0; i < total; i++) {
    const v = Number(rawValues[i]);
    const norm = Number.isFinite(v) ? (v - minVal) / range : 0.5;
    normalized[i] = Math.max(0, Math.min(1, norm));
  }

  const r = Math.max(0, Math.min(8, Math.floor(smoothRadius)));
  if (r === 0 || width < 3 || height < 3) {
    return normalized;
  }

  // Horizontal pass
  const temp = new Float32Array(total);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width - 1, x + r);
      for (let k = x0; k <= x1; k++) {
        sum += normalized[rowOffset + k];
        count++;
      }
      temp[rowOffset + x] = sum / count;
    }
  }

  // Vertical pass
  const smoothed = new Float32Array(total);
  let sMin = Infinity;
  let sMax = -Infinity;
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height - 1, y + r);
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let k = y0; k <= y1; k++) {
        sum += temp[k * width + x];
        count++;
      }
      const val = sum / count;
      smoothed[y * width + x] = val;
      if (val < sMin) sMin = val;
      if (val > sMax) sMax = val;
    }
  }

  const sRange = sMax - sMin;
  if (Number.isFinite(sRange) && sRange > 1e-6) {
    for (let i = 0; i < total; i++) {
      smoothed[i] = Math.max(0, Math.min(1, (smoothed[i] - sMin) / sRange));
    }
  }

  return smoothed;
}

/**
 * Computes smooth 3D parallax camera motion with guaranteed overscan margin
 * so foreground areas shift more than the background without exposing empty canvas borders.
 */
export function computeDepthParallaxCameraState(
  slideProgress: number,
  directionSign: number = 1
): DepthParallaxCameraState {
  const p = Math.max(0, Math.min(1, Number.isFinite(slideProgress) ? slideProgress : 0));
  const ease = -(Math.cos(Math.PI * p) - 1) / 2;
  const dir = directionSign >= 0 ? 1 : -1;

  // Smooth horizontal & vertical orbital sweep + subtle push-in zoom
  const orbitX = Number((Math.sin((p - 0.5) * Math.PI) * 0.85 * dir).toFixed(4));
  const orbitY = Number((Math.sin(p * Math.PI * 2) * 0.35).toFixed(4));
  const zoomOffset = Number((0.065 * ease).toFixed(4));

  // Overscan >= 1.12 ensures max displacement never reveals blank edges
  const overscanScale = Number((1.12 + zoomOffset).toFixed(4));
  const displacementRatio = 0.038;

  return {
    overscanScale,
    orbitX,
    orbitY,
    zoomOffset,
    displacementRatio,
  };
}

/**
 * Computes the per-layer draw rectangle given a depth weight in [0, 1] (0 = far background, 1 = close foreground).
 * Near layers displace significantly more than background layers while maintaining safe overscan coverage.
 */
export function computeDepthLayerDrawRect(
  imgWidth: number,
  imgHeight: number,
  targetWidth: number,
  targetHeight: number,
  camera: DepthParallaxCameraState,
  depthWeight: number,
  baseRect?: { x: number; y: number; width: number; height: number }
): { x: number; y: number; width: number; height: number } {
  const w = Math.max(1, targetWidth);
  const h = Math.max(1, targetHeight);
  const clampedDepth = Math.max(0, Math.min(1, depthWeight));

  let coverW: number;
  let coverH: number;
  let centerX: number;
  let centerY: number;

  if (baseRect) {
    const extraScale = Math.max(1.08, camera.overscanScale + clampedDepth * 0.035);
    coverW = baseRect.width * extraScale;
    coverH = baseRect.height * extraScale;
    centerX = baseRect.x + baseRect.width / 2;
    centerY = baseRect.y + baseRect.height / 2;
  } else {
    const safeImgW = Math.max(1, imgWidth);
    const safeImgH = Math.max(1, imgHeight);
    const baseScale = Math.max(w / safeImgW, h / safeImgH);
    const finalScale = baseScale * Math.max(1.1, camera.overscanScale + clampedDepth * 0.035);
    coverW = safeImgW * finalScale;
    coverH = safeImgH * finalScale;
    centerX = w / 2;
    centerY = h / 2;
  }

  // Closer areas (depthWeight = 1 -> 1.0) displace significantly more than background (depthWeight = 0 -> 0.22)
  const parallaxFactor = 0.22 + clampedDepth * 0.78;
  const maxShiftX = Math.min(Math.max(0, (coverW - w) * 0.46), w * camera.displacementRatio);
  const maxShiftY = Math.min(Math.max(0, (coverH - h) * 0.46), h * camera.displacementRatio * 0.75);

  const shiftX = camera.orbitX * maxShiftX * parallaxFactor;
  const shiftY = camera.orbitY * maxShiftY * parallaxFactor;

  return {
    x: centerX - coverW / 2 + shiftX,
    y: centerY - coverH / 2 + shiftY,
    width: coverW,
    height: coverH,
  };
}

/**
 * Generates an instant local spatial + edge/contrast depth map from an RGBA pixel buffer.
 * Used as an immediate fallback while `@huggingface/transformers` is loading or if WebGPU/WASM fails.
 */
export function buildHeuristicDepthMapFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  smoothRadius: number = 3
): DepthMapData {
  const total = Math.max(0, width * height);
  const raw = new Float32Array(total);
  if (total === 0 || rgba.length < total * 4) {
    return { width, height, values: raw, fromNeuralModel: false };
  }

  for (let y = 0; y < height; y++) {
    const ny = y / Math.max(1, height - 1);
    // Vehicle subjects typically occupy center-to-lower-middle vertical zone
    const verticalPrior = Math.exp(-Math.pow((ny - 0.56) / 0.34, 2));
    const groundPrior = ny > 0.5 ? (ny - 0.5) * 0.45 : 0;

    for (let x = 0; x < width; x++) {
      const nx = x / Math.max(1, width - 1);
      const horizontalPrior = Math.exp(-Math.pow((nx - 0.5) / 0.42, 2));

      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Local contrast / edge energy against right & bottom neighbor
      const rightIdx = (y * width + Math.min(width - 1, x + 1)) * 4;
      const downIdx = (Math.min(height - 1, y + 1) * width + x) * 4;
      const edge =
        (Math.abs(r - rgba[rightIdx]) +
          Math.abs(g - rgba[rightIdx + 1]) +
          Math.abs(b - rgba[rightIdx + 2]) +
          Math.abs(r - rgba[downIdx]) +
          Math.abs(g - rgba[downIdx + 1]) +
          Math.abs(b - rgba[downIdx + 2])) /
        (255 * 6);

      raw[y * width + x] =
        verticalPrior * horizontalPrior * 0.62 +
        groundPrior * 0.22 +
        edge * 0.45 +
        lum * 0.14;
    }
  }

  const values = normalizeAndSmoothDepthBuffer(raw, width, height, smoothRadius);
  return {
    width,
    height,
    values,
    fromNeuralModel: false,
  };
}

function getImageCacheKey(source: string | DepthSourceImage): string {
  if (typeof source === 'string') {
    return source.length > 256
      ? `${source.slice(0, 128)}_${source.length}_${source.slice(-64)}`
      : source;
  }
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    const src = source.currentSrc || source.src || '';
    if (src) {
      return src.length > 256 ? `${src.slice(0, 128)}_${src.length}_${src.slice(-64)}` : src;
    }
    return `img_${source.naturalWidth || source.width}x${source.naturalHeight || source.height}`;
  }
  return `surface_${source.width}x${source.height}`;
}

function storeInDepthCache(key: string, data: DepthMapData): void {
  if (!key) return;
  if (depthMapCache.has(key)) {
    depthMapCache.delete(key);
  } else if (depthMapCache.size >= MAX_DEPTH_CACHE_ENTRIES) {
    const oldestKey = depthMapCache.keys().next().value;
    if (oldestKey !== undefined) {
      depthMapCache.delete(oldestKey);
    }
  }
  depthMapCache.set(key, data);
}

/**
 * Explicitly stores a depth map in the in-memory LRU cache under the given image source key.
 */
export function setCachedDepthMap(
  source: string | DepthSourceImage,
  data: DepthMapData
): void {
  const key = getImageCacheKey(source);
  storeInDepthCache(key, data);
}

/**
 * Returns a cached depth map synchronously if already computed for this image,
 * promoting the entry to most-recently-used in the LRU cache.
 */
export function getCachedDepthMap(
  source: string | DepthSourceImage
): DepthMapData | null {
  const key = getImageCacheKey(source);
  const hit = depthMapCache.get(key);
  if (!hit) return null;
  // Promote in LRU order
  depthMapCache.delete(key);
  depthMapCache.set(key, hit);
  return hit;
}

/**
 * Returns current memory cache statistics for depth maps and pre-sliced layer canvases.
 */
export function getDepthMapCacheStats(): {
  depthMapCount: number;
  maxEntries: number;
  inflightCount: number;
} {
  return {
    depthMapCount: depthMapCache.size,
    maxEntries: MAX_DEPTH_CACHE_ENTRIES,
    inflightCount: inflightDepthPromises.size,
  };
}

/**
 * Extracts a downsampled RGBA buffer from an HTMLImageElement or HTMLCanvasElement
 * and returns a synchronous heuristic depth map (and caches it if no neural map exists yet).
 */
export function getOrBuildImmediateDepthMap(
  source: DepthSourceImage,
  cacheKeyOverride?: string,
  gridSize: number = 96,
  debugOpts?: DepthDebugOptions
): DepthMapData | null {
  const key = cacheKeyOverride || getImageCacheKey(source);
  const existing = depthMapCache.get(key);
  if (existing) {
    const hitSnap = summarizeImageBuffers('depth:cache-hit', [
      {
        label: 'cachedDepthFloat32',
        width: existing.width,
        height: existing.height,
        bytesPerPixel: 4,
        byteLength: existing.values.byteLength,
        format: existing.fromNeuralModel ? 'Float32-neural' : 'Float32-heuristic',
      },
    ]);
    emitDepthMemoryTransition(debugOpts, 'depth:heuristic-cache-hit', hitSnap, hitSnap, {
      fromNeuralModel: existing.fromNeuralModel,
      cacheCount: depthMapCache.size,
    });
    return existing;
  }

  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return null;
  try {
    const srcW =
      (source as HTMLImageElement).naturalWidth || source.width || gridSize;
    const srcH =
      (source as HTMLImageElement).naturalHeight || source.height || gridSize;
    const aspect = srcW / Math.max(1, srcH);
    const w = aspect >= 1 ? gridSize : Math.max(32, Math.round(gridSize * aspect));
    const h = aspect >= 1 ? Math.max(32, Math.round(gridSize / aspect)) : gridSize;

    const beforeSnap = summarizeImageBuffers('depth:before-rgba-extract', [
      { label: 'sourceImageRGBA', width: srcW, height: srcH, bytesPerPixel: 4, format: 'RGBA8' },
      { label: 'tempDownsampleCanvasRGBA', width: w, height: h, bytesPerPixel: 4, format: 'RGBA8' },
    ]);

    const off = createDepthSurface(w, h);
    if (!off) return null;
    const octx = off.getContext('2d', { willReadFrequently: true }) as DepthContext2D | null;
    if (!octx) return null;
    octx.drawImage(source as CanvasImageSource, 0, 0, w, h);
    const rgba = octx.getImageData(0, 0, w, h).data;
    const rgbaByteLength = rgba.byteLength;
    const heuristic = buildHeuristicDepthMapFromRgba(rgba, w, h, 3);
    storeInDepthCache(key, heuristic);
    off.width = 0;
    off.height = 0;

    const afterSnap = summarizeImageBuffers('depth:after-heuristic-and-release', [
      { label: 'sourceImageRGBA', width: srcW, height: srcH, bytesPerPixel: 4, format: 'RGBA8' },
      { label: 'tempDownsampleCanvasRGBA', width: 0, height: 0, byteLength: 0, count: 0, format: 'released' },
      {
        label: 'heuristicDepthFloat32',
        width: heuristic.width,
        height: heuristic.height,
        byteLength: heuristic.values.byteLength,
        format: 'Float32',
      },
    ]);
    emitDepthMemoryTransition(debugOpts, 'depth:heuristic-rgba-to-float32', beforeSnap, afterSnap, {
      extractedRgbaBytes: rgbaByteLength,
      gridDims: `${w}x${h}`,
      cacheCount: depthMapCache.size,
    });
    return heuristic;
  } catch {
    return null;
  }
}

const attemptedNeuralKeys = new Set<string>();

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

function buildCompactInferenceDataUrl(
  source: string | HTMLImageElement,
  maxEdge: number = 224
): string {
  if (typeof source === 'string') return source;
  if (typeof document === 'undefined') return source.currentSrc || source.src || '';
  try {
    const srcW = source.naturalWidth || source.width || maxEdge;
    const srcH = source.naturalHeight || source.height || maxEdge;
    const scale = Math.min(1, maxEdge / Math.max(1, srcW, srcH));
    const w = Math.max(32, Math.round(srcW * scale));
    const h = Math.max(32, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return source.currentSrc || source.src || '';
    ctx.drawImage(source, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    return source.currentSrc || source.src || '';
  }
}

async function loadTransformersDepthPipeline(): Promise<any | null> {
  if (typeof window === 'undefined') return null;
  if (!depthPipelinePromise) {
    depthPipelinePromise = (async () => {
      try {
        const hasWebGpu =
          typeof navigator !== 'undefined' &&
          'gpu' in navigator &&
          typeof (navigator as any).gpu?.requestAdapter === 'function';

        let device: 'webgpu' | 'wasm' = 'wasm';
        if (hasWebGpu) {
          try {
            const adapter = await withTimeout(
              Promise.resolve((navigator as any).gpu.requestAdapter()),
              2200
            );
            if (adapter) {
              device = 'webgpu';
            }
          } catch {
            device = 'wasm';
          }
        }

        const transformers = await import('@huggingface/transformers');
        if (transformers.env) {
          transformers.env.allowLocalModels = false;
          const onnxWasm = (transformers.env as any)?.backends?.onnx?.wasm;
          if (onnxWasm) {
            onnxWasm.numThreads = Math.min(4, typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2);
            onnxWasm.proxy = true;
          }
        }

        const loadTask = transformers.pipeline(
          'depth-estimation',
          'Xenova/depth-anything-small-hf',
          {
            device,
            dtype: device === 'webgpu' ? 'q8' : 'fp32',
          }
        );
        // Generous 9s timeout for model download & initialization
        const pipelineInstance = await withTimeout(loadTask, 9000);
        if (!pipelineInstance && device === 'webgpu') {
          // Retry once with WASM fallback if WebGPU failed
          const fallbackTask = transformers.pipeline(
            'depth-estimation',
            'Xenova/depth-anything-small-hf',
            {
              device: 'wasm',
              dtype: 'fp32',
            }
          );
          return await withTimeout(fallbackTask, 8000);
        }
        return pipelineInstance || null;
      } catch {
        return null;
      }
    })();
  }
  return depthPipelinePromise;
}

/**
 * Lazily estimates a smoothed depth map for the given image URL or HTMLImageElement
 * using `@huggingface/transformers` in the browser, caching the result in memory.
 * Automatically falls back to the local spatial depth map if the model is unavailable or fails.
 */
export async function estimateImageDepthMap(
  source: string | HTMLImageElement,
  options?: { smoothRadius?: number; traceId?: string; onDebug?: DepthDebugEmitter }
): Promise<DepthMapData | null> {
  const key = getImageCacheKey(source);
  const debugOpts: DepthDebugOptions | undefined =
    options?.traceId || options?.onDebug
      ? { traceId: options.traceId, onDebug: options.onDebug }
      : undefined;
  const cached = depthMapCache.get(key);
  if (cached && (cached.fromNeuralModel || attemptedNeuralKeys.has(key))) {
    const cacheSnap = summarizeImageBuffers('depth:cache-hit', [
      {
        label: 'cachedDepthFloat32',
        width: cached.width,
        height: cached.height,
        byteLength: cached.values.byteLength,
        format: cached.fromNeuralModel ? 'Float32-neural' : 'Float32-heuristic',
      },
    ]);
    emitDepthMemoryTransition(debugOpts, 'depth:estimate-cache-hit', cacheSnap, cacheSnap, {
      fromNeuralModel: cached.fromNeuralModel,
      cacheCount: depthMapCache.size,
    });
    return cached;
  }

  const inflight = inflightDepthPromises.get(key);
  if (inflight) {
    return inflight;
  }

  const smoothRadius = options?.smoothRadius ?? 2;

  const task = (async (): Promise<DepthMapData | null> => {
    try {
      // Seed cache with immediate heuristic depth map so live preview never blocks
      let seededHeuristic: DepthMapData | null = null;
      if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
        seededHeuristic = getOrBuildImmediateDepthMap(source, key, 96, debugOpts);
      }
      attemptedNeuralKeys.add(key);

      const estimator = await loadTransformersDepthPipeline();
      if (!estimator) {
        return depthMapCache.get(key) || null;
      }

      const inputSrc = buildCompactInferenceDataUrl(source, 224);
      if (!inputSrc) {
        return depthMapCache.get(key) || null;
      }

      const inputStats = estimateDataUrlDecodedBytes(inputSrc);
      const beforeNeuralSnap = summarizeImageBuffers('depth:before-neural-inference', [
        {
          label: 'compactInferenceJpeg',
          byteLength: inputStats.approxPayloadBytes,
          format: inputStats.mimeType || 'image/jpeg',
        },
        ...(seededHeuristic
          ? [
              {
                label: 'seededHeuristicFloat32',
                width: seededHeuristic.width,
                height: seededHeuristic.height,
                byteLength: seededHeuristic.values.byteLength,
                format: 'Float32',
              },
            ]
          : []),
      ]);

      const result = await withTimeout(Promise.resolve(estimator(inputSrc)), 3500);
      const depthObj = Array.isArray(result) ? result[0]?.depth : (result as any)?.depth;
      if (
        depthObj &&
        depthObj.data &&
        typeof depthObj.width === 'number' &&
        typeof depthObj.height === 'number'
      ) {
        const w = depthObj.width;
        const h = depthObj.height;
        const rawData = depthObj.data as ArrayLike<number>;
        const channels = Math.max(1, Math.round(rawData.length / (w * h)));
        let monoBuffer: ArrayLike<number> = rawData;

        if (channels > 1) {
          const single = new Float32Array(w * h);
          for (let i = 0; i < w * h; i++) {
            single[i] = Number(rawData[i * channels]);
          }
          monoBuffer = single;
        }

        const values = normalizeAndSmoothDepthBuffer(monoBuffer, w, h, smoothRadius);
        const neuralDepth: DepthMapData = {
          width: w,
          height: h,
          values,
          fromNeuralModel: true,
        };
        storeInDepthCache(key, neuralDepth);

        const afterNeuralSnap = summarizeImageBuffers('depth:after-neural-normalize-smooth', [
          {
            label: 'neuralDepthFloat32',
            width: w,
            height: h,
            byteLength: values.byteLength,
            format: 'Float32-neural',
          },
        ]);
        emitDepthMemoryTransition(
          debugOpts,
          'depth:neural-normalize-smooth',
          beforeNeuralSnap,
          afterNeuralSnap,
          {
            rawChannels: channels,
            rawLength: rawData.length,
            smoothRadius,
            cacheCount: depthMapCache.size,
          }
        );
        return neuralDepth;
      }
    } catch {
      // Fallback gracefully to cached heuristic or 2D motion
    } finally {
      inflightDepthPromises.delete(key);
    }
    return depthMapCache.get(key) || null;
  })();

  inflightDepthPromises.set(key, task);
  return task;
}

/**
 * Builds 3 soft-feathered depth-slice canvases (background, mid-plane, foreground)
 * from a source image/canvas and its smoothed DepthMapData so 30fps Canvas 2D rendering
 * can displace each depth plane smoothly without per-pixel CPU bottlenecks during recording.
 */
export function buildDepthSliceCanvases(
  source: DepthSourceImage,
  depthMap: DepthMapData,
  workingWidth: number,
  workingHeight: number,
  debugOpts?: DepthDebugOptions
): DepthLayerBand[] {
  if (
    (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') ||
    depthMap.width <= 0 ||
    depthMap.height <= 0
  ) {
    return [];
  }

  const w = Math.max(64, Math.min(1280, Math.round(workingWidth)));
  const h = Math.max(64, Math.min(1280, Math.round(workingHeight)));
  const maskW = depthMap.width;
  const maskH = depthMap.height;
  const srcW = (source as HTMLImageElement).naturalWidth || source.width || w;
  const srcH = (source as HTMLImageElement).naturalHeight || source.height || h;

  const beforeSlicesSnap = summarizeImageBuffers('depth:before-slice-bands', [
    { label: 'bakedSourceRGBA', width: srcW, height: srcH, bytesPerPixel: 4, format: 'RGBA8' },
    {
      label: 'depthMapFloat32',
      width: maskW,
      height: maskH,
      byteLength: depthMap.values.byteLength,
      format: 'Float32',
    },
    {
      label: 'transientMaskImageDataRGBA',
      width: maskW,
      height: maskH,
      bytesPerPixel: 4,
      format: 'RGBA8-transient',
    },
  ]);

  // 3 depth bands: Background (0.0), Midground (0.55), Foreground (1.0)
  const bands: Array<{ center: number; spread: number; weight: number }> = [
    { center: 0.15, spread: 0.55, weight: 0.0 },
    { center: 0.55, spread: 0.42, weight: 0.55 },
    { center: 0.88, spread: 0.42, weight: 1.0 },
  ];

  const slices: DepthLayerBand[] = [];

  for (let bIdx = 0; bIdx < bands.length; bIdx++) {
    const band = bands[bIdx];
    const sliceCanvas = createDepthSurface(w, h);
    if (!sliceCanvas) continue;
    const sctx = sliceCanvas.getContext('2d') as DepthContext2D | null;
    if (!sctx) continue;

    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';

    if (bIdx === 0) {
      // Base background plane is drawn opaque so there are never holes between slices
      sctx.drawImage(source as CanvasImageSource, 0, 0, w, h);
      slices.push({ depthWeight: band.weight, canvas: sliceCanvas });
      continue;
    }

    // Build soft alpha mask at depthMap resolution, then scale smoothly to sliceCanvas
    const maskCanvas = createDepthSurface(maskW, maskH);
    if (!maskCanvas) continue;
    const mctx = maskCanvas.getContext('2d') as DepthContext2D | null;
    if (!mctx) continue;

    const imgData = mctx.createImageData(maskW, maskH);
    const data = imgData.data;
    const total = maskW * maskH;

    for (let i = 0; i < total; i++) {
      const d = depthMap.values[i];
      const dist = Math.abs(d - band.center);
      const norm = Math.max(0, 1 - dist / band.spread);
      // Smoothstep feathering for seamless layer transitions
      const alpha = norm * norm * (3 - 2 * norm);
      const p = i * 4;
      data[p] = 255;
      data[p + 1] = 255;
      data[p + 2] = 255;
      data[p + 3] = Math.round(alpha * 255);
    }
    mctx.putImageData(imgData, 0, 0);

    sctx.drawImage(source as CanvasImageSource, 0, 0, w, h);
    sctx.globalCompositeOperation = 'destination-in';
    try {
      sctx.filter = 'blur(4px)';
    } catch {
      // ignore if filter is unavailable
    }
    sctx.drawImage(maskCanvas as CanvasImageSource, 0, 0, w, h);
    sctx.filter = 'none';
    sctx.globalCompositeOperation = 'source-over';
    maskCanvas.width = 0;
    maskCanvas.height = 0;

    slices.push({ depthWeight: band.weight, canvas: sliceCanvas });
  }

  const afterSlicesSnap = summarizeImageBuffers('depth:after-slice-bands', [
    {
      label: 'depthSliceCanvasesRGBA',
      width: w,
      height: h,
      bytesPerPixel: 4,
      count: slices.length,
      format: 'RGBA8-feathered',
    },
    {
      label: 'transientMaskCanvasReleased',
      width: 0,
      height: 0,
      byteLength: 0,
      count: 0,
      format: 'released',
    },
  ]);

  emitDepthMemoryTransition(debugOpts, 'depth:slice-bands-baked', beforeSlicesSnap, afterSlicesSnap, {
    sliceDims: `${w}x${h}`,
    maskDims: `${maskW}x${maskH}`,
    bandWeights: slices.map((s) => s.depthWeight),
    fromNeuralModel: depthMap.fromNeuralModel,
  });

  return slices;
}

export type ReelsAspectFillMode = 'depth-3d-smart' | 'cover-crop' | 'contain-clean';

/**
 * Computes the uncropped 3D foreground subject base rectangle when a horizontal or square truck photo
 * is placed inside a vertical 9:16 Reels stage, ensuring 100% of the truck length (from bumper to implement)
 * remains visible while floating in 3D parallax space.
 */
export function computeNonProportional3dSubjectBaseRect(
  imgWidth: number,
  imgHeight: number,
  stageWidth: number,
  stageHeight: number,
  options?: {
    aspectFillMode?: ReelsAspectFillMode;
    userZoom?: number;
    userOffsetX?: number;
    userOffsetY?: number;
  }
): {
  isNonProportional: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const safeImgW = Math.max(1, imgWidth);
  const safeImgH = Math.max(1, imgHeight);
  const rw = Math.max(1, stageWidth);
  const rh = Math.max(1, stageHeight);

  const imgRatio = safeImgW / safeImgH;
  const stageRatio = rw / rh;
  const mode = options?.aspectFillMode || 'depth-3d-smart';

  // A photo is non-proportional to a vertical/portrait stage when its aspect ratio is >12% wider than the stage
  const isNonProportional = mode !== 'cover-crop' && imgRatio > stageRatio * 1.12;
  const userZoom = Math.max(0.5, Math.min(2.4, options?.userZoom ?? 1));
  const userOffsetX = Math.max(-1, Math.min(1, options?.userOffsetX ?? 0));
  const userOffsetY = Math.max(-1, Math.min(1, options?.userOffsetY ?? 0));

  if (!isNonProportional) {
    const coverScale = Math.max(rw / safeImgW, rh / safeImgH) * userZoom;
    const width = safeImgW * coverScale;
    const height = safeImgH * coverScale;
    return {
      isNonProportional: false,
      x: (rw - width) / 2 + userOffsetX * rw * 0.25,
      y: (rh - height) / 2 + userOffsetY * rh * 0.25,
      width,
      height,
    };
  }

  // Fit 100% of the truck width (with subtle 2% margin in depth-3d-smart so 3D orbit never exposes side gaps)
  const baseWidthFactor = mode === 'contain-clean' ? 0.98 : 1.03;
  const fitWidth = rw * baseWidthFactor * userZoom;
  const fitHeight = Math.min(rh * 0.94, fitWidth / imgRatio);
  const finalWidth = fitHeight * imgRatio;

  // Position slightly above vertical midpoint so the truck sits cleanly above the 3D typography dock
  const centerX = rw * 0.5 + userOffsetX * rw * 0.28;
  const centerY = rh * 0.44 + userOffsetY * rh * 0.28;

  return {
    isNonProportional: true,
    x: centerX - finalWidth * 0.5,
    y: centerY - fitHeight * 0.5,
    width: finalWidth,
    height: fitHeight,
  };
}

/**
 * Renders a 2.5D depth-parallax frame onto `ctx` inside the target stage `[rx, ry, rw, rh]`,
 * automatically falling back to `fallbackDraw2D` if depth slices or depth data are unavailable.
 * When a photo is not proportional to the vertical Reels stage (e.g. 4:3 or 16:9 truck photo in 9:16),
 * renders a 3-layer 3D Depth Ambient Stage (Parallax Backdrop + Ground Reflection Shadow + Full Uncropped 3D Subject).
 */
export function drawDepthParallaxStage(
  ctx: DepthContext2D,
  source: DepthSourceImage,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  slideProgress: number,
  directionSign: number,
  options?: {
    precomputedSlices?: DepthLayerBand[];
    depthMap?: DepthMapData | null;
    fallbackDraw2D?: () => void;
    aspectFillMode?: ReelsAspectFillMode;
    userZoom?: number;
    userOffsetX?: number;
    userOffsetY?: number;
    filterCss?: string;
  }
): boolean {
  const camera = computeDepthParallaxCameraState(slideProgress, directionSign);
  const slices = options?.precomputedSlices;
  const imgW = (source as HTMLImageElement).naturalWidth || source.width || rw;
  const imgH = (source as HTMLImageElement).naturalHeight || source.height || rh;

  const subjectLayout = computeNonProportional3dSubjectBaseRect(imgW, imgH, rw, rh, {
    aspectFillMode: options?.aspectFillMode,
    userZoom: options?.userZoom,
    userOffsetX: options?.userOffsetX,
    userOffsetY: options?.userOffsetY,
  });

  // Helper to paint the 3D atmospheric depth backdrop + mid-ground reflection + contact shadow for non-proportional photos
  const paintNonProportional3dAmbientStage = () => {
    const bgRect = computeDepthLayerDrawRect(imgW, imgH, rw, rh, camera, 0.0);

    // Layer 1: Deep 3D Parallax Atmospheric Backdrop (moves at far background parallax speed)
    ctx.save();
    try {
      ctx.filter = 'blur(22px) brightness(0.42) saturate(1.18)';
      ctx.drawImage(source, rx + bgRect.x, ry + bgRect.y, bgRect.width, bgRect.height);
    } catch {
      ctx.filter = 'none';
      ctx.drawImage(source, rx + bgRect.x, ry + bgRect.y, bgRect.width, bgRect.height);
    }
    ctx.restore();

    // Ambient studio depth gradient over backdrop
    const ambGrad = ctx.createLinearGradient(rx, ry, rx, ry + rh);
    ambGrad.addColorStop(0, 'rgba(2, 8, 23, 0.62)');
    ambGrad.addColorStop(0.28, 'rgba(4, 16, 43, 0.22)');
    ambGrad.addColorStop(0.72, 'rgba(4, 16, 43, 0.28)');
    ambGrad.addColorStop(1, 'rgba(2, 8, 23, 0.78)');
    ctx.fillStyle = ambGrad;
    ctx.fillRect(rx, ry, rw, rh);

    // Layer 2: Mid-Depth Ground Horizon Reflection & 3D Vehicle Contact Shadow (depthWeight = 0.45)
    const midShiftX = camera.orbitX * rw * camera.displacementRatio * 0.52;
    const midShiftY = camera.orbitY * rh * camera.displacementRatio * 0.42;
    const shadowCx = rx + subjectLayout.x + subjectLayout.width * 0.5 + midShiftX;
    const shadowCy = ry + subjectLayout.y + subjectLayout.height * 0.94 + midShiftY;
    const shadowRx = Math.max(24, subjectLayout.width * 0.48);
    const shadowRy = Math.max(12, subjectLayout.height * 0.14);

    ctx.save();
    const contactShadow = ctx.createRadialGradient(
      shadowCx,
      shadowCy,
      shadowRy * 0.15,
      shadowCx,
      shadowCy,
      shadowRx
    );
    contactShadow.addColorStop(0, 'rgba(2, 6, 18, 0.85)');
    contactShadow.addColorStop(0.55, 'rgba(2, 6, 18, 0.42)');
    contactShadow.addColorStop(1, 'rgba(2, 6, 18, 0)');
    ctx.fillStyle = contactShadow;
    ctx.beginPath();
    ctx.ellipse(shadowCx, shadowCy, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (slices && slices.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    if (subjectLayout.isNonProportional) {
      paintNonProportional3dAmbientStage();

      const baseRect = {
        x: subjectLayout.x,
        y: subjectLayout.y,
        width: subjectLayout.width,
        height: subjectLayout.height,
      };

      for (let idx = 0; idx < slices.length; idx++) {
        const slice = slices[idx];
        const rect = computeDepthLayerDrawRect(
          slice.canvas.width,
          slice.canvas.height,
          rw,
          rh,
          camera,
          slice.depthWeight,
          baseRect
        );
        ctx.save();
        if (idx === 0) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
          ctx.shadowBlur = Math.round(rw * 0.032);
          ctx.shadowOffsetY = Math.round(rh * 0.01);
        }
        if (options?.filterCss && options.filterCss !== 'none') {
          try {
            ctx.filter = options.filterCss;
          } catch {
            // ignore unsupported filter
          }
        }
        ctx.drawImage(slice.canvas, rx + rect.x, ry + rect.y, rect.width, rect.height);
        ctx.restore();
      }
    } else {
      for (const slice of slices) {
        const rect = computeDepthLayerDrawRect(
          slice.canvas.width,
          slice.canvas.height,
          rw,
          rh,
          camera,
          slice.depthWeight
        );
        ctx.drawImage(slice.canvas, rx + rect.x, ry + rect.y, rect.width, rect.height);
      }
    }

    ctx.restore();
    return true;
  }

  const depthMap = options?.depthMap || getOrBuildImmediateDepthMap(source);
  if (!depthMap || depthMap.values.length === 0) {
    options?.fallbackDraw2D?.();
    return false;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  if (subjectLayout.isNonProportional) {
    paintNonProportional3dAmbientStage();

    const baseRect = {
      x: subjectLayout.x,
      y: subjectLayout.y,
      width: subjectLayout.width,
      height: subjectLayout.height,
    };

    const midRect = computeDepthLayerDrawRect(imgW, imgH, rw, rh, camera, 0.55, baseRect);
    const fgRect = computeDepthLayerDrawRect(imgW, imgH, rw, rh, camera, 1.0, baseRect);

    // Mid-plane Subject Layer with 3D elevation drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = Math.round(rw * 0.035);
    ctx.shadowOffsetY = Math.round(rh * 0.012);
    if (options?.filterCss && options.filterCss !== 'none') {
      try {
        ctx.filter = options.filterCss;
      } catch {
        // ignore
      }
    }
    ctx.drawImage(source, rx + midRect.x, ry + midRect.y, midRect.width, midRect.height);
    ctx.restore();

    // Foreground Subject Parallax Plane (shifts further on camera orbit for 2.5D depth effect)
    ctx.save();
    ctx.globalAlpha = 0.94;
    if (options?.filterCss && options.filterCss !== 'none') {
      try {
        ctx.filter = options.filterCss;
      } catch {
        // ignore
      }
    }
    ctx.drawImage(source, rx + fgRect.x, ry + fgRect.y, fgRect.width, fgRect.height);
    ctx.restore();

    // Subtle top & bottom horizon edge feathering on the uncropped foreground photo
    const featherH = Math.max(12, Math.round(fgRect.height * 0.085));
    const topFeatherY = ry + fgRect.y;
    const topFeather = ctx.createLinearGradient(0, topFeatherY, 0, topFeatherY + featherH);
    topFeather.addColorStop(0, 'rgba(3, 10, 26, 0.52)');
    topFeather.addColorStop(1, 'rgba(3, 10, 26, 0)');
    ctx.fillStyle = topFeather;
    ctx.fillRect(rx + fgRect.x, topFeatherY, fgRect.width, featherH);

    const botFeatherY = ry + fgRect.y + fgRect.height - featherH;
    const botFeather = ctx.createLinearGradient(0, botFeatherY, 0, botFeatherY + featherH);
    botFeather.addColorStop(0, 'rgba(3, 10, 26, 0)');
    botFeather.addColorStop(1, 'rgba(3, 10, 26, 0.56)');
    ctx.fillStyle = botFeather;
    ctx.fillRect(rx + fgRect.x, botFeatherY, fgRect.width, featherH);

    ctx.restore();
    return true;
  }

  // Proportional photo: direct 2.5D multi-plane projection with full cover overscan
  const bgRect = computeDepthLayerDrawRect(imgW, imgH, rw, rh, camera, 0.0);
  const midRect = computeDepthLayerDrawRect(imgW, imgH, rw, rh, camera, 0.55);
  const fgRect = computeDepthLayerDrawRect(imgW, imgH, rw, rh, camera, 1.0);

  // 1. Far background plane
  ctx.drawImage(source, rx + bgRect.x, ry + bgRect.y, bgRect.width, bgRect.height);

  // 2. Mid-depth plane
  ctx.globalAlpha = 0.88;
  ctx.drawImage(source, rx + midRect.x, ry + midRect.y, midRect.width, midRect.height);

  // 3. Near foreground subject plane with greater parallax shift
  ctx.globalAlpha = 0.96;
  ctx.drawImage(source, rx + fgRect.x, ry + fgRect.y, fgRect.width, fgRect.height);

  ctx.restore();
  return true;
}

export function clearDepthMapCache(): void {
  depthMapCache.clear();
  inflightDepthPromises.clear();
  attemptedNeuralKeys.clear();
}
