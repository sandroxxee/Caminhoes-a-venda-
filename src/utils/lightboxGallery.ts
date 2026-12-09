import { DEFAULT_TRUCK_FALLBACK_IMAGE } from './imageOptimization';

export interface GalleryImageItem {
  id: string;
  url: string;
  alt: string;
  caption?: string;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface TapRecord {
  x: number;
  y: number;
  time: number;
}

export const DEFAULT_MIN_ZOOM = 1;
export const DEFAULT_MAX_ZOOM = 3;
export const DEFAULT_PINCH_MAX_ZOOM = 4;
export const ZOOM_STEP = 0.5;
export const SWIPE_THRESHOLD_PX = 48;
export const SWIPE_VELOCITY_THRESHOLD = 0.42; // px per ms
export const VERTICAL_DISMISS_THRESHOLD_PX = 110;
export const DOUBLE_TAP_MAX_DELAY_MS = 300;
export const DOUBLE_TAP_MAX_DISTANCE_PX = 36;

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

/**
 * Euclidean distance between two touch points (used for pinch-to-zoom).
 */
export function calculateTouchDistance(p1: Point2D, p2: Point2D): number {
  if (
    !Number.isFinite(p1.x) ||
    !Number.isFinite(p1.y) ||
    !Number.isFinite(p2.x) ||
    !Number.isFinite(p2.y)
  ) {
    return 0;
  }
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

/**
 * Midpoint between two touch points (used as pinch focal point).
 */
export function calculateTouchMidpoint(p1: Point2D, p2: Point2D): Point2D {
  return {
    x: (p1.x + p2.x) / 2,
    y: (p1.y + p2.y) / 2,
  };
}

/**
 * Computes new zoom scale from pinch finger spread ratio, safely clamped.
 */
export function calculatePinchZoom(
  initialZoom: number,
  initialDistance: number,
  currentDistance: number,
  min = DEFAULT_MIN_ZOOM,
  max = DEFAULT_PINCH_MAX_ZOOM
): number {
  if (
    !Number.isFinite(initialZoom) ||
    !Number.isFinite(initialDistance) ||
    !Number.isFinite(currentDistance) ||
    initialDistance <= 1
  ) {
    return clampZoomLevel(initialZoom, min, max);
  }
  const ratio = currentDistance / initialDistance;
  return clampZoomLevel(initialZoom * ratio, min, max);
}

/**
 * Bounds pan translation inside the zoomed stage dimensions so the image cannot drift off-screen.
 */
export function clampPanOffset(
  pan: Point2D,
  zoom: number,
  stageWidth: number,
  stageHeight: number
): Point2D {
  if (!Number.isFinite(zoom) || zoom <= DEFAULT_MIN_ZOOM + 0.01) {
    return { x: 0, y: 0 };
  }
  const safeW = Number.isFinite(stageWidth) && stageWidth > 0 ? stageWidth : 360;
  const safeH = Number.isFinite(stageHeight) && stageHeight > 0 ? stageHeight : 360;
  const maxX = Math.max(0, ((zoom - 1) * safeW) / 2);
  const maxY = Math.max(0, ((zoom - 1) * safeH) / 2);
  return {
    x: Math.round(Math.max(-maxX, Math.min(maxX, Number.isFinite(pan.x) ? pan.x : 0)) * 10) / 10,
    y: Math.round(Math.max(-maxY, Math.min(maxY, Number.isFinite(pan.y) ? pan.y : 0)) * 10) / 10,
  };
}

/**
 * Anchors pan translation around a focal point (pinch midpoint or double-tap point)
 * relative to stage center so zooming zooms directly into the inspected area of the truck.
 */
export function calculateFocalZoomPan(params: {
  initialPan: Point2D;
  initialZoom: number;
  nextZoom: number;
  focalOffsetFromCenter: Point2D;
  midpointShift?: Point2D;
  stageWidth: number;
  stageHeight: number;
}): Point2D {
  const {
    initialPan,
    initialZoom,
    nextZoom,
    focalOffsetFromCenter,
    midpointShift = { x: 0, y: 0 },
    stageWidth,
    stageHeight,
  } = params;

  if (!Number.isFinite(initialZoom) || initialZoom <= 0 || nextZoom <= DEFAULT_MIN_ZOOM + 0.01) {
    return { x: 0, y: 0 };
  }

  const scaleRatio = nextZoom / initialZoom;
  const rawX =
    focalOffsetFromCenter.x -
    (focalOffsetFromCenter.x - initialPan.x) * scaleRatio +
    midpointShift.x;
  const rawY =
    focalOffsetFromCenter.y -
    (focalOffsetFromCenter.y - initialPan.y) * scaleRatio +
    midpointShift.y;

  return clampPanOffset({ x: rawX, y: rawY }, nextZoom, stageWidth, stageHeight);
}

/**
 * Applies gentle rubber-band damping when dragging a single-photo gallery.
 */
export function applySwipeRubberBand(deltaX: number, resist: boolean, maxDrag = 72): number {
  if (!Number.isFinite(deltaX)) return 0;
  if (!resist) return deltaX;
  const sign = deltaX < 0 ? -1 : 1;
  const abs = Math.abs(deltaX);
  const damped = (abs * maxDrag) / (abs + maxDrag * 2.2);
  return Math.round(sign * damped * 10) / 10;
}

/**
 * Resolves a fluid drag-release swipe decision using both displacement and flick velocity.
 */
export function resolveFluidSwipeDecision(params: {
  deltaX: number;
  deltaY: number;
  durationMs: number;
  stageWidth: number;
  total: number;
}): 'next' | 'prev' | null {
  const { deltaX, deltaY, durationMs, stageWidth, total } = params;
  if (total <= 1 || !Number.isFinite(deltaX) || !Number.isFinite(deltaY)) return null;
  if (Math.abs(deltaX) < Math.abs(deltaY) * 1.1) return null;

  const safeW = Number.isFinite(stageWidth) && stageWidth > 0 ? stageWidth : 360;
  const distanceThreshold = Math.max(SWIPE_THRESHOLD_PX, Math.min(96, safeW * 0.22));
  const safeDuration = Math.max(16, Number.isFinite(durationMs) ? durationMs : 300);
  const velocityX = Math.abs(deltaX) / safeDuration;

  const passedDistance = Math.abs(deltaX) >= distanceThreshold;
  const passedFlick = velocityX >= SWIPE_VELOCITY_THRESHOLD && Math.abs(deltaX) >= 24;

  if (!passedDistance && !passedFlick) return null;
  return deltaX < 0 ? 'next' : 'prev';
}

/**
 * Detects an intentional downward swipe gesture in fullscreen lightbox at 1x zoom to close it.
 */
export function shouldDismissOnVerticalSwipe(
  deltaY: number,
  deltaX: number,
  durationMs: number
): boolean {
  if (!Number.isFinite(deltaY) || !Number.isFinite(deltaX) || deltaY <= 0) return false;
  if (deltaY < Math.abs(deltaX) * 1.3) return false;
  const safeDuration = Math.max(16, Number.isFinite(durationMs) ? durationMs : 300);
  const velocityY = deltaY / safeDuration;
  return deltaY >= VERTICAL_DISMISS_THRESHOLD_PX || (velocityY >= 0.55 && deltaY >= 56);
}

/**
 * Checks whether two taps qualify as an intentional mobile double-tap zoom trigger.
 */
export function isDoubleTapGesture(
  prevTap: TapRecord | null,
  nextTap: TapRecord,
  maxDelayMs = DOUBLE_TAP_MAX_DELAY_MS,
  maxDistancePx = DOUBLE_TAP_MAX_DISTANCE_PX
): boolean {
  if (!prevTap) return false;
  const dt = nextTap.time - prevTap.time;
  if (dt <= 0 || dt > maxDelayMs) return false;
  return calculateTouchDistance(prevTap, nextTap) <= maxDistancePx;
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
