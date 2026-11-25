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
  ZOOM_STEP,
  clampZoomLevel,
  detectSwipeAction,
  nextZoomToggle,
  resolveLightboxKeyAction,
  wrapGalleryIndex,
  type GalleryImageItem,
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

/**
 * Responsive, portal-mounted image lightbox guaranteeing full uncropped display
 * (`object-contain`) regardless of original aspect ratio, with keyboard shortcuts,
 * swipe gestures, zoom/pan controls, and bottom thumbnail filmstrip.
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
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveIndex(wrapGalleryIndex(initialIndex, total));
      setZoom(DEFAULT_MIN_ZOOM);
      setPan({ x: 0, y: 0 });
      setImgFailed(false);
    }
  }, [isOpen, initialIndex, total]);

  const goToIndex = useCallback(
    (nextRaw: number) => {
      const wrapped = wrapGalleryIndex(nextRaw, total);
      setActiveIndex(wrapped);
      setZoom(DEFAULT_MIN_ZOOM);
      setPan({ x: 0, y: 0 });
      setImgFailed(false);
      onIndexChange?.(wrapped);
    },
    [total, onIndexChange]
  );

  const handleZoomChange = useCallback((nextZoom: number) => {
    const clamped = clampZoomLevel(nextZoom);
    setZoom(clamped);
    if (clamped <= DEFAULT_MIN_ZOOM) {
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

  if (!isOpen || total === 0 || typeof document === 'undefined') {
    return null;
  }

  const current = images[wrapGalleryIndex(activeIndex, total)] || images[0];
  const displaySrc = imgFailed ? DEFAULT_TRUCK_FALLBACK_IMAGE : current.url;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= DEFAULT_MIN_ZOOM) return;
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
    if (!isDragging || !dragStartRef.current || zoom <= DEFAULT_MIN_ZOOM) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const maxOffset = Math.round(280 * zoom);
    setPan({
      x: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.panX + dx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, dragStartRef.current.panY + dy)),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (zoom > DEFAULT_MIN_ZOOM || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || zoom > DEFAULT_MIN_ZOOM || total <= 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.changedTouches[0];
    if (!touch) return;
    const action = detectSwipeAction(
      touch.clientX - touchStartRef.current.x,
      touch.clientY - touchStartRef.current.y
    );
    touchStartRef.current = null;
    if (action === 'next') goToIndex(activeIndex + 1);
    else if (action === 'prev') goToIndex(activeIndex - 1);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title ? `Galeria de fotos: ${title}` : 'Galeria de fotos em tela cheia'}
      data-testid="listing-image-lightbox"
      className="fixed inset-0 z-[90] bg-slate-950/95 backdrop-blur-sm flex flex-col select-none"
      onClick={onClose}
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
          <span className="text-xs font-mono tabular-nums text-slate-300 shrink-0">
            {activeIndex + 1} / {total}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleZoomChange(zoom - ZOOM_STEP)}
            disabled={zoom <= DEFAULT_MIN_ZOOM}
            aria-label="Diminuir zoom"
            title="Diminuir zoom (-)"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center transition cursor-pointer disabled:cursor-not-allowed"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-200 min-w-[44px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomChange(zoom + ZOOM_STEP)}
            disabled={zoom >= DEFAULT_MAX_ZOOM}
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
        className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden p-3 sm:p-6"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {total > 1 && (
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
          className={`w-full h-full flex items-center justify-center ${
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
          <img
            src={displaySrc}
            alt={current.alt}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg shadow-2xl transition-transform duration-150 ease-out"
          />
        </div>

        {total > 1 && (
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
