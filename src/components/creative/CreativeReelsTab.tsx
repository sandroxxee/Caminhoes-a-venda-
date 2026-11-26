import React from 'react';
import {
  Images,
  Image as ImageIcon,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  REELS_DURATIONS,
  REELS_TRANSITIONS,
  REELS_MOTIONS,
  REELS_TEXT_ANIMS,
  REELS_QUALITIES,
  MAX_CREATIVE_PHOTOS,
  type CreativeStudioConfig,
} from '../../utils/socialCreativeStudio';
import type { PreviewMode } from './CreativeTypes';

export interface CreativeReelsTabProps {
  config: CreativeStudioConfig;
  allTruckPhotos: string[];
  reelsPlaybackState: any;
  draggedPhotoIdx: number | null;
  dragOverPhotoIdx: number | null;
  onUpdateConfig: (patch: Partial<CreativeStudioConfig>) => void;
  onSetPreviewMode: (mode: PreviewMode) => void;
  onResetReelsProgress: () => void;
  onStartPlayReels: () => void;
  onJumpToReelsSlide: (slideIndex: number) => void;
  onMovePhotoOrder: (index: number, delta: -1 | 1) => void;
  onTogglePhotoSelection: (url: string) => void;
  onSelectSinglePhoto: (url: string) => void;
  onReorderPhotosDragDrop: (fromIndex: number, toIndex: number) => void;
  onSetDraggedPhotoIdx: (idx: number | null) => void;
  onSetDragOverPhotoIdx: (idx: number | null) => void;
  onSwitchToTextosTab: () => void;
}

