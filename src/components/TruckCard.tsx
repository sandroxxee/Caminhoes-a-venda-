import React, { memo, useMemo, useState } from 'react';
import { TruckItem } from '../types';
import { useFavorites, useNavigateActions } from '../context/AppContext';
import { Calendar, Star, Heart, BookmarkCheck, GitCompareArrows, Check, Maximize2 } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';
import { ListingImageLightbox } from './ListingImageLightbox';
import { normalizeGalleryImages } from '../utils/lightboxGallery';
import { getEffectiveNegotiationStatus } from '../utils/truckEdit';

interface TruckCardProps {
  truck: TruckItem;
  isCompared?: boolean;
  compareDisabled?: boolean;
  onToggleCompare?: (truckId: string) => void;
}

const numberFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export const TruckCard: React.FC<TruckCardProps> = memo(({
  truck,
  isCompared = false,
  compareDisabled = false,
  onToggleCompare,
}) => {
  const { favoriteSet, toggleFavorite } = useFavorites();
  const { navigate, prefetch } = useNavigateActions();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const isFavorite = favoriteSet.has(truck.id);
  const detailPath = `/caminhoes/${truck.id}`;
  const negotiationStatus = getEffectiveNegotiationStatus(truck);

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
      onClick={() => navigate(detailPath)}
      onPointerEnter={() => prefetch(detailPath)}
      className={`truck-card-perf bg-white dark:bg-gradient-to-b dark:from-[#0a1633] dark:via-[#071126] dark:to-[#050c1d] rounded-2xl border shadow-[0_2px_12px_rgba(15,23,42,0.06)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.55)] hover:border-[#1d4ed8] hover:shadow-[0_12px_28px_rgba(29,78,216,0.12)] dark:hover:border-[#38bdf8] transition-all duration-150 overflow-hidden flex flex-col group cursor-pointer relative ${
        isCompared
          ? 'border-[#1d4ed8] ring-2 ring-[#1d4ed8]/30 dark:border-[#38bdf8] dark:ring-[#38bdf8]/40'
          : 'border-slate-200/95 dark:border-blue-500/35'
      }`}
    >
      {/* Image Container — robust object-contain guarantees full uncropped view of any aspect ratio */}
      <div className="relative aspect-[16/11] overflow-hidden bg-slate-900/95 dark:bg-[#040917]">
        <OptimizedImage
          src={principalImg}
          alt={truck.titulo}
          variant="card"
          fit="contain"
          ambientBackdrop
          wrapperClassName="w-full h-full bg-slate-900/95 dark:bg-[#040917]"
          className="truck-card-media w-full h-full object-contain object-center transform-gpu group-hover:scale-[1.02] transition-transform duration-200"
        />

        {/* Top Left Badges: Destaque + Negotiation Status */}
        <div className="absolute top-2.5 left-2.5 z-20 flex flex-wrap items-center gap-1.5">
          {truck.destaque && (
            <span className="bg-gradient-to-r from-[#1d4ed8] to-[#2563eb] border border-blue-400/50 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-md shadow-md flex items-center gap-1">
              <Star className="w-3 h-3 text-[#facc15] fill-[#facc15]" />
              <span>Destaque</span>
            </span>
          )}
          {negotiationStatus === 'reservado' && (
            <span className="bg-amber-500 border border-amber-300 text-slate-950 text-[11px] font-black px-2.5 py-0.5 rounded-md shadow-md flex items-center gap-1">
              <BookmarkCheck className="w-3 h-3" />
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

        {/* Top Right Circular Heart Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(truck.id);
          }}
          aria-label={isFavorite ? `Remover ${truck.titulo} dos favoritos` : `Favoritar ${truck.titulo}`}
          className="btn-modern-icon absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-full bg-white/95 hover:bg-white text-slate-700 border border-slate-200/80 dark:border-transparent dark:bg-[#09152e]/88 dark:hover:bg-[#11244d] flex items-center justify-center shadow-md dark:text-white cursor-pointer"
          title="Favoritar"
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'text-red-500 fill-red-500' : 'text-slate-600 dark:text-slate-200'}`} />
        </button>

        {/* Bottom Right Quick Lightbox Button */}
        <button
          type="button"
          data-testid={`card-lightbox-btn-${truck.id}`}
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(true);
          }}
          aria-label={`Ampliar fotos de ${truck.titulo}`}
          title={lightboxImages.length > 1 ? `Ampliar galeria (${lightboxImages.length} fotos)` : 'Ampliar foto'}
          className="absolute bottom-2.5 right-2.5 z-20 h-8 px-2.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white border border-white/15 flex items-center gap-1.5 text-[11px] font-bold shadow-md opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5 shrink-0" />
          <span className="tabular-nums">
            {lightboxImages.length > 1 ? lightboxImages.length : 'Ampliar'}
          </span>
        </button>

        {/* Bottom Subtle Gradient Overlay (dark theme only) */}
        <div className="hidden dark:block absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#060f25] to-transparent pointer-events-none z-10" />
      </div>

      {lightboxOpen && (
        <ListingImageLightbox
          images={lightboxImages}
          initialIndex={0}
          title={truck.titulo}
          isOpen={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
        />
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
              <span>{truck.tracao || '6x2'}</span>
            </div>
          </div>
        </div>

        {/* High-contrast Price + Optional Compare Toggle */}
        <div className="pt-1.5 flex items-end justify-between gap-2">
          <div className="text-[22px] font-black text-slate-950 dark:text-[#fde047] tracking-tight tabular-nums text-crisp">
            R$ {formatNumber(truck.preco)}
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
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare(truck.id);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                isCompared
                  ? 'bg-[#1d4ed8] text-white dark:bg-[#38bdf8] dark:text-slate-950 shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-[#1d4ed8] dark:bg-[#0b1836] dark:text-slate-100 dark:hover:bg-[#132856] dark:hover:text-[#38bdf8]'
              }`}
            >
              {isCompared ? <Check className="w-3 h-3" /> : <GitCompareArrows className="w-3 h-3" />}
              <span>{isCompared ? 'Comparando' : 'Comparar'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

TruckCard.displayName = 'TruckCard';
