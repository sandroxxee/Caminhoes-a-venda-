/**
 * Dedicated Image Processor Web Worker using OffscreenCanvas.
 *
 * Offloads ALL heavy pixel work from the main UI thread:
 * 1. `preprocess_batch`: Processes photos in groups of 3 off-thread — fetches URL
 *    blobs when needed, computes SHA-256 content fingerprints, decodes via
 *    `createImageBitmap`, resizes compressed JPEG previews (<=1440px), and runs
 *    256px chromatic white-balance pre-analysis via `OffscreenCanvas`.
 * 2. `enhance_render`: Applies LUT tonal curves, white-balance-safe RGB scaling,
 *    Rec.709 saturation, bright neutral cab protection, sky tint, and optical
 *    vignette inside `OffscreenCanvas`, returning a ready-to-cache PNG Blob.
 */

import {
  analyzeImageColorBalance,
  ColorBalanceProfile,
  computeWhiteBalanceSafeChannelScale,
} from '../components/AiStudio/colorBalanceAnalyzer';
import { buildToneLut } from '../creative/aiEditorialRenderer';
import type { AiPhotoGrade } from '../creative/aiImageLabEngine';
import {
  computeBlobFingerprint,
  computeStringFingerprint,
} from '../components/AiStudio/enhanceCacheDb';

export interface ImageProcessorBatchItem {
  id: string;
  /** Raw uploaded File/Blob decoded off-thread via createImageBitmap + OffscreenCanvas */
  blob?: Blob;
  /** Optional external/data image URL fetched inside the worker */
  imageUrl?: string;
  /** Fallback RGBA pixel buffer when OffscreenCanvas is unavailable */
  buffer?: ArrayBuffer;
  width?: number;
  height?: number;
  maxPreviewDim?: number;
  maxSampleDim?: number;
}

export interface ImageProcessorBatchRequest {
  type: 'preprocess_batch';
  batchId: number;
  items: ImageProcessorBatchItem[];
}

export interface ImageProcessorItemResult {
  id: string;
  imageKey: string | null;
  width: number;
  height: number;
  previewBlob: Blob | null;
  profile: ColorBalanceProfile | null;
  usedOffscreenCanvas: boolean;
  error?: string;
}

export interface ImageProcessorBatchResponse {
  type: 'preprocess_batch_result';
  batchId: number;
  results: ImageProcessorItemResult[];
}

export interface ImageProcessorEnhanceRequest {
  type: 'enhance_render';
  requestId: number;
  sourceBlob: Blob;
  grade: AiPhotoGrade;
  colorProfile: ColorBalanceProfile | null;
  preserveWhiteBalance: boolean;
  maxDim?: number;
}

export interface ImageProcessorEnhanceResponse {
  type: 'enhance_render_result';
  requestId: number;
  enhancedBlob: Blob | null;
  width: number;
  height: number;
  usedOffscreenCanvas: boolean;
  error?: string;
}

export type ImageProcessorWorkerRequest =
  | ImageProcessorBatchRequest
  | ImageProcessorEnhanceRequest;

export type ImageProcessorWorkerResponse =
  | ImageProcessorBatchResponse
  | ImageProcessorEnhanceResponse;

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').padEnd(6, '0').slice(0, 6);
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 15, g: 23, b: 42 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

