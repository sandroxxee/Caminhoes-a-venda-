import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, RotateCcw } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';
import { ListingImageLightbox } from './ListingImageLightbox';
import {
  DEFAULT_MIN_ZOOM,
  DEFAULT_PINCH_MAX_ZOOM,
  applySwipeRubberBand,
  calculateFocalZoomPan,
  calculatePinchZoom,
  calculateTouchDistance,
  calculateTouchMidpoint,
  clampPanOffset,
  isDoubleTapGesture,
  normalizeGalleryImages,
  resolveFluidSwipeDecision,
  wrapGalleryIndex,
  type Point2D,
  type TapRecord,
} from '../utils/lightboxGallery';

export interface ListingImageGalleryProps {
  images?: ReadonlyArray<{ id?: string; image_url?: string | null; principal?: boolean; ordem?: number }>;
  title: string;
  selectedIndex?: number;
  onSelectedIndexChange?: (index: number) => void;
}

type DragAxis = 'undecided' | 'horizontal' | 'vertical';

interface InlineTouchState {
  mode: 'none' | 'swipe' | 'pan' | 'pinch';
  axis: DragAxis;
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

const SLIDE_SETTLE_MS = 220;

/**
 * Listing detail gallery with guaranteed uncropped `object-contain` display
 * (plus subtle blurred studio backdrop for portrait/square photos), inline slide controls,
 * fluid mobile swipe & pinch-to-zoom gestures, and integrated responsive fullscreen Lightbox.
 */
export const ListingImageGallery: React.FC<ListingImageGalleryProps> = ({
  images,
  title,
  selectedIndex: controlledIndex,
  onSelectedIndexChange,
}) => {
  const galleryItems = useMemo(
    () => normalizeGalleryImages(images, title),
    [images, title]
  );

  const [internalIndex, setInternalIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Mobile-only touch gesture state (desktop mouse interactions stay untouched)
  const [inlineZoom, setInlineZoom] = useState<number>(DEFAULT_MIN_ZOOM);
  const [inlinePan, setInlinePan] = useState<Point2D>({ x: 0, y: 0 });
  const [swipeOffsetX, setSwipeOffsetX] = useState<number>(0);
  const [isGestureActive, setIsGestureActive] = useState<boolean>(false);
  const [isSettlingSlide, setIsSettlingSlide] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const lastTapRef = useRef<TapRecord | null>(null);

  const zoomRef = useRef<number>(DEFAULT_MIN_ZOOM);
  const panRef = useRef<Point2D>({ x: 0, y: 0 });
  const touchStateRef = useRef<InlineTouchState>({
    mode: 'none',
    axis: 'undecided',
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
    zoomRef.current = inlineZoom;
  }, [inlineZoom]);

  useEffect(() => {
    panRef.current = inlinePan;
  }, [inlinePan]);

  const activeIndex = wrapGalleryIndex(
    controlledIndex !== undefined ? controlledIndex : internalIndex,
    galleryItems.length
  );

  const resetInlineTransform = useCallback(() => {
    zoomRef.current = DEFAULT_MIN_ZOOM;
    panRef.current = { x: 0, y: 0 };
    setInlineZoom(DEFAULT_MIN_ZOOM);
    setInlinePan({ x: 0, y: 0 });
    setSwipeOffsetX(0);
    setIsGestureActive(false);
    setIsSettlingSlide(false);
  }, []);

  const setActiveIndex = useCallback(
    (nextRaw: number) => {
      const wrapped = wrapGalleryIndex(nextRaw, galleryItems.length);
      if (controlledIndex === undefined) {
        setInternalIndex(wrapped);
      }
      onSelectedIndexChange?.(wrapped);
      resetInlineTransform();
    },
    [controlledIndex, galleryItems.length, onSelectedIndexChange, resetInlineTransform]
  );

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
    };
  }, []);

  // Reset inline zoom/pan if the active photo changes externally
  useEffect(() => {
    resetInlineTransform();
  }, [activeIndex, galleryItems.length, resetInlineTransform]);

  // Attach native non-passive touch listeners so pinch-to-zoom & horizontal swipe never conflict with browser page zoom/scroll
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const getStageRect = () => {
      const rect = stage.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width || 360,
        height: rect.height || 270,
      };
    };

    const isInteractiveButtonTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return false;
      const btn = target.closest('button');
      if (!btn) return false;
      return btn.getAttribute('data-gallery-stage-trigger') !== 'true';
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isInteractiveButtonTarget(e.target)) return;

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
          axis: 'horizontal',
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
        setSwipeOffsetX(0);
        setIsGestureActive(true);
        suppressClickUntilRef.current = Date.now() + 400;
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];
        const isZoomed = zoomRef.current > DEFAULT_MIN_ZOOM + 0.02;
        touchStateRef.current = {
          mode: isZoomed ? 'pan' : 'swipe',
          axis: 'undecided',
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
      if (state.mode === 'none') return;

      const rect = getStageRect();

      // Transition smoothly into pinch if second finger lands mid-gesture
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
          setSwipeOffsetX(0);
          setIsGestureActive(true);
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
        setInlineZoom(nextZoom);
        setInlinePan(nextPan);
        setIsGestureActive(true);
        suppressClickUntilRef.current = Date.now() + 400;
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
          suppressClickUntilRef.current = Date.now() + 350;
        }
        const nextPan = clampPanOffset(
          { x: state.initialPan.x + dx, y: state.initialPan.y + dy },
          zoomRef.current,
          rect.width,
          rect.height
        );
        panRef.current = nextPan;
        setInlinePan(nextPan);
        setIsGestureActive(true);
        return;
      }

      if (state.mode === 'swipe') {
        if (state.axis === 'undecided') {
          if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
          state.axis = Math.abs(dx) >= Math.abs(dy) * 1.1 ? 'horizontal' : 'vertical';
        }
        if (state.axis === 'vertical') {
          // Yield cleanly to natural vertical page scrolling
          return;
        }

        e.preventDefault();
        state.moved = true;
        suppressClickUntilRef.current = Date.now() + 350;
        setIsGestureActive(true);
        const dampedX = applySwipeRubberBand(dx, galleryItems.length <= 1, 68);
        setSwipeOffsetX(dampedX);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const state = touchStateRef.current;
      if (state.mode === 'none') return;

      const rect = getStageRect();

      // If coming down from pinch to 1 finger while still zoomed, transition smoothly to pan
      if (state.mode === 'pinch' && e.touches.length === 1) {
        if (zoomRef.current <= DEFAULT_MIN_ZOOM + 0.04) {
          resetInlineTransform();
          state.mode = 'none';
          return;
        }
        const remaining = e.touches[0];
        touchStateRef.current = {
          mode: 'pan',
          axis: 'horizontal',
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
      state.axis = 'undecided';
      setIsGestureActive(false);

      if (finishedMode === 'pinch') {
        if (zoomRef.current <= DEFAULT_MIN_ZOOM + 0.04) {
          resetInlineTransform();
        } else {
          const clampedPan = clampPanOffset(panRef.current, zoomRef.current, rect.width, rect.height);
          panRef.current = clampedPan;
          setInlinePan(clampedPan);
        }
        return;
      }

      if (finishedMode === 'pan') {
        if (!wasMoved) {
          // Double-tap while zoomed resets cleanly back to 1x
          const tap: TapRecord = { x: state.startX, y: state.startY, time: Date.now() };
          if (isDoubleTapGesture(lastTapRef.current, tap)) {
            lastTapRef.current = null;
            suppressClickUntilRef.current = Date.now() + 400;
            resetInlineTransform();
          } else {
            lastTapRef.current = tap;
          }
        }
        return;
      }

      if (finishedMode === 'swipe') {
        if (wasMoved) {
          const decision = resolveFluidSwipeDecision({
            deltaX: dx,
            deltaY: dy,
            durationMs,
            stageWidth: rect.width,
            total: galleryItems.length,
          });

          if (decision) {
            const targetOffset = decision === 'next' ? -rect.width : rect.width;
            setIsSettlingSlide(true);
            setSwipeOffsetX(targetOffset);
            settleTimerRef.current = window.setTimeout(() => {
              settleTimerRef.current = null;
              setIsSettlingSlide(false);
              setSwipeOffsetX(0);
              setActiveIndex(decision === 'next' ? activeIndex + 1 : activeIndex - 1);
            }, SLIDE_SETTLE_MS);
          } else {
            setIsSettlingSlide(true);
            setSwipeOffsetX(0);
            settleTimerRef.current = window.setTimeout(() => {
              settleTimerRef.current = null;
              setIsSettlingSlide(false);
            }, SLIDE_SETTLE_MS);
          }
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
  }, [activeIndex, galleryItems.length, resetInlineTransform, setActiveIndex]);

  const currentItem = galleryItems[activeIndex] || galleryItems[0];
  const prevItem =
    galleryItems.length > 1
      ? galleryItems[wrapGalleryIndex(activeIndex - 1, galleryItems.length)]
      : null;
  const nextItem =
    galleryItems.length > 1
      ? galleryItems[wrapGalleryIndex(activeIndex + 1, galleryItems.length)]
      : null;

  const isInlineZoomed = inlineZoom > DEFAULT_MIN_ZOOM + 0.02;
  const showAdjacentTrack =
    galleryItems.length > 1 && !isInlineZoomed && (swipeOffsetX !== 0 || isSettlingSlide);

  const handleStageClick = () => {
    if (Date.now() < suppressClickUntilRef.current) return;
    if (isInlineZoomed) return;
    setLightboxOpen(true);
  };

  return (
    <div
      data-testid="listing-image-gallery"
      className="bg-white dark:bg-slate-800 rounded-3xl p-3 sm:p-4 border border-slate-200 dark:border-slate-700 shadow-sm space-y-3 sm:space-y-4"
    >
      {/* Main Uncropped Photo Stage — fluid mobile swipe & pinch-to-zoom; desktop interaction 100% intact */}
      <div
        ref={stageRef}
        data-testid="listing-gallery-stage"
        data-no-swipe-nav="true"
        data-zoom={inlineZoom.toFixed(2)}
        data-swipe-offset={Math.round(swipeOffsetX)}
        className={`relative aspect-[4/3] sm:aspect-[16/10] max-h-[620px] w-full rounded-2xl overflow-hidden bg-slate-100 dark:bg-[#040917] group select-none ${
          isInlineZoomed ? 'touch-none' : 'touch-pan-y'
        }`}
      >
        {/* Interactive Fluid Track / Zoomable Photo Canvas */}
        <div
          style={{
            transform: isInlineZoomed
              ? `translate3d(${inlinePan.x}px, ${inlinePan.y}px, 0) scale(${inlineZoom})`
              : `translate3d(${swipeOffsetX}px, 0, 0)`,
            transition: isGestureActive
              ? 'none'
              : `transform ${SLIDE_SETTLE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
          className="absolute inset-0 w-full h-full will-change-transform"
        >
          {/* Peeking Previous Slide during fluid mobile swipe */}
          {showAdjacentTrack && prevItem && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-full w-full h-full pointer-events-none"
            >
              <OptimizedImage
                src={prevItem.url}
                alt={prevItem.alt}
                variant="detail"
                fit="contain"
                ambientBackdrop
                wrapperClassName="absolute inset-0 w-full h-full bg-slate-100 dark:bg-[#040917]"
                className="w-full h-full object-contain object-center"
              />
            </div>
          )}

          {/* Active Slide Button (desktop click-to-zoom intact) */}
          <button
            type="button"
            data-gallery-stage-trigger="true"
            onClick={handleStageClick}
            aria-label={`Ampliar foto ${activeIndex + 1} de ${galleryItems.length} de ${title}`}
            className="absolute inset-0 block w-full h-full text-left cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8]"
          >
            <OptimizedImage
              src={currentItem.url}
              alt={currentItem.alt}
              variant="detail"
              fit="contain"
              ambientBackdrop
              priority
              wrapperClassName="absolute inset-0 w-full h-full bg-slate-100 dark:bg-[#040917]"
              className="w-full h-full object-contain object-center"
            />
          </button>

          {/* Peeking Next Slide during fluid mobile swipe */}
          {showAdjacentTrack && nextItem && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-full w-full h-full pointer-events-none"
            >
              <OptimizedImage
                src={nextItem.url}
                alt={nextItem.alt}
                variant="detail"
                fit="contain"
                ambientBackdrop
                wrapperClassName="absolute inset-0 w-full h-full bg-slate-100 dark:bg-[#040917]"
                className="w-full h-full object-contain object-center"
              />
            </div>
          )}
        </div>

        {/* Mobile-only Active Pinch Zoom Reset Pill */}
        {isInlineZoomed && (
          <button
            type="button"
            data-testid="mobile-gallery-zoom-reset"
            onClick={(e) => {
              e.stopPropagation();
              resetInlineTransform();
            }}
            aria-label="Restaurar zoom da foto"
            className="md:hidden absolute top-2.5 right-2.5 z-30 px-2.5 py-1.5 rounded-full bg-slate-950/80 text-white text-[11px] font-bold tabular-nums flex items-center gap-1.5 shadow-md border border-white/20 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{Math.round(inlineZoom * 100)}%</span>
          </button>
        )}

        {/* Inline Prev / Next Icon-Only Arrows */}
        {galleryItems.length > 1 && !isInlineZoomed && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(activeIndex - 1);
              }}
              aria-label="Foto anterior"
              className="btn-modern-icon absolute left-2.5 top-1/2 -translate-y-1/2 z-20 p-2 bg-transparent border-0 shadow-none text-white hover:text-[#38bdf8] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-8 h-8 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveIndex(activeIndex + 1);
              }}
              aria-label="Próxima foto"
              className="btn-modern-icon absolute right-2.5 top-1/2 -translate-y-1/2 z-20 p-2 bg-transparent border-0 shadow-none text-white hover:text-[#38bdf8] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-8 h-8 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            </button>
          </>
        )}

        {/* Counter + Mobile Pagination Dots + Icon-Only Expand Button */}
        <div className="absolute bottom-2.5 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <span
            data-testid="listing-gallery-counter"
            className="text-white text-xs font-mono font-extrabold tabular-nums drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.95)]"
          >
            {activeIndex + 1} / {galleryItems.length}
          </span>

          {/* Mobile-only unobtrusive swipe indicator dots */}
          {galleryItems.length > 1 && galleryItems.length <= 10 && (
            <div
              aria-hidden="true"
              className="md:hidden flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-950/45 backdrop-blur-xs"
            >
              {galleryItems.map((item, idx) => (
                <span
                  key={item.id}
                  className={`block rounded-full transition-all duration-200 ${
                    idx === activeIndex
                      ? 'w-4 h-1.5 bg-white'
                      : 'w-1.5 h-1.5 bg-white/50'
                  }`}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Ampliar foto"
            title="Ampliar foto"
            className="btn-modern-icon pointer-events-auto p-1.5 bg-transparent border-0 shadow-none text-white hover:text-[#38bdf8] flex items-center justify-center cursor-pointer"
          >
            <Maximize2 className="w-6 h-6 drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.95)]" />
          </button>
        </div>
      </div>

      {/* Responsive Uncropped Thumbnail Strip */}
      {galleryItems.length > 1 && (
        <div className="flex items-center gap-3 overflow-x-auto pb-1">
          {galleryItems.map((item, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Selecionar foto ${idx + 1}`}
                aria-current={isSelected ? 'true' : undefined}
                className={`relative w-24 h-18 sm:w-28 sm:h-20 rounded-xl overflow-hidden shrink-0 bg-slate-100 dark:bg-[#040917] border-2 transition cursor-pointer ${
                  isSelected
                    ? 'border-[#1877f2] dark:border-[#38bdf8] opacity-100 ring-2 ring-[#1877f2]/25'
                    : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                }`}
              >
                <OptimizedImage
                  src={item.url}
                  alt={item.alt}
                  variant="thumb"
                  fit="contain"
                  ambientBackdrop={false}
                  wrapperClassName="absolute inset-0 w-full h-full"
                  className="w-full h-full object-contain object-center"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      <ListingImageLightbox
        images={galleryItems}
        initialIndex={activeIndex}
        title={title}
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        onIndexChange={setActiveIndex}
      />
    </div>
  );
};
