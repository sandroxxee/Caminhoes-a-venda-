import React from 'react';
import { Eye, Sparkles, Tag, RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  TRUCK_VISIBILITY_MODES,
  PHOTO_ENHANCEMENT_PRESETS,
  ATTENTION_BADGE_PRESETS,
  clampPhotoZoom,
  clampPhotoOffset,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
} from '../../creative/truckVisibilityEnhance';

export interface TruckVisibilityControlsProps {
  visibilityMode: TruckVisibilityMode;
  photoEnhancement: PhotoEnhancementPreset;
  attentionBadge: AttentionBadgeId;
  photoZoom: number;
  photoOffsetX: number;
  photoOffsetY: number;
  onChangeVisibilityMode: (mode: TruckVisibilityMode) => void;
  onChangePhotoEnhancement: (preset: PhotoEnhancementPreset) => void;
  onChangeAttentionBadge: (badge: AttentionBadgeId) => void;
  onChangePhotoZoom: (zoom: number) => void;
  onChangePhotoOffsetX: (offsetX: number) => void;
  onChangePhotoOffsetY: (offsetY: number) => void;
  onResetFraming: () => void;
}

export const TruckVisibilityControls: React.FC<TruckVisibilityControlsProps> = ({
  visibilityMode,
  photoEnhancement,
  attentionBadge,
  photoZoom,
  photoOffsetX,
  photoOffsetY,
  onChangeVisibilityMode,
  onChangePhotoEnhancement,
  onChangeAttentionBadge,
  onChangePhotoZoom,
  onChangePhotoOffsetX,
  onChangePhotoOffsetY,
  onResetFraming,
}) => {
  const safeZoom = clampPhotoZoom(photoZoom);
  const safeX = clampPhotoOffset(photoOffsetX);
  const safeY = clampPhotoOffset(photoOffsetY);
  const hasCustomFraming =
    Math.abs(safeZoom - 1) > 0.005 || Math.abs(safeX) > 0.005 || Math.abs(safeY) > 0.005;

  return (
    <div
      data-testid="truck-visibility-controls"
      className="rounded-2xl border border-slate-200 dark:border-blue-500/25 bg-slate-50/80 dark:bg-[#050c1d]/80 p-3.5 space-y-3.5"
    >
      {/* 1. Visibility Layout Priority */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
            Destaque do Caminhão
          </span>
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            Visibilidade na arte
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {TRUCK_VISIBILITY_MODES.map((mode) => {
            const active = visibilityMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                data-testid={`visibility-mode-${mode.id}`}
                title={mode.shortDesc}
                onClick={() => onChangeVisibilityMode(mode.id)}
                className={`px-2 py-2 rounded-xl border text-[11px] font-extrabold transition-colors cursor-pointer text-center leading-tight ${
                  active
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2] shadow-sm'
                    : 'bg-white dark:bg-[#09132b] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Photo Showroom Enhancement (Local Canvas Filter) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Realce da Foto
          </span>
          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            Só na foto do veículo
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {PHOTO_ENHANCEMENT_PRESETS.map((preset) => {
            const active = photoEnhancement === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`photo-enhance-${preset.id}`}
                title={preset.shortDesc}
                onClick={() => onChangePhotoEnhancement(preset.id)}
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer text-center whitespace-nowrap ${
                  active
                    ? 'bg-amber-400 text-slate-950 border-amber-400 shadow-sm'
                    : 'bg-white dark:bg-[#09132b] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. High-Conversion Attention Badge */}
      <div className="space-y-1.5">
        <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-emerald-500" />
          Selo Chama-Atenção (canto livre)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {ATTENTION_BADGE_PRESETS.map((badge) => {
            const active = attentionBadge === badge.id;
            return (
              <button
                key={badge.id}
                type="button"
                data-testid={`attention-badge-${badge.id}`}
                onClick={() => onChangeAttentionBadge(badge.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400'
                    : 'bg-white dark:bg-[#09132b] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
                }`}
              >
                {badge.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Fine Framing Sliders on top of Automatic Smart Centering */}
      <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/20">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1877f2] dark:text-[#38bdf8]" />
            Enquadramento Fino da Foto
          </span>
          {hasCustomFraming && (
            <button
              type="button"
              data-testid="reset-photo-framing"
              onClick={onResetFraming}
              className="text-[10px] font-extrabold text-[#1877f2] dark:text-[#38bdf8] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Auto Centralizar
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <label className="space-y-1 block">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between">
              <span>Zoom</span>
              <span className="tabular-nums">{Math.round(safeZoom * 100)}%</span>
            </span>
            <input
              type="range"
              min={1}
              max={1.45}
              step={0.03}
              value={safeZoom}
              onChange={(e) => onChangePhotoZoom(Number(e.target.value))}
              className="w-full accent-[#1877f2] cursor-pointer"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between">
              <span>Horizontal</span>
              <span className="tabular-nums">{Math.round(safeX * 100)}</span>
            </span>
            <input
              type="range"
              min={-0.25}
              max={0.25}
              step={0.02}
              value={safeX}
              onChange={(e) => onChangePhotoOffsetX(Number(e.target.value))}
              className="w-full accent-[#1877f2] cursor-pointer"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between">
              <span>Vertical</span>
              <span className="tabular-nums">{Math.round(safeY * 100)}</span>
            </span>
            <input
              type="range"
              min={-0.25}
              max={0.25}
              step={0.02}
              value={safeY}
              onChange={(e) => onChangePhotoOffsetY(Number(e.target.value))}
              className="w-full accent-[#1877f2] cursor-pointer"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
