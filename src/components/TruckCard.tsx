import React, { Suspense, lazy, memo, useMemo, useState, useEffect, useRef } from 'react';
import { TruckItem } from '../types';
import { useFavorites, useNavigateActions } from '../context/AppContext';
import { Calendar, Star, Heart, BookmarkCheck, GitCompareArrows, Check, Maximize2 } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';
import { normalizeGalleryImages } from '../utils/lightboxGallery';
import { getEffectiveNegotiationStatus } from '../utils/truckEdit';
import { buildTruckListingPath } from '../utils/smartShare';
import { warmTruckDetailPhotosOnHover } from '../utils/imageCacheWarmup';
import { observeScrollStagger } from '../utils/scrollStaggerEngine';

const ListingImageLightbox = lazy(() =>
  import('./ListingImageLightbox').then((m) => ({ default: m.ListingImageLightbox }))
);

interface TruckCardProps {
  truck: TruckItem;
  priority?: boolean;
  staggerIndex?: number;
  isCompared?: boolean;
  compareDisabled?: boolean;
  onToggleCompare?: (truckId: string) => void;
}

const numberFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export const TruckCard: React.FC<TruckCardProps> = memo(({
  truck,
  priority = false,
  staggerIndex,
  isCompared = false,
  compareDisabled = false,
  onToggleCompare,
}) => {
  const { favoriteSet, toggleFavorite } = useFavorites();
  const { navigate, prefetch } = useNavigateActions();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Priority cards above the fold render immediately without delay
  const [scrollVisible, setScrollVisible] = useState(() => priority || typeof window === 'undefined');
  const [scrollDelayMs, setScrollDelayMs] = useState(() => {
    if (priority && typeof staggerIndex === 'number' && staggerIndex > 0) {
      return Math.min(staggerIndex, 4) * 35;
    }
    return 0;
  });

  const isFavorite = favoriteSet.has(truck.id);
  const detailPath = buildTruckListingPath(truck);
  const negotiationStatus = getEffectiveNegotiationStatus(truck);

  useEffect(() => {
    if (priority || scrollVisible) return;
    const el = cardRef.current;
    if (!el) return;

    return observeScrollStagger(el, (delayMs) => {
      setScrollDelayMs(delayMs);
      setScrollVisible(true);
    });
  }, [priority, scrollVisible]);

  const principalImg =
    truck.imagens?.find(img => img.principal)?.image_url ||
    truck.imagens?.[0]?.image_url ||
    '/src/assets/images/truck_actros_white_1794670547112.jpg';

  const lightboxImages = useMemo(
    () => normalizeGalleryImages(truck.imagens, truck.titulo, principalImg),
    [truck.imagens, truck.titulo, principalImg]
  );

  const formatNumber = (val: number) => numberFormatter.format(val);

  return (
    <div
      ref={cardRef}
      onClick={() => navigate(detailPath)}
      onPointerEnter={() => {
        prefetch(detailPath);
        warmTruckDetailPhotosOnHover(truck);
      }}
      style={scrollDelayMs > 0 ? { animationDelay: `${scrollDelayMs}ms` } : undefined}
      className={`${
        priority ? 'card-perf' : 'cv-auto cv-auto-card truck-card-perf'
      } truck-card-interactive ${
        priority
          ? 'truck-card-scroll-instant'
          : scrollVisible
          ? 'truck-card-scroll-visible'
          : 'truck-card-scroll-ready'
      } bg-white dark:bg-gradient-to-b dark:from-[#0a1633] dark:via-[#071126] dark:to-[#050c1d] rounded-2xl border shadow-[0_2px_12px_rgba(15,23,42,0.06)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.55)] hover:border-[#1d4ed8] dark:hover:border-[#38bdf8] overflow-hidden flex flex-col group cursor-pointer relative ${
        isCompared
          ? 'border-[#1d4ed8] ring-2 ring-[#1d4ed8]/30 dark:border-[#38bdf8] dark:ring-[#38bdf8]/40'
          : 'border-slate-200/95 dark:border-blue-500/35'
      }`}
    >
      {/* Image Container — absolute inset-0 + object-contain guarantees 100% uncropped view of any aspect ratio */}
      <div className="relative w-full aspect-[4/3] min-h-[215px] sm:min-h-[235px] shrink-0 overflow-hidden cv-auto-img-placeholder">
        <OptimizedImage
          src={principalImg}
          alt={truck.titulo}
          variant="card"
          fit="contain"
          priority={priority}
          nativeLazy
          useCvAuto={!priority}
          ambientBackdrop
          wrapperClassName="absolute inset-0 w-full h-full bg-slate-100 dark:bg-[#040917]"
          className="truck-card-media w-full h-full object-contain object-center"
        />

        {/* Top Left Badges: Destaque + Negotiation Status */}
        <div className="absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5">
          {truck.destaque && (
            <span className="bg-gradient-to-r from-[#1d4ed8] to-[#2563eb] border border-blue-400/50 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-md shadow-md flex items-center gap-1">
              <Star className="w-3.5 h-3.5 text-[#facc15] fill-[#facc15]" />
              <span>Destaque</span>
            </span>
          )}
          {negotiationStatus === 'reservado' && (
            <span className="bg-amber-500 border border-amber-300 text-slate-950 text-[11px] font-black px-2.5 py-0.5 rounded-md shadow-md flex items-center gap-1">
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>Reservado</span>
            </span>
          )}
          {negotiationStatus === 'vendido' && (
            <span className="bg-red-600 border border-red-400 text-white text-[11px] font-black px-2.5 py-0.5 rounded-md shadow-md">
              Vendido
            </span>
          )}
          {negotiationStatus === 'em_negociacao' && (
            <span className="bg-sky-500 border border-sky-300 text-slate-950 text-[11px] font-black px-2.5 py-0.5 rounded-md shadow-md">
              Em Negociação
            </span>
          )}
        </div>

        {/* Top Right Icon-Only Heart Button (borderless, no circular frame) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(truck.id);
          }}
          aria-label={isFavorite ? `Remover ${truck.titulo} dos favoritos` : `Favoritar ${truck.titulo}`}
          className="btn-modern-icon absolute top-2.5 right-2.5 z-20 p-1.5 bg-transparent border-0 shadow-none flex items-center justify-center cursor-pointer"
          title={isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
        >
          <Heart
            className={`w-6 h-6 drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.85)] transition-colors ${
              isFavorite
                ? 'text-red-500 fill-red-500'
                : 'text-white fill-black/25 hover:text-red-400'
            }`}
          />
        </button>

        {/* Bottom Right Icon-Only Quick Lightbox Button (borderless, no box) */}
        <button
          type="button"
          data-testid={`card-lightbox-btn-${truck.id}`}
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(true);
          }}
          aria-label={`Ampliar fotos de ${truck.titulo}`}
          title={lightboxImages.length > 1 ? `Ampliar galeria (${lightboxImages.length} fotos)` : 'Ampliar foto'}
          className="btn-modern-icon absolute bottom-2 right-2.5 z-20 p-1.5 bg-transparent border-0 shadow-none text-white hover:text-[#38bdf8] flex items-center gap-1 text-xs font-extrabold opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
        >
          <Maximize2 className="w-5 h-5 shrink-0 drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.9)]" />
          {lightboxImages.length > 1 && (
            <span className="tabular-nums drop-shadow-[0_1.5px_4px_rgba(0,0,0,0.9)]">
              {lightboxImages.length}
            </span>
          )}
        </button>
      </div>

      {lightboxOpen && (
        <Suspense fallback={null}>
          <ListingImageLightbox
            images={lightboxImages}
            initialIndex={0}
            title={truck.titulo}
            isOpen={lightboxOpen}
            onClose={() => setLightboxOpen(false)}
          />
        </Suspense>
      )}

      {/* Card Body */}
      <div className="px-4 pt-3 pb-4 flex-1 flex flex-col justify-between space-y-1.5">
        <div>
          <h3 className="text-[16px] font-extrabold text-slate-900 dark:text-white truncate text-crisp group-hover:text-[#1d4ed8] dark:group-hover:text-[#fde047] transition-colors">
            {truck.titulo}
          </h3>

          {/* Year & Axle Metadata Row */}
          <div className="flex items-center gap-3 text-[13px] text-slate-600 dark:text-slate-100 font-bold mt-1">
            <div className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
              <span className="tabular-nums">{truck.ano_fabricacao}</span>
            </div>
            <div className="flex items-center gap-1">
              <svg viewBox="0 0 20 14" className="w-4 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="1" y="2" width="3" height="10" rx="1" fill="currentColor" />
                <rect x="16" y="2" width="3" height="10" rx="1" fill="currentColor" />
                <line x1="4" y1="7" x2="16" y2="7" stroke="currentColor" strokeWidth="2" />
                <circle cx="10" cy="7" r="2.2" fill="currentColor" />
              </svg>
              <span>
                {truck.perfil === 'pecas'
                  ? truck.carroceria || 'Peça / Motor'
                  : truck.tracao || (truck.perfil === 'caminhoes' ? '6x2' : truck.carroceria || truck.marca)}
              </span>
            </div>
          </div>
        </div>

        {/* High-contrast Price + Optional Compare Toggle */}
        <div className="pt-1.5 flex items-end justify-between gap-2">
          <div
            className={`${
              truck.preco > 0 ? 'text-[22px]' : 'text-[18px] sm:text-[19px]'
            } font-black text-slate-950 dark:text-[#fde047] tracking-tight tabular-nums text-crisp`}
          >
            {truck.preco > 0 ? `R$ ${formatNumber(truck.preco)}` : 'Valor a consultar'}
          </div>

          {onToggleCompare && (
            <button
              type="button"
              data-testid={`compare-btn-${truck.id}`}
              disabled={!isCompared && compareDisabled}
              aria-pressed={isCompared}
              aria-label={
                isCompared
                  ? `Remover ${truck.titulo} da comparação`
                  : `Comparar ${truck.titulo}`
              }
              title={isCompared ? 'Comparando' : 'Comparar'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare(truck.id);
              }}
              className={`btn-modern-icon inline-flex items-center gap-1 p-1 bg-transparent border-0 shadow-none text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                isCompared
                  ? 'text-[#1d4ed8] dark:text-[#38bdf8]'
                  : 'text-slate-500 hover:text-[#1d4ed8] dark:text-slate-300 dark:hover:text-[#38bdf8]'
              }`}
            >
              {isCompared ? <Check className="w-4 h-4" /> : <GitCompareArrows className="w-4 h-4" />}
              <span>{isCompared ? 'Comparando' : 'Comparar'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

TruckCard.displayName = 'TruckCard';
