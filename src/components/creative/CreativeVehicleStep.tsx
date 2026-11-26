import React from 'react';
import { Search, Upload, X, ImageIcon, Images, Star } from 'lucide-react';
import type { TruckItem } from '../../types';
import { formatBRL } from '../../utils/massBroadcast';
import { MAX_CREATIVE_PHOTOS, type CreativeStudioConfig } from '../../utils/socialCreativeStudio';

export interface CreativeVehicleStepProps {
  studioTrucks: TruckItem[];
  filteredTrucks: TruckItem[];
  activeTruck: TruckItem;
  searchQuery: string;
  config: CreativeStudioConfig;
  allTruckPhotos: string[];
  onSearchChange: (q: string) => void;
  onSelectTruck: (truckId: string) => void;
  onUploadImageFile: (e: React.ChangeEvent<HTMLInputElement>, target: 'photo' | 'logo') => void;
  onSetSinglePhotoMode: () => void;
  onSetMultiPhotoMode: () => void;
  onSelectAllPhotos: () => void;
  onRestoreBrandLogo: () => void;
  onSelectSinglePhoto: (url: string) => void;
  onTogglePhotoSelection: (url: string) => void;
  onPromoteHeroPhoto: (url: string) => void;
}

export const CreativeVehicleStep: React.FC<CreativeVehicleStepProps> = ({
  studioTrucks,
  filteredTrucks,
  activeTruck,
  searchQuery,
  config,
  allTruckPhotos,
  onSearchChange,
  onSelectTruck,
  onUploadImageFile,
  onSetSinglePhotoMode,
  onSetMultiPhotoMode,
  onSelectAllPhotos,
  onRestoreBrandLogo,
  onSelectSinglePhoto,
  onTogglePhotoSelection,
  onPromoteHeroPhoto,
}) => {
  return (
    <div className="p-3 sm:p-3.5 space-y-2">
      {/* Vehicle Filter & Selector Row */}
      <div className="flex items-center gap-2">
        <div className="relative w-44 sm:w-48 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar caminhão..."
            className="w-full pl-8 pr-6 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1877f2]"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => onSearchChange('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <select
          aria-label="Selecionar anúncio para criar arte"
          data-testid="studio-truck-select"
          value={filteredTrucks.some((t) => t.id === activeTruck.id) ? activeTruck.id : ''}
          onChange={(e) => {
            if (e.target.value) onSelectTruck(e.target.value);
          }}
          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white cursor-pointer truncate focus:outline-none focus:border-[#1877f2]"
        >
          {filteredTrucks.length === 0 ? (
            <option value="" disabled>
              Nenhum veículo encontrado
            </option>
          ) : (
            filteredTrucks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.titulo} · {t.preco > 0 ? formatBRL(t.preco) : 'Sob consulta'}
              </option>
            ))
          )}
        </select>

        <div className="flex items-center gap-1.5 shrink-0">
          <label className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-blue-500/30 text-[#1877f2] dark:text-[#38bdf8] hover:bg-slate-50 dark:hover:bg-white/5 font-extrabold text-[11px] cursor-pointer inline-flex items-center gap-1 whitespace-nowrap">
            <Upload className="w-3 h-3" />
            <span className="hidden sm:inline">Foto</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onUploadImageFile(e, 'photo')}
              className="hidden"
            />
          </label>
          <label className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 font-extrabold text-[11px] cursor-pointer inline-flex items-center gap-1 whitespace-nowrap">
            <Upload className="w-3 h-3" />
            <span className="hidden sm:inline">Logo</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => onUploadImageFile(e, 'logo')}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Photo Selector Controls & Filmstrip */}
      <div className="space-y-1.5 pt-0.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          {allTruckPhotos.length >= 2 ? (
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
              <button
                type="button"
                data-testid="studio-photo-mode-single"
                onClick={onSetSinglePhotoMode}
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  !config.showMosaic || config.selectedPhotoUrls.length <= 1
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                <span>1 Foto</span>
              </button>
              <button
                type="button"
                data-testid="studio-photo-mode-multi"
                onClick={onSetMultiPhotoMode}
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  config.showMosaic && config.selectedPhotoUrls.length >= 2
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Images className="w-3 h-3" />
                <span>Mosaico ({Math.max(2, config.selectedPhotoUrls.length)})</span>
              </button>
            </div>
          ) : (
            <span className="font-bold text-slate-600 dark:text-slate-300">
              Fotos ({config.selectedPhotoUrls.length}/{MAX_CREATIVE_PHOTOS})
            </span>
          )}

          <div className="flex items-center gap-2">
            {allTruckPhotos.length > 1 && (
              <button
                type="button"
                onClick={onSelectAllPhotos}
                className="text-slate-600 dark:text-slate-300 hover:text-[#1877f2] dark:hover:text-[#38bdf8] font-bold cursor-pointer whitespace-nowrap"
              >
                Selecionar todas
              </button>
            )}
            {config.brandLogoDataUrl && (
              <button
                type="button"
                onClick={onRestoreBrandLogo}
                className="text-slate-500 hover:text-red-500 text-[10px] underline cursor-pointer whitespace-nowrap"
              >
                Remover logo
              </button>
            )}
          </div>
        </div>

        {/* Compact Grid of Photos */}
        <div className="grid grid-cols-6 sm:grid-cols-8 gap-1">
          {allTruckPhotos.slice(0, 16).map((url, idx) => {
            const isSingleMode = !config.showMosaic && config.selectedPhotoUrls.length === 1;
            const selIndex = config.selectedPhotoUrls.indexOf(url);
            const isSelected = selIndex !== -1;
            const isHero = selIndex === 0;
            return (
              <div
                key={`${url}-${idx}`}
                className={`relative aspect-square rounded-md overflow-hidden border-2 transition-all ${
                  isHero
                    ? 'border-amber-400 ring-1 ring-amber-400/50'
                    : isSelected
                      ? 'border-[#1877f2]'
                      : 'border-slate-200 dark:border-slate-700 opacity-60 hover:opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    isSingleMode
                      ? onSelectSinglePhoto(url)
                      : onTogglePhotoSelection(url)
                  }
                  title={
                    isSingleMode
                      ? 'Usar esta foto na arte'
                      : isSelected
                        ? 'Remover da seleção'
                        : 'Adicionar à arte'
                  }
                  className="w-full h-full block cursor-pointer"
                >
                  <img
                    src={url}
                    alt={`Foto ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
                {isSelected && (
                  <button
                    type="button"
                    onClick={() => onPromoteHeroPhoto(url)}
                    title={isHero ? 'Foto principal' : 'Definir como capa'}
                    className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded flex items-center justify-center text-[8px] font-black cursor-pointer ${
                      isHero
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-900/85 text-white hover:bg-amber-400 hover:text-slate-950'
                    }`}
                  >
                    {isHero ? <Star className="w-2 h-2 fill-current" /> : selIndex + 1}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
