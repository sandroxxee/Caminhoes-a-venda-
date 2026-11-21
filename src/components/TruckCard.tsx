import React, { memo } from 'react';
import { TruckItem } from '../types';
import { useFavorites, useNavigateActions } from '../context/AppContext';
import { Calendar, Star, Heart } from 'lucide-react';
import { OptimizedImage } from './OptimizedImage';

interface TruckCardProps {
  truck: TruckItem;
}

const numberFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export const TruckCard: React.FC<TruckCardProps> = memo(({ truck }) => {
  const { favoriteSet, toggleFavorite } = useFavorites();
  const { navigate, prefetch } = useNavigateActions();
  const isFavorite = favoriteSet.has(truck.id);
  const detailPath = `/caminhoes/${truck.id}`;

  const principalImg =
    truck.imagens?.find(img => img.principal)?.image_url ||
    truck.imagens?.[0]?.image_url ||
    '/src/assets/images/truck_actros_white_1794670547112.jpg';

  const formatNumber = (val: number) => numberFormatter.format(val);

  return (
    <div
      onClick={() => navigate(detailPath)}
      onPointerEnter={() => prefetch(detailPath)}
      className="card-perf bg-gradient-to-b from-[#0a1633] via-[#071126] to-[#050c1d] rounded-2xl border border-blue-500/35 shadow-[0_6px_20px_rgba(0,0,0,0.55)] hover:shadow-[0_12px_32px_rgba(24,119,242,0.38)] hover:border-[#38bdf8] hover:-translate-y-1 transition-[transform,border-color,box-shadow] duration-200 overflow-hidden flex flex-col group cursor-pointer relative"
    >
      {/* Image Container */}
      <div className="relative aspect-[16/11] overflow-hidden bg-[#040917]">
        <OptimizedImage
          src={principalImg}
          alt={truck.titulo}
          variant="card"
          wrapperClassName="w-full h-full"
          className="w-full h-full object-cover transform-gpu group-hover:scale-105 transition-transform duration-200"
        />

        {/* Top Left Blue & Gold Star "Destaque" Badge */}
        <div className="absolute top-2.5 left-2.5 z-10">
          <span className="bg-gradient-to-r from-[#1d4ed8] to-[#2563eb] border border-blue-400/50 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-md shadow-md flex items-center gap-1">
            <Star className="w-3 h-3 text-[#facc15] fill-[#facc15]" />
            <span>Destaque</span>
          </span>
        </div>

        {/* Top Right Circular Heart Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(truck.id);
          }}
          aria-label={isFavorite ? `Remover ${truck.titulo} dos favoritos` : `Favoritar ${truck.titulo}`}
          className="btn-modern-icon absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-[#09152e]/92 border border-blue-400/40 hover:bg-[#11244d] hover:border-[#38bdf8] flex items-center justify-center shadow-md text-white cursor-pointer"
          title="Favoritar"
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'text-red-500 fill-red-500' : 'text-slate-200'}`} />
        </button>

        {/* Bottom Subtle Gradient Overlay */}
        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#060f25] to-transparent pointer-events-none" />
      </div>

      {/* Card Body matching Reference Image */}
      <div className="px-4 pt-2.5 pb-4 flex-1 flex flex-col justify-between space-y-1.5">
        <div>
          <h3 className="text-[16px] font-extrabold text-white truncate text-crisp group-hover:text-[#fde047] transition-colors">
            {truck.titulo}
          </h3>

          {/* Year & Axle Metadata Row */}
          <div className="flex items-center gap-3 text-[13px] text-slate-100 font-bold mt-1">
            <div className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span className="tabular-nums">{truck.ano_fabricacao}</span>
            </div>
            <div className="flex items-center gap-1">
              {/* Custom Axle Icon */}
              <svg viewBox="0 0 20 14" className="w-4 h-3.5 text-[#38bdf8]" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="1" y="2" width="3" height="10" rx="1" fill="currentColor" />
                <rect x="16" y="2" width="3" height="10" rx="1" fill="currentColor" />
                <line x1="4" y1="7" x2="16" y2="7" stroke="currentColor" strokeWidth="2" />
                <circle cx="10" cy="7" r="2.2" fill="currentColor" />
              </svg>
              <span>{truck.tracao || '6x2'}</span>
            </div>
          </div>
        </div>

        {/* Bold Yellow Price */}
        <div className="pt-1">
          <div className="text-[22px] font-black text-[#fde047] tracking-tight tabular-nums text-crisp">
            R$ {formatNumber(truck.preco)}
          </div>
        </div>
      </div>
    </div>
  );
});

TruckCard.displayName = 'TruckCard';
