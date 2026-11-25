import { DEFAULT_TRUCK_FALLBACK_IMAGE } from './imageOptimization';

export interface GalleryImageItem {
  id: string;
  url: string;
  alt: string;
  caption?: string;
}

export const DEFAULT_MIN_ZOOM = 1;
export const DEFAULT_MAX_ZOOM = 3;
export const ZOOM_STEP = 0.5;
export const SWIPE_THRESHOLD_PX = 48;

export function wrapGalleryIndex(index: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const normalized = Math.trunc(index) % total;
  return normalized < 0 ? normalized + total : normalized;
}

export function clampZoomLevel(
  zoom: number,
  min = DEFAULT_MIN_ZOOM,
  max = DEFAULT_MAX_ZOOM
): number {
  if (!Number.isFinite(zoom)) return min;
  const clamped = Math.max(min, Math.min(max, zoom));
  return Math.round(clamped * 100) / 100;
}

export function nextZoomToggle(currentZoom: number): number {
  if (currentZoom < 1.5) return 2;
  if (currentZoom < 2.4) return 2.75;
  return 1;
}

export function detectSwipeAction(
  deltaX: number,
  deltaY: number,
  threshold = SWIPE_THRESHOLD_PX
): 'next' | 'prev' | null {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return null;
  // Ignore mostly vertical gestures so natural scroll/pan isn't misinterpreted as slide swipe
  if (Math.abs(deltaX) < threshold || Math.abs(deltaX) < Math.abs(deltaY) * 1.2) {
    return null;
  }
  return deltaX < 0 ? 'next' : 'prev';
}

export type LightboxKeyAction =
  | 'close'
  | 'prev'
  | 'next'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'
  | null;

export function resolveLightboxKeyAction(key: string): LightboxKeyAction {
  switch (key) {
    case 'Escape':
      return 'close';
    case 'ArrowLeft':
      return 'prev';
    case 'ArrowRight':
      return 'next';
    case '+':
    case '=':
      return 'zoom-in';
    case '-':
    case '_':
      return 'zoom-out';
    case '0':
      return 'zoom-reset';
    default:
      return null;
  }
}

export function normalizeGalleryImages(
  rawImages: ReadonlyArray<{ id?: string; image_url?: string | null; principal?: boolean; ordem?: number }> | undefined,
  title: string,
  fallbackSrc = DEFAULT_TRUCK_FALLBACK_IMAGE
): GalleryImageItem[] {
  const safeTitle = (title || 'Anúncio de veículo').trim();
  const valid = (rawImages || [])
    .filter((img): img is { id?: string; image_url: string; principal?: boolean; ordem?: number } =>
      Boolean(img && typeof img.image_url === 'string' && img.image_url.trim().length > 0)
    )
    .map((img, idx) => ({
      id: img.id || `img-${idx}`,
      url: img.image_url.trim(),
      alt: `${safeTitle} — foto ${idx + 1}`,
      caption: safeTitle,
    }));

  if (valid.length > 0) return valid;

  return [
    {
      id: 'fallback-0',
      url: fallbackSrc,
      alt: safeTitle,
      caption: safeTitle,
    },
  ];
}
