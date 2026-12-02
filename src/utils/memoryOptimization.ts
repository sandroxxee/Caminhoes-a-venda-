/**
 * Pure utilities and browser helpers for reducing memory usage,
 * compressing uploaded photos, bounding persisted collections,
 * and safely writing to localStorage without quota crashes.
 */

export interface Dimensions {
  width: number;
  height: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_LIMITS = {
  auditLogs: 50,
  chatMessages: 100,
  campaigns: 30,
  valuationLetters: 40,
  savedSearches: 25,
  priceWatches: 50,
  priceAlerts: 50,
} as const;

/**
 * Computes scaled dimensions preserving aspect ratio so neither side
 * exceeds maxDimension. Never upscales smaller images.
 */
export function computeCompressedSize(
  width: number,
  height: number,
  maxDimension = 1200
): Dimensions {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const safeMax = Math.max(64, Math.round(maxDimension));
  const longest = Math.max(safeW, safeH);

  if (longest <= safeMax) {
    return { width: safeW, height: safeH };
  }

  const ratio = safeMax / longest;
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio)),
  };
}

/**
 * Keeps a collection bounded to at most maxItems entries, preventing
 * unbounded RAM and localStorage growth over long browsing sessions.
 */
export function pruneBoundedList<T>(items: readonly T[], maxItems: number): T[] {
  if (maxItems <= 0) return [];
  if (items.length <= maxItems) return [...items];
  return items.slice(0, maxItems);
}

/**
 * Safely parses JSON from storage with fallback on corruption or missing key.
 */
export function safeStorageRead<T>(
  storage: Pick<StorageLike, 'getItem'> | null | undefined,
  key: string,
  fallback: T
): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Safely writes serialized JSON to storage. If QuotaExceededError happens,
 * evicts low-priority keys (e.g. old audit logs) and retries once.
 */
export function safeStorageWrite(
  storage: StorageLike | null | undefined,
  key: string,
  value: unknown,
  evictableKeys: readonly string[] = ['cv_audit_logs', 'cv_saved_searches']
): boolean {
  if (!storage) return false;
  const serialized = JSON.stringify(value);
  try {
    storage.setItem(key, serialized);
    return true;
  } catch {
    for (const evictKey of evictableKeys) {
      if (evictKey !== key) {
        try {
          storage.removeItem(evictKey);
        } catch {
          // ignore
        }
      }
    }
    try {
      storage.setItem(key, serialized);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Immediately releases an HTMLCanvasElement or OffscreenCanvas GPU/RAM pixel buffer.
 */
export function releaseCanvasMemory(
  canvas: HTMLCanvasElement | OffscreenCanvas | null | undefined
): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Compresses a browser File image to a lightweight JPEG data URL
 * (max 1200px longest side, quality 0.8) so uploaded truck photos
 * don't bloat browser RAM or exceed localStorage limits.
 */
export function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1200,
  quality = 0.8
): Promise<string | null> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };

    img.onload = () => {
      try {
        const { width, height } = computeCompressedSize(
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
          maxDimension
        );
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          releaseCanvasMemory(canvas);
          cleanup();
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        releaseCanvasMemory(canvas);
        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        resolve(null);
      }
    };

    img.onerror = () => {
      cleanup();
      resolve(null);
    };

    img.src = objectUrl;
  });
}

/**
 * Compresses an uploaded logo or sticker image while preserving alpha transparency
 * (PNG/WebP, max 720px longest side) so Creative Studio and Feirão uploads stay lightweight.
 */
export function compressTransparentImageFileToDataUrl(
  file: File,
  maxDimension = 720
): Promise<string | null> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
    };

    img.onload = () => {
      try {
        const { width, height } = computeCompressedSize(
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
          maxDimension
        );
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          releaseCanvasMemory(canvas);
          cleanup();
          resolve(null);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        // Prefer WebP with alpha when supported and smaller; fall back to PNG
        let dataUrl = canvas.toDataURL('image/webp', 0.9);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/png');
        }
        releaseCanvasMemory(canvas);
        cleanup();
        resolve(dataUrl);
      } catch {
        cleanup();
        resolve(null);
      }
    };

    img.onerror = () => {
      cleanup();
      resolve(null);
    };

    img.src = objectUrl;
  });
}