async function resolveItemBlob(item: ImageProcessorBatchItem): Promise<Blob | null> {
  if (item.blob) return item.blob;
  if (!item.imageUrl) return null;
  try {
    const res = await fetch(item.imageUrl, { mode: 'cors' });
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

async function preprocessItemOffThread(
  item: ImageProcessorBatchItem
): Promise<ImageProcessorItemResult> {
  const maxSampleDim = Math.max(96, Math.min(384, item.maxSampleDim ?? 256));
  const maxPreviewDim = Math.max(480, Math.min(1600, item.maxPreviewDim ?? 1440));

  const sourceBlob = await resolveItemBlob(item);

  // Primary zero-main-thread OffscreenCanvas + createImageBitmap pipeline
  if (
    sourceBlob &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  ) {
    let bitmap: ImageBitmap | null = null;
    try {
      const imageKey = await computeBlobFingerprint(sourceBlob);
      bitmap = await createImageBitmap(sourceBlob);
      const natW = bitmap.width || 1;
      const natH = bitmap.height || 1;

      // 1. Pre-process compressed preview blob (<= 1440px) off the main thread
      const previewScale = Math.min(1, maxPreviewDim / Math.max(natW, natH));
      const pw = Math.max(1, Math.round(natW * previewScale));
      const ph = Math.max(1, Math.round(natH * previewScale));
      const previewCanvas = new OffscreenCanvas(pw, ph);
      const pctx = previewCanvas.getContext('2d');
      let previewBlob: Blob | null = sourceBlob;
      if (pctx) {
        pctx.imageSmoothingEnabled = true;
        pctx.imageSmoothingQuality = 'high';
        pctx.drawImage(bitmap, 0, 0, pw, ph);
        previewBlob = await previewCanvas.convertToBlob({
          type: 'image/jpeg',
          quality: 0.88,
        });
      }

      // 2. High-precision 256px chromatic & white-balance analysis off the main thread
      const sampleScale = Math.min(1, maxSampleDim / Math.max(natW, natH));
      const sw = Math.max(1, Math.round(natW * sampleScale));
      const sh = Math.max(1, Math.round(natH * sampleScale));
      const sampleCanvas = new OffscreenCanvas(sw, sh);
      const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) {
        return {
          id: item.id,
          imageKey,
          width: natW,
          height: natH,
          previewBlob,
          profile: null,
          usedOffscreenCanvas: true,
          error: 'Contexto 2D indisponível no OffscreenCanvas.',
        };
      }

      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(bitmap, 0, 0, sw, sh);
      const imageData = sctx.getImageData(0, 0, sw, sh);
      const profile = analyzeImageColorBalance(imageData.data, sw, sh);

      return {
        id: item.id,
        imageKey,
        width: natW,
        height: natH,
        previewBlob,
        profile,
        usedOffscreenCanvas: true,
      };
    } catch (err: unknown) {
      return {
        id: item.id,
        imageKey: item.imageUrl ? `url:${computeStringFingerprint(item.imageUrl)}` : null,
        width: 0,
        height: 0,
        previewBlob: sourceBlob,
        profile: null,
        usedOffscreenCanvas: true,
        error:
          err instanceof Error
            ? err.message
            : 'Falha ao pré-processar imagem via OffscreenCanvas.',
      };
    } finally {
      bitmap?.close();
    }
  }

  // Fallback path for environments without OffscreenCanvas (pre-sampled RGBA buffer)
  if (item.buffer && item.width && item.height) {
    try {
      const pixels = new Uint8ClampedArray(item.buffer);
      const profile = analyzeImageColorBalance(pixels, item.width, item.height);
      const imageKey = sourceBlob
        ? await computeBlobFingerprint(sourceBlob)
        : item.imageUrl
          ? `url:${computeStringFingerprint(item.imageUrl)}`
          : null;
      return {
        id: item.id,
        imageKey,
        width: item.width,
        height: item.height,
        previewBlob: sourceBlob,
        profile,
        usedOffscreenCanvas: false,
      };
    } catch (err: unknown) {
      return {
        id: item.id,
        imageKey: null,
        width: 0,
        height: 0,
        previewBlob: null,
        profile: null,
        usedOffscreenCanvas: false,
        error:
          err instanceof Error ? err.message : 'Falha ao analisar buffer de pixels.',
      };
    }
  }

  return {
    id: item.id,
    imageKey: item.imageUrl ? `url:${computeStringFingerprint(item.imageUrl)}` : null,
    width: 0,
    height: 0,
    previewBlob: sourceBlob,
    profile: null,
    usedOffscreenCanvas: false,
    error: 'Dados de imagem indisponíveis para análise cromática no Worker.',
  };
}

async function enhanceImageOffThread(
  req: ImageProcessorEnhanceRequest
): Promise<ImageProcessorEnhanceResponse> {
  if (
    typeof OffscreenCanvas === 'undefined' ||
    typeof createImageBitmap !== 'function'
  ) {
    return {
      type: 'enhance_render_result',
      requestId: req.requestId,
      enhancedBlob: null,
      width: 0,
      height: 0,
      usedOffscreenCanvas: false,
      error: 'OffscreenCanvas indisponível neste navegador.',
    };
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(req.sourceBlob);
    const maxDim = Math.max(480, Math.min(1600, req.maxDim ?? 1440));
    const srcW = bitmap.width || 1280;
    const srcH = bitmap.height || 853;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));

    const offscreen = new OffscreenCanvas(w, h);
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return {
        type: 'enhance_render_result',
        requestId: req.requestId,
        enhancedBlob: null,
        width: w,
        height: h,
        usedOffscreenCanvas: true,
        error: 'Contexto 2D indisponível no OffscreenCanvas.',
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);

    const { grade, colorProfile, preserveWhiteBalance } = req;
    const hasPixelGrade =
      Math.abs(grade.exposure) > 0.005 ||
      Math.abs(grade.contrast) > 0.005 ||
      Math.abs(grade.saturation) > 0.005 ||
      Math.abs(grade.warmth) > 0.005 ||
      grade.clarity > 0.005;

    if (hasPixelGrade) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const lut = buildToneLut(grade);
      const sat = 1 + grade.saturation * 0.85;
      const chScale = computeWhiteBalanceSafeChannelScale(
        grade.warmth,
        colorProfile,
        preserveWhiteBalance
      );
      const protectNeutralHighlights = Boolean(preserveWhiteBalance && colorProfile);

      for (let i = 0; i < data.length; i += 4) {
        const origR = data[i];
        const origG = data[i + 1];
        const origB = data[i + 2];

        const baseR = lut[origR];
        const baseG = lut[origG];
        const baseB = lut[origB];

        let r = baseR * chScale.r;
        let g = baseG * chScale.g;
        let b = baseB * chScale.b;

        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = luma + (r - luma) * sat;
        g = luma + (g - luma) * sat;
        b = luma + (b - luma) * sat;

        // Preserve original white balance on neutral bright cab/chrome highlights
        if (protectNeutralHighlights) {
          const maxOrig =
            origR > origG
              ? origR > origB
                ? origR
                : origB
              : origG > origB
                ? origG
                : origB;
          const minOrig =
            origR < origG
              ? origR < origB
                ? origR
                : origB
              : origG < origB
                ? origG
                : origB;
          const chromaOrig = maxOrig - minOrig;
          if (maxOrig >= 165 && chromaOrig <= 38) {
            const neutrality = (1 - chromaOrig / 38) * ((maxOrig - 165) / 90);
            const blend = neutrality > 0.85 ? 0.85 : neutrality;
            r = r * (1 - blend) + baseR * blend;
            g = g * (1 - blend) + baseG * blend;
            b = b * (1 - blend) + baseB * blend;
          }
        }

        data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
        data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }

      ctx.putImageData(imgData, 0, 0);
    }

    // Subtle atmospheric sky tint
    if (grade.skyTintStrength > 0.01) {
      const { r, g, b } = hexToRgb(grade.skyTintHex);
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.44);
      skyGrad.addColorStop(
        0,
        `rgba(${r}, ${g}, ${b}, ${(grade.skyTintStrength * 0.78).toFixed(3)})`
      );
      skyGrad.addColorStop(
        0.55,
        `rgba(${r}, ${g}, ${b}, ${(grade.skyTintStrength * 0.2).toFixed(3)})`
      );
      skyGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.44);
    }

    // Soft optical vignette
    if (grade.vignette > 0.01) {
      const outerR = Math.hypot(w, h) * 0.58;
      const vig = ctx.createRadialGradient(
        w / 2,
        h / 2,
        outerR * 0.38,
        w / 2,
        h / 2,
        outerR
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(0,0,0,${(grade.vignette * 0.65).toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    const enhancedBlob = await offscreen.convertToBlob({ type: 'image/png' });
    return {
      type: 'enhance_render_result',
      requestId: req.requestId,
      enhancedBlob,
      width: w,
      height: h,
      usedOffscreenCanvas: true,
    };
  } catch (err: unknown) {
    return {
      type: 'enhance_render_result',
      requestId: req.requestId,
      enhancedBlob: null,
      width: 0,
      height: 0,
      usedOffscreenCanvas: true,
      error:
        err instanceof Error ? err.message : 'Falha ao renderizar realce no Worker.',
    };
  } finally {
    bitmap?.close();
  }
}

self.onmessage = async (event: MessageEvent<ImageProcessorWorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'enhance_render') {
    const response = await enhanceImageOffThread(msg);
    self.postMessage(response);
    return;
  }

  // Default: preprocess_batch (up to 3 photos concurrently off main thread)
  const results = await Promise.all(
    msg.items.map((item) => preprocessItemOffThread(item))
  );
  const response: ImageProcessorBatchResponse = {
    type: 'preprocess_batch_result',
    batchId: msg.batchId,
    results,
  };
  self.postMessage(response);
};
