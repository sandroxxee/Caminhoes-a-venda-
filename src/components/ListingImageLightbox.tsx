import React, { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import {
  DEFAULT_MAX_ZOOM,
  DEFAULT_MIN_ZOOM,
  DEFAULT_PINCH_MAX_ZOOM,
  ZOOM_STEP,
  applySwipeRubberBand,
  calculateFocalZoomPan,
  calculatePinchZoom,
  calculateTouchDistance,
  calculateTouchMidpoint,
  clampPanOffset,
  clampZoomLevel,
  isDoubleTapGesture,
  nextZoomToggle,
  resolveFluidSwipeDecision,
  resolveLightboxKeyAction,
  shouldDismissOnVerticalSwipe,
  wrapGalleryIndex,
  type GalleryImageItem,
  type Point2D,
  type TapRecord,
} from '../utils/lightboxGallery';
import { DEFAULT_TRUCK_FALLBACK_IMAGE } from '../utils/imageOptimization';

export interface ListingImageLightboxProps {
  images: readonly GalleryImageItem[];
  initialIndex?: number;
  title?: string;
  isOpen: boolean;
  onClose: () => void;
  onIndexChange?: (index: number) => void;
}

type LightboxTouchMode = 'none' | 'swipe-h' | 'swipe-v' | 'pan' | 'pinch';

interface LightboxTouchState {
  mode: LightboxTouchMode;
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  lastY: number;
  initialPan: Point2D;
  initialZoom: number;
  initialPinchDistance: number;
  initialMidpoint: Point2D;
  moved: boolean;
}

const SLIDE_SETTLE_MS = 210;

/**
 * Responsive, portal-mounted image lightbox guaranteeing full uncropped display
 * (`object-contain`) regardless of original aspect ratio, with desktop keyboard/mouse zoom
 * plus native-grade mobile pinch-to-zoom, focal pan, double-tap zoom, fluid horizontal swipe,
 * and swipe-down-to-close.
 */
export const ListingImageLightbox: React.FC<ListingImageLightboxProps> = ({
  images,
  initialIndex = 0,
  title,
  isOpen,
  onClose,
  onIndexChange,
}) => {
  const total = images.length;
  const [activeIndex, setActiveIndex] = useState(() => wrapGalleryIndex(initialIndex, total));
  const [zoom, setZoom] = useState<number>(DEFAULT_MIN_ZOOM);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [swipeOffset, setSwipeOffset] = useState<Point2D>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isTouchActive, setIsTouchActive] = useState(false);
  const [isSettlingSlide, setIsSettlingSlide] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const lastTapRef = useRef<TapRecord | null>(null);
  const suppressBackdropClickUntilRef = useRef<number>(0);

  const zoomRef = useRef<number>(DEFAULT_MIN_ZOOM);
  const panRef = useRef<Point2D>({ x: 0, y: 0 });
  const touchStateRef = useRef<LightboxTouchState>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastY: 0,
    initialPan: { x: 0, y: 0 },
    initialZoom: DEFAULT_MIN_ZOOM,
    initialPinchDistance: 0,
    initialMidpoint: { x: 0, y: 0 },
    moved: false,
  });

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    panRef.current = pan;
  }, [pan]);

  const resetTransforms = useCallback(() => {
    zoomRef.current = DEFAULT_MIN_ZOOM;
    panRef.current = { x: 0, y: 0 };
    setZoom(DEFAULT_MIN_ZOOM);
    setPan({ x: 0, y: 0 });
    setSwipeOffset({ x: 0, y: 0 });
    setIsTouchActive(false);
    setIsSettlingSlide(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveIndex(wrapGalleryIndex(initialIndex, total));
      resetTransforms();
      setImgFailed(false);
    }
  }, [isOpen, initialIndex, total, resetTransforms]);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  const goToIndex = useCallback(
    (nextRaw: number) => {
      const wrapped = wrapGalleryIndex(nextRaw, total);
      setActiveIndex(wrapped);
      resetTransforms();
      setImgFailed(false);
      onIndexChange?.(wrapped);
    },
    [total, onIndexChange, resetTransforms]
  );

  const handleZoomChange = useCallback((nextZoom: number, maxZoom = DEFAULT_MAX_ZOOM) => {
    const clamped = clampZoomLevel(nextZoom, DEFAULT_MIN_ZOOM, maxZoom);
    zoomRef.current = clamped;
    setZoom(clamped);
    if (clamped <= DEFAULT_MIN_ZOOM) {
      panRef.current = { x: 0, y: 0 };
      setPan({ x: 0, y: 0 });
    }
  }, []);

  // Lock background scroll & bind keyboard navigation while open
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveLightboxKeyAction(e.key);
      if (!action) return;
      e.preventDefault();
      if (action === 'close') onClose();
      else if (action === 'prev' && total > 1) goToIndex(activeIndex - 1);
      else if (action === 'next' && total > 1) goToIndex(activeIndex + 1);
      else if (action === 'zoom-in') handleZoomChange(zoom + ZOOM_STEP);
      else if (action === 'zoom-out') handleZoomChange(zoom - ZOOM_STEP);
      else if (action === 'zoom-reset') handleZoomChange(DEFAULT_MIN_ZOOM);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, activeIndex, total, zoom, onClose, goToIndex, handleZoomChange]);

  // Native non-passive touch listeners for silky 60fps mobile pinch-to-zoom, pan, double-tap & fluid swipe
  useEffect(() => {
    if (!isOpen) return;
    const stage = stageRef.current;
    if (!stage) return;

    const getStageRect = () => {
      const rect = stage.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width || window.innerWidth || 390,
        height: rect.height || window.innerHeight * 0.75 || 560,
      };
    };

    const isControlButton = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest('button'));

    const onTouchStart = (e: TouchEvent) => {
      if (isControlButton(e.target)) return;

      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
        setIsSettlingSlide(false);
      }

      if (e.touches.length >= 2) {
        const p1 = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        const p2 = { x: e.touches[1].clientX, y: e.touches[1].clientY };
        const distance = calculateTouchDistance(p1, p2);
        const midpoint = calculateTouchMidpoint(p1, p2);

        touchStateRef.current = {
          mode: 'pinch',
          startX: midpoint.x,
          startY: midpoint.y,
          startTime: Date.now(),
          lastX: midpoint.x,
          lastY: midpoint.y,
          initialPan: { ...panRef.current },
          initialZoom: zoomRef.current,
          initialPinchDistance: Math.max(10, distance),
          initialMidpoint: midpoint,
          moved: true,
        };
        setSwipeOffset({ x: 0, y: 0 });
        setIsTouchActive(true);
        suppressBackdropClickUntilRef.current = Date.now() + 400;
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];
        const isZoomed = zoomRef.current > DEFAULT_MIN_ZOOM + 0.02;
        touchStateRef.current = {
          mode: isZoomed ? 'pan' : 'none',
          startX: t.clientX,
          startY: t.clientY,
          startTime: Date.now(),
          lastX: t.clientX,
          lastY: t.clientY,
          initialPan: { ...panRef.current },
          initialZoom: zoomRef.current,
          initialPinchDistance: 0,
          initialMidpoint: { x: t.clientX, y: t.clientY },
          moved: false,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const state = touchStateRef.current;
      const rect = getStageRect();

      // Pinch-to-zoom (2+ fingers)
      if (e.touches.length >= 2) {
        e.preventDefault();
        const p1 = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        const p2 = { x: e.touches[1].clientX, y: e.touches[1].clientY };
        const distance = calculateTouchDistance(p1, p2);
        const midpoint = calculateTouchMidpoint(p1, p2);

        if (state.mode !== 'pinch') {
          state.mode = 'pinch';
          state.initialPan = { ...panRef.current };
          state.initialZoom = zoomRef.current;
          state.initialPinchDistance = Math.max(10, distance);
          state.initialMidpoint = midpoint;
          state.moved = true;
          setSwipeOffset({ x: 0, y: 0 });
          setIsTouchActive(true);
          return;
        }

        const nextZoom = calculatePinchZoom(
          state.initialZoom,
          state.initialPinchDistance,
          distance,
          DEFAULT_MIN_ZOOM,
          DEFAULT_PINCH_MAX_ZOOM
        );
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const nextPan = calculateFocalZoomPan({
          initialPan: state.initialPan,
          initialZoom: state.initialZoom,
          nextZoom,
          focalOffsetFromCenter: {
            x: state.initialMidpoint.x - centerX,
            y: state.initialMidpoint.y - centerY,
          },
          midpointShift: {
            x: midpoint.x - state.initialMidpoint.x,
            y: midpoint.y - state.initialMidpoint.y,
          },
          stageWidth: rect.width,
          stageHeight: rect.height,
        });

        zoomRef.current = nextZoom;
        panRef.current = nextPan;
        setZoom(nextZoom);
        setPan(nextPan);
        setIsTouchActive(true);
        suppressBackdropClickUntilRef.current = Date.now() + 400;
        return;
      }

      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - state.startX;
      const dy = t.clientY - state.startY;
      state.lastX = t.clientX;
      state.lastY = t.clientY;

      if (state.mode === 'pan') {
        e.preventDefault();
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          state.moved = true;
          suppressBackdropClickUntilRef.current = Date.now() + 350;
        }
        const nextPan = clampPanOffset(
          { x: state.initialPan.x + dx, y: state.initialPan.y + dy },
          zoomRef.current,
          rect.width,
          rect.height
        );
        panRef.current = nextPan;
        setPan(nextPan);
        setIsTouchActive(true);
        return;
      }

      // Lock horizontal slide swipe vs downward vertical dismiss at 1x zoom
      if (state.mode === 'none') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) >= Math.abs(dy) * 1.1) {
          state.mode = 'swipe-h';
        } else if (dy > 0) {
          state.mode = 'swipe-v';
        } else {
          return;
        }
      }

      if (state.mode === 'swipe-h') {
        e.preventDefault();
        state.moved = true;
        setIsTouchActive(true);
        suppressBackdropClickUntilRef.current = Date.now() + 350;
        setSwipeOffset({
          x: applySwipeRubberBand(dx, total <= 1, 76),
          y: 0,
        });
      } else if (state.mode === 'swipe-v') {
        e.preventDefault();
        state.moved = true;
        setIsTouchActive(true);
        suppressBackdropClickUntilRef.current = Date.now() + 350;
        setSwipeOffset({
          x: dx * 0.25,
          y: Math.max(0, dy),
        });
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const state = touchStateRef.current;
      const rect = getStageRect();

      // Pinch -> single-finger pan handoff
      if (state.mode === 'pinch' && e.touches.length === 1) {
        if (zoomRef.current <= DEFAULT_MIN_ZOOM + 0.04) {
          resetTransforms();
          state.mode = 'none';
          return;
        }
        const remaining = e.touches[0];
        touchStateRef.current = {
          mode: 'pan',
          startX: remaining.clientX,
          startY: remaining.clientY,
          startTime: Date.now(),
          lastX: remaining.clientX,
          lastY: remaining.clientY,
          initialPan: { ...panRef.current },
          initialZoom: zoomRef.current,
          initialPinchDistance: 0,
          initialMidpoint: { x: remaining.clientX, y: remaining.clientY },
          moved: true,
        };
        return;
      }

      if (e.touches.length > 0) return;

      const finishedMode = state.mode;
      const dx = state.lastX - state.startX;
      const dy = state.lastY - state.startY;
      const durationMs = Date.now() - state.startTime;
      const wasMoved = state.moved;

      state.mode = 'none';
      setIsTouchActive(false);

      if (finishedMode === 'pinch') {
        if (zoomRef.current <= DEFAULT_MIN_ZOOM + 0.04) {
          resetTransforms();
        } else {
          const clampedPan = clampPanOffset(panRef.current, zoomRef.current, rect.width, rect.height);
          panRef.current = clampedPan;
          setPan(clampedPan);
        }
        return;
      }

      if (finishedMode === 'swipe-h') {
        const decision = resolveFluidSwipeDecision({
          deltaX: dx,
          deltaY: dy,
          durationMs,
          stageWidth: rect.width,
          total,
        });
        if (decision) {
          const targetX = decision === 'next' ? -rect.width : rect.width;
          setIsSettlingSlide(true);
          setSwipeOffset({ x: targetX, y: 0 });
          settleTimerRef.current = window.setTimeout(() => {
            settleTimerRef.current = null;
            setIsSettlingSlide(false);
            goToIndex(decision === 'next' ? activeIndex + 1 : activeIndex - 1);
          }, SLIDE_SETTLE_MS);
        } else {
          setIsSettlingSlide(true);
          setSwipeOffset({ x: 0, y: 0 });
          settleTimerRef.current = window.setTimeout(() => {
            settleTimerRef.current = null;
            setIsSettlingSlide(false);
          }, SLIDE_SETTLE_MS);
        }
        return;
      }

      if (finishedMode === 'swipe-v') {
        if (shouldDismissOnVerticalSwipe(dy, dx, durationMs)) {
          onClose();
        } else {
          setIsSettlingSlide(true);
          setSwipeOffset({ x: 0, y: 0 });
          settleTimerRef.current = window.setTimeout(() => {
            settleTimerRef.current = null;
            setIsSettlingSlide(false);
          }, SLIDE_SETTLE_MS);
        }
        return;
      }

      // Clean double-tap zoom centered on tapped spot on mobile
      if (!wasMoved && (finishedMode === 'none' || finishedMode === 'pan')) {
        const tap: TapRecord = { x: state.startX, y: state.startY, time: Date.now() };
        if (isDoubleTapGesture(lastTapRef.current, tap)) {
          lastTapRef.current = null;
          suppressBackdropClickUntilRef.current = Date.now() + 400;
          if (zoomRef.current > DEFAULT_MIN_ZOOM + 0.1) {
            resetTransforms();
          } else {
            const targetZoom = 2.25;
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const nextPan = calculateFocalZoomPan({
              initialPan: { x: 0, y: 0 },
              initialZoom: 1,
              nextZoom: targetZoom,
              focalOffsetFromCenter: { x: tap.x - centerX, y: tap.y - centerY },
              stageWidth: rect.width,
              stageHeight: rect.height,
            });
            zoomRef.current = targetZoom;
            panRef.current = nextPan;
            setZoom(targetZoom);
            setPan(nextPan);
          }
        } else {
          lastTapRef.current = tap;
        }
      }
    };

    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', onTouchEnd, { passive: true });
    stage.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [isOpen, total, activeIndex, goToIndex, onClose, resetTransforms]);

  if (!isOpen || total === 0 || typeof document === 'undefined') {
    return null;
  }

  const current = images[wrapGalleryIndex(activeIndex, total)] || images[0];
  const prevImage = total > 1 ? images[wrapGalleryIndex(activeIndex - 1, total)] : null;
  const nextImage = total > 1 ? images[wrapGalleryIndex(activeIndex + 1, total)] : null;
  const displaySrc = imgFailed ? DEFAULT_TRUCK_FALLBACK_IMAGE : current.url;

  // Desktop mouse pointer drag-to-pan (explicitly skips touch so mobile pinch/pan handles touch cleanly)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || zoom <= DEFAULT_MIN_ZOOM) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !isDragging || !dragStartRef.current || zoom <= DEFAULT_MIN_ZOOM) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const maxOffset = Math.round(280 * zoom);
    const nextPan = {
      x: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.panX + dx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.panY + dy)),
    };
    panRef.current = nextPan;
    setPan(nextPan);
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const verticalDismissProgress =
    swipeOffset.y > 0 ? Math.min(1, swipeOffset.y / 240) : 0;
  const dismissScale = 1 - verticalDismissProgress * 0.14;
  const backdropOpacity = Math.max(0.45, 0.95 - verticalDismissProgress * 0.45);
  const showAdjacentSlides =
    total > 1 && zoom <= DEFAULT_MIN_ZOOM + 0.02 && (swipeOffset.x !== 0 || isSettlingSlide) && swipeOffset.y === 0;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title ? `Galeria de fotos: ${title}` : 'Galeria de fotos em tela cheia'}
      data-testid="listing-image-lightbox"
      data-no-swipe-nav="true"
      style={{ backgroundColor: `rgba(2, 6, 23, ${backdropOpacity})` }}
      className="fixed inset-0 z-[90] backdrop-blur-sm flex flex-col select-none transition-colors duration-150"
      onClick={() => {
        if (Date.now() < suppressBackdropClickUntilRef.current) return;
        onClose();
      }}
    >
      {/* Top Toolbar */}
      <div
        className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-slate-950/80 border-b border-white/10 text-white shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-3">
          <span className="text-xs sm:text-sm font-bold text-white truncate">
            {title || current.caption || 'Visualização da foto'}
          </span>
          <span
            data-testid="lightbox-counter"
            className="text-xs font-mono tabular-nums text-slate-300 shrink-0"
          >
            {activeIndex + 1} / {total}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - ZOOM_STEP, DEFAULT_PINCH_MAX_ZOOM)}
            disabled={zoom <= DEFAULT_MIN_ZOOM}
            aria-label="Diminuir zoom"
            title="Diminuir zoom (-)"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center transition cursor-pointer disabled:cursor-not-allowed"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span
            data-testid="lightbox-zoom-label"
            className="text-xs font-mono tabular-nums text-slate-200 min-w-[44px] text-center"
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + ZOOM_STEP, DEFAULT_PINCH_MAX_ZOOM)}
            disabled={zoom >= DEFAULT_PINCH_MAX_ZOOM}
            aria-label="Aumentar zoom"
            title="Aumentar zoom (+)"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center transition cursor-pointer disabled:cursor-not-allowed"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {zoom > DEFAULT_MIN_ZOOM && (
            <button
              type="button"
              onClick={() => handleZoomChange(DEFAULT_MIN_ZOOM)}
              aria-label="Restaurar tamanho original"
              title="Restaurar tamanho original (0)"
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualização em tela cheia"
            title="Fechar (Esc)"
            className="ml-1 h-10 px-3 sm:px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Fechar</span>
          </button>
        </div>
      </div>

      {/* Main Viewport Stage — always guarantees 100% uncropped object-contain at 1x */}
      <div
        ref={stageRef}
        data-testid="lightbox-stage"
        data-zoom={zoom.toFixed(2)}
        data-swipe-offset={Math.round(swipeOffset.x)}
        className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden p-3 sm:p-6 touch-none"
      >
        {total > 1 && zoom <= DEFAULT_MIN_ZOOM + 0.02 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToIndex(activeIndex - 1);
            }}
            aria-label="Foto anterior"
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center shadow-lg transition cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <div
          style={{
            transform:
              zoom > DEFAULT_MIN_ZOOM + 0.02
                ? undefined
                : `translate3d(${swipeOffset.x}px, ${swipeOffset.y}px, 0) scale(${dismissScale})`,
            transition:
              isTouchActive || isDragging
                ? 'none'
                : `transform ${SLIDE_SETTLE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
          className={`relative w-full h-full flex items-center justify-center will-change-transform ${
            zoom > DEFAULT_MIN_ZOOM
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-zoom-in'
          }`}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={() => handleZoomChange(nextZoomToggle(zoom))}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Peeking Previous Image on Fluid Mobile Swipe */}
          {showAdjacentSlides && prevImage && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-full w-full h-full flex items-center justify-center p-3 sm:p-6 pointer-events-none"
            >
              <img
                src={prevImage.url}
                alt={prevImage.alt}
                referrerPolicy="no-referrer"
                draggable={false}
                className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg opacity-90"
              />
            </div>
          )}

          <img
            src={displaySrc}
            alt={current.alt}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transition: isTouchActive || isDragging ? 'none' : 'transform 160ms ease-out',
            }}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg shadow-2xl will-change-transform"
          />

          {/* Peeking Next Image on Fluid Mobile Swipe */}
          {showAdjacentSlides && nextImage && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-full w-full h-full flex items-center justify-center p-3 sm:p-6 pointer-events-none"
            >
              <img
                src={nextImage.url}
                alt={nextImage.alt}
                referrerPolicy="no-referrer"
                draggable={false}
                className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg opacity-90"
              />
            </div>
          )}
        </div>

        {total > 1 && zoom <= DEFAULT_MIN_ZOOM + 0.02 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goToIndex(activeIndex + 1);
            }}
            aria-label="Próxima foto"
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/20 text-white flex items-center justify-center shadow-lg transition cursor-pointer"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* Mobile-only quiet gesture tip at 1x zoom */}
        {zoom <= DEFAULT_MIN_ZOOM + 0.02 && swipeOffset.x === 0 && swipeOffset.y === 0 && (
          <div
            aria-hidden="true"
            className="md:hidden pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-950/65 text-slate-300 text-[11px] font-medium whitespace-nowrap"
          >
            {total > 1 ? 'Deslize para trocar · Pinça para zoom' : 'Pinça ou toque duplo para zoom'}
          </div>
        )}
      </div>

      {/* Bottom Thumbnail Filmstrip */}
      {total > 1 && (
        <div
          className="px-4 py-3 bg-slate-950/90 border-t border-white/10 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-center gap-2 overflow-x-auto max-w-4xl mx-auto py-0.5">
            {images.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToIndex(idx)}
                  aria-label={`Ver foto ${idx + 1} de ${total}`}
                  aria-current={isActive ? 'true' : undefined}
                  className={`relative w-16 h-12 sm:w-20 sm:h-14 rounded-lg overflow-hidden shrink-0 bg-slate-900 border-2 transition cursor-pointer ${
                    isActive
                      ? 'border-[#38bdf8] opacity-100 ring-2 ring-[#38bdf8]/40'
                      : 'border-white/15 opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={item.url}
                    alt={item.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain object-center"
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
