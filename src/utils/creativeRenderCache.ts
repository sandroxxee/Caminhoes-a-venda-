import type { TruckItem } from '../types';
import type { FeiraoGridConfig } from '../creative/feiraoGridRenderer';

/**
 * Bounded LRU cache backed by native Map insertion order.
 * Keeps memory usage strictly capped while avoiding repeated API calls and canvas exports.
 */
export class LruCache<K, V> {
  private readonly store = new Map<K, V>();
  private readonly maxSize: number;

  constructor(maxSize: number) {
    this.maxSize = Math.max(1, Math.floor(maxSize));
  }

  get size(): number {
    return this.store.size;
  }

  has(key: K): boolean {
    return this.store.has(key);
  }

  get(key: K): V | undefined {
    if (!this.store.has(key)) return undefined;
    const value = this.store.get(key) as V;
    // Promote to most-recently-used
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxSize) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, value);
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

export interface CreativeAiCachedPack {
  kicker?: string;
  headline?: string;
  subheadline?: string;
  specChips?: string[];
  ctaText?: string;
  reelsScenes?: string[];
  captions?: {
    whatsapp?: string;
    instagramFeed?: string;
    reelsStatus?: string;
  };
  model?: string;
}

export interface CachedPngExport {
  blob: Blob;
  width: number;
  height: number;
}

export const aiCreativePackCache = new LruCache<string, CreativeAiCachedPack>(12);
export const feiraoGridBlobCache = new LruCache<string, CachedPngExport>(4);

export function clearCreativeRenderCaches(): number {
  const cleared = aiCreativePackCache.size + feiraoGridBlobCache.size;
  aiCreativePackCache.clear();
  feiraoGridBlobCache.clear();
  return cleared;
}

/**
 * Builds a deterministic cache key for AI creative text/script generation so
 * repeating the same truck + objective + price doesn't re-hit the Gemini API.
 */
export function buildAiPromptCacheKey(params: {
  truckId: string;
  objective: string;
  brandName: string;
  priceText: string;
  whatsapp: string;
}): string {
  return [
    params.truckId.trim(),
    params.objective.trim().toLowerCase(),
    params.brandName.trim().toLowerCase(),
    params.priceText.trim(),
    params.whatsapp.replace(/\D/g, ''),
  ].join('|');
}

/**
 * Builds a deterministic signature for a Feirão 2x2 grid render so unchanged
 * exports (e.g. Download followed by Copy) return immediately from cache.
 */
export function buildFeiraoGridCacheKey(
  config: FeiraoGridConfig,
  trucks: readonly {
    id: string;
    titulo?: string;
    preco: number;
    imagens?: readonly { image_url: string }[];
  }[]
): string {
  const truckSig = trucks
    .slice(0, 4)
    .map((t) => {
      const adj = config.adjustmentsByTruckId?.[t.id];
      const photo = t.imagens?.[0]?.image_url || '';
      return `${t.id}:${t.preco}:${photo.slice(-36)}:${adj ? `${adj.zoom.toFixed(2)},${adj.offsetX.toFixed(2)},${adj.offsetY.toFixed(2)}` : 'def'}`;
    })
    .join(';');

  const logoSig = config.brandLogoDataUrl
    ? `${config.brandLogoDataUrl.length}:${config.brandLogoDataUrl.slice(-24)}`
    : 'default-logo';

  return [
    config.format,
    config.theme || 'showroom-obsidian',
    config.campaignTitle.trim(),
    config.campaignSubtitle.trim(),
    config.brandName.trim(),
    config.whatsapp.trim(),
    config.catalogUrl.trim(),
    config.accentColor.toLowerCase(),
    config.photoEnhancement,
    config.showPrice ? '1' : '0',
    config.showQrCode ? '1' : '0',
    logoSig,
    truckSig,
  ].join('|');
}

export interface OffscreenRenderSurface {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  isOffscreen: boolean;
  release: () => void;
}

/**
 * Creates an OffscreenCanvas surface when supported by the browser (avoiding DOM
 * node allocation and enabling async `convertToBlob` encoding), with seamless
 * fallback to an in-memory HTMLCanvasElement.
 */
export function createOffscreenRenderSurface(
  width: number,
  height: number
): OffscreenRenderSurface {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));

  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const offscreen = new OffscreenCanvas(safeW, safeH);
      const ctx = offscreen.getContext('2d') as unknown as CanvasRenderingContext2D | null;
      if (ctx) {
        return {
          canvas: offscreen,
          ctx,
          isOffscreen: true,
          release: () => {
            offscreen.width = 0;
            offscreen.height = 0;
          },
        };
      }
    } catch {
      // Fallback below
    }
  }

  const domCanvas = document.createElement('canvas');
  domCanvas.width = safeW;
  domCanvas.height = safeH;
  const ctx = domCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto Canvas 2D indisponível neste navegador.');
  }

  return {
    canvas: domCanvas,
    ctx,
    isOffscreen: false,
    release: () => {
      domCanvas.width = 0;
      domCanvas.height = 0;
    },
  };
}

/**
 * Encodes a render surface to a PNG Blob asynchronously (`convertToBlob` on
 * OffscreenCanvas or `toBlob` on HTMLCanvasElement).
 */
export async function surfaceToPngBlob(surface: OffscreenRenderSurface): Promise<Blob> {
  if (surface.isOffscreen && 'convertToBlob' in surface.canvas) {
    return (surface.canvas as OffscreenCanvas).convertToBlob({
      type: 'image/png',
      quality: 1.0,
    });
  }

  const htmlCanvas = surface.canvas as HTMLCanvasElement;
  return new Promise<Blob>((resolve, reject) => {
    htmlCanvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao gerar imagem PNG.'));
      },
      'image/png',
      1.0
    );
  });
}

/**
 * Yields control back to the browser paint loop between heavy batch renders so
 * progress bars, toasts, and UI buttons remain responsive.
 */
export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        window.setTimeout(resolve, 0);
      });
      return;
    }
    setTimeout(resolve, 0);
  });
}