export const CreativeReelsTab: React.FC<CreativeReelsTabProps> = ({
  config,
  allTruckPhotos,
  reelsPlaybackState,
  draggedPhotoIdx,
  dragOverPhotoIdx,
  onUpdateConfig,
  onSetPreviewMode,
  onResetReelsProgress,
  onStartPlayReels,
  onJumpToReelsSlide,
  onMovePhotoOrder,
  onTogglePhotoSelection,
  onSelectSinglePhoto,
  onReorderPhotosDragDrop,
  onSetDraggedPhotoIdx,
  onSetDragOverPhotoIdx,
  onSwitchToTextosTab,
}) => {
  return (
    <div data-testid="studio-reels-director" className="space-y-3.5">
      {/* Photo Mode + Duration + Pace */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20">
            <button
              type="button"
              data-testid="reels-mode-multi"
              onClick={() => {
                const nextUrls =
                  config.selectedPhotoUrls.length < 2 && allTruckPhotos.length >= 2
                    ? allTruckPhotos.slice(0, Math.min(4, MAX_CREATIVE_PHOTOS))
                    : config.selectedPhotoUrls;
                onUpdateConfig({
                  format: 'status-reels',
                  reelsPhotoMode: nextUrls.length >= 2 ? 'multi' : 'single',
                  selectedPhotoUrls: nextUrls,
                });
                onSetPreviewMode('reels');
                onResetReelsProgress();
              }}
              disabled={allTruckPhotos.length < 2}
              className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                config.reelsPhotoMode === 'multi' && config.selectedPhotoUrls.length >= 2
                  ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Images className="w-3.5 h-3.5" />
              <span>Trocar Fotos ({config.selectedPhotoUrls.length})</span>
            </button>
            <button
              type="button"
              data-testid="reels-mode-single"
              onClick={() => {
                onUpdateConfig({ format: 'status-reels', reelsPhotoMode: 'single' });
                onSetPreviewMode('reels');
                onResetReelsProgress();
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                config.reelsPhotoMode === 'single' || config.selectedPhotoUrls.length <= 1
                  ? 'bg-slate-900 dark:bg-[#1877f2] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>1 Foto Fixa</span>
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-blue-500/25 overflow-hidden">
            {REELS_DURATIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() =>
                  onUpdateConfig({ format: 'status-reels', reelsDurationSec: sec })
                }
                className={`px-2 py-1 text-[11px] font-extrabold tabular-nums cursor-pointer ${
                  config.reelsDurationSec === sec
                    ? 'bg-[#1877f2] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>

        {/* Draggable Ordered Storyboard OR Single Photo Picker */}
        {config.reelsPhotoMode === 'multi' && config.selectedPhotoUrls.length >= 2 ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                <GripVertical className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Ordem ({config.selectedPhotoUrls.length} fotos ×{' '}
                  {Number(
                    (config.reelsDurationSec / config.selectedPhotoUrls.length).toFixed(2)
                  )}
                  s = {config.reelsDurationSec}s)
                </span>
              </span>
              <button
                type="button"
                onClick={onSwitchToTextosTab}
                className="text-[#1877f2] dark:text-[#38bdf8] font-bold hover:underline cursor-pointer whitespace-nowrap"
              >
                Editar frases
              </button>
            </div>

            <div
              data-testid="reels-storyboard-list"
              className="flex items-stretch gap-1.5 overflow-x-auto pb-1 pt-0.5"
            >
              {config.selectedPhotoUrls.map((url, idx) => {
                const isActiveSlide = reelsPlaybackState?.photoIndex === idx;
                const isBeingDragged = draggedPhotoIdx === idx;
                const isDropTarget =
                  dragOverPhotoIdx === idx &&
                  draggedPhotoIdx !== null &&
                  draggedPhotoIdx !== idx;
                return (
                  <div
                    key={`${url}-${idx}`}
                    draggable
                    data-testid={`reels-storyboard-card-${idx}`}
                    onDragStart={(e) => {
                      onSetDraggedPhotoIdx(idx);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(idx));
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverPhotoIdx !== idx) {
                        onSetDragOverPhotoIdx(idx);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverPhotoIdx === idx) {
                        onSetDragOverPhotoIdx(null);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const raw = e.dataTransfer.getData('text/plain');
                      const from =
                        draggedPhotoIdx !== null ? draggedPhotoIdx : Number.parseInt(raw, 10);
                      if (Number.isInteger(from) && from !== idx) {
                        onReorderPhotosDragDrop(from, idx);
                      }
                      onSetDraggedPhotoIdx(null);
                      onSetDragOverPhotoIdx(null);
                    }}
                    onDragEnd={() => {
                      onSetDraggedPhotoIdx(null);
                      onSetDragOverPhotoIdx(null);
                    }}
                    className={`shrink-0 w-[82px] rounded-lg border-2 p-1 bg-slate-50 dark:bg-[#050c1d] transition-all flex flex-col gap-1 select-none cursor-grab active:cursor-grabbing ${
                      isDropTarget
                        ? 'border-amber-400 ring-2 ring-amber-400/40 scale-[1.04]'
                        : isActiveSlide
                          ? 'border-[#1877f2] ring-1 ring-[#1877f2]/30'
                          : 'border-slate-200 dark:border-blue-500/25 hover:border-slate-300'
                    } ${isBeingDragged ? 'opacity-45 scale-95' : ''}`}
                  >
                    <div className="flex items-center justify-between px-0.5 text-[10px] font-black text-slate-500 dark:text-slate-400">
                      <span
                        className={`tabular-nums ${
                          isActiveSlide ? 'text-[#1877f2] dark:text-[#38bdf8]' : ''
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      {idx === 0 && (
                        <span className="text-[9px] font-extrabold text-amber-600 dark:text-amber-400 uppercase">
                          Capa
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToReelsSlide(idx)}
                      title={`Arraste para mover ou clique para ver a foto ${idx + 1}`}
                      className="relative w-full aspect-[4/3] rounded overflow-hidden cursor-pointer block"
                    >
                      <img
                        src={url}
                        alt={`Cena ${idx + 1}`}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    </button>
                    <div className="flex items-center justify-between gap-0.5">
                      <button
                        type="button"
                        onClick={() => onMovePhotoOrder(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Mover foto ${idx + 1} para antes`}
                        className="p-0.5 rounded text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMovePhotoOrder(idx, 1)}
                        disabled={idx === config.selectedPhotoUrls.length - 1}
                        aria-label={`Mover foto ${idx + 1} para depois`}
                        className="p-0.5 rounded text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePhotoSelection(url)}
                        disabled={config.selectedPhotoUrls.length <= 1}
                        aria-label={`Remover foto ${idx + 1} do Reels`}
                        className="p-0.5 rounded text-slate-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {allTruckPhotos.slice(0, 12).map((url, idx) => {
              const isActiveSingle = config.selectedPhotoUrls[0] === url;
              return (
                <button
                  key={`${url}-single-${idx}`}
                  type="button"
                  onClick={() => onSelectSinglePhoto(url)}
                  className={`relative shrink-0 w-14 h-11 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    isActiveSingle
                      ? 'border-amber-400 opacity-100'
                      : 'border-slate-200 dark:border-slate-700 opacity-65 hover:opacity-100'
                  }`}
                >
                  <img
                    src={url}
                    alt={`Foto ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Transition + Camera Motion + Kinetic Typography */}
      <div className="pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-2">
        <div className="space-y-1">
          <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-200 block">
            Transição entre fotos
          </span>
          <div className="grid grid-cols-4 gap-1">
            {REELS_TRANSITIONS.map((tr) => {
              const disabled =
                config.reelsPhotoMode === 'single' || config.selectedPhotoUrls.length <= 1;
              const active = config.reelsTransition === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onUpdateConfig({ reelsTransition: tr.id })}
                  className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                    active && !disabled
                      ? 'border-[#1877f2] bg-blue-50 dark:bg-[#1877f2]/25 text-[#1877f2] dark:text-white'
                      : 'border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tr.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 block">
              Movimento
            </span>
            <div className="grid grid-cols-2 gap-1">
              {REELS_MOTIONS.map((mt) => {
                const active = config.reelsMotion === mt.id;
                const isWide = mt.id === 'parallax-3d';
                return (
                  <button
                    key={mt.id}
                    type="button"
                    onClick={() => onUpdateConfig({ reelsMotion: mt.id })}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      isWide ? 'col-span-2' : ''
                    } ${
                      active
                        ? 'border-[#1877f2] bg-blue-50 dark:bg-[#1877f2]/25 text-[#1877f2] dark:text-white'
                        : 'border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 block">
              Letras
            </span>
            <div className="grid grid-cols-2 gap-1">
              {REELS_TEXT_ANIMS.map((ta) => {
                const active = config.reelsTextAnim === ta.id;
                return (
                  <button
                    key={ta.id}
                    type="button"
                    onClick={() => {
                      onUpdateConfig({ reelsTextAnim: ta.id });
                      onResetReelsProgress();
                      onStartPlayReels();
                    }}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {ta.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quality + Overlay Toggles */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-1.5">
            {REELS_QUALITIES.map((q) => {
              const active = (config.reelsQuality || 'fullhd') === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onUpdateConfig({ reelsQuality: q.id })}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-blue-500/20 bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {q.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px]">
            <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.reelsShowReflections}
                onChange={(e) => onUpdateConfig({ reelsShowReflections: e.target.checked })}
                className="accent-amber-500 rounded cursor-pointer"
              />
              <span>Reflexos & brilho</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={config.reelsShowSceneCaption}
                onChange={(e) => onUpdateConfig({ reelsShowSceneCaption: e.target.checked })}
                className="accent-[#1877f2] rounded cursor-pointer"
              />
              <span>Frases animadas</span>
            </label>

            {config.reelsPhotoMode === 'multi' && config.selectedPhotoUrls.length >= 2 && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={config.reelsShowPhotoCounter}
                  onChange={(e) => onUpdateConfig({ reelsShowPhotoCounter: e.target.checked })}
                  className="accent-[#1877f2] rounded cursor-pointer"
                />
                <span>Contador (1/{config.selectedPhotoUrls.length})</span>
              </label>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
