import React, { useState, useMemo, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';
import { ListingImageLightbox } from './ListingImageLightbox';
import {
  normalizeGalleryImages,
  wrapGalleryIndex,
} from '../utils/lightboxGallery';

export interface ListingImageGalleryProps {
  images?: ReadonlyArray<{ id?: string; image_url?: string | null; principal?: boolean; ordem?: number }>;
  title: string;
  selectedIndex?: number;
  onSelectedIndexChange?: (index: number) => void;
}

/**
 * Listing detail gallery with guaranteed uncropped `object-contain` display
 * (plus subtle blurred studio backdrop for portrait/square photos), inline slide controls,
 * and integrated responsive fullscreen Lightbox.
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

  const activeIndex = wrapGalleryIndex(
    controlledIndex !== undefined ? controlledIndex : internalIndex,
    galleryItems.length
  );

  const setActiveIndex = useCallback(
    (nextRaw: number) => {
      const wrapped = wrapGalleryIndex(nextRaw, galleryItems.length);
      if (controlledIndex === undefined) {
        setInternalIndex(wrapped);
      }
      onSelectedIndexChange?.(wrapped);
    },
    [controlledIndex, galleryItems.length, onSelectedIndexChange]
  );

  const currentItem = galleryItems[activeIndex] || galleryItems[0];

  return (
    <div
      data-testid="listing-image-gallery"
      className="bg-white dark:bg-slate-800 rounded-3xl p-3 sm:p-4 border border-slate-200 dark:border-slate-700 shadow-sm space-y-3 sm:space-y-4"
    >
      {/* Main Uncropped Photo Stage */}
      <div className="relative aspect-[4/3] sm:aspect-[16/10] max-h-[540px] w-full rounded-2xl overflow-hidden bg-slate-100 dark:bg-[#040917] group">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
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

        {/* Inline Prev / Next Icon-Only Arrows */}
        {galleryItems.length > 1 && (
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
              <ChevronLeft className="w-7 h-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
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
              <ChevronRight className="w-7 h-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" />
            </button>
          </>
        )}

        {/* Counter + Icon-Only Expand Button */}
        <div className="absolute bottom-2.5 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <span className="text-white text-xs font-mono font-extrabold tabular-nums drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.95)]">
            {activeIndex + 1} / {galleryItems.length}
          </span>
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Ampliar foto"
            title="Ampliar foto"
            className="btn-modern-icon pointer-events-auto p-1.5 bg-transparent border-0 shadow-none text-white hover:text-[#38bdf8] flex items-center justify-center cursor-pointer"
          >
            <Maximize2 className="w-5 h-5 drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.95)]" />
          </button>
        </div>
      </div>

      {/* Responsive Uncropped Thumbnail Strip */}
      {galleryItems.length > 1 && (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {galleryItems.map((item, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Selecionar foto ${idx + 1}`}
                aria-current={isSelected ? 'true' : undefined}
                className={`relative w-20 h-15 rounded-xl overflow-hidden shrink-0 bg-slate-100 dark:bg-[#040917] border-2 transition cursor-pointer ${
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
