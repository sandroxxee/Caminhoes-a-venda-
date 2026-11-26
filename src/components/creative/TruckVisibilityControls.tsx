import React from 'react';
import { Eye, Sparkles, Tag } from 'lucide-react';
import {
  TRUCK_VISIBILITY_MODES,
  PHOTO_ENHANCEMENT_PRESETS,
  ATTENTION_BADGE_PRESETS,
  type TruckVisibilityMode,
  type PhotoEnhancementPreset,
  type AttentionBadgeId,
} from '../../creative/truckVisibilityEnhance';

export interface TruckVisibilityControlsProps {
  visibilityMode: TruckVisibilityMode;
  photoEnhancement: PhotoEnhancementPreset;
  attentionBadge: AttentionBadgeId;
  onChangeVisibilityMode: (mode: TruckVisibilityMode) => void;
  onChangePhotoEnhancement: (preset: PhotoEnhancementPreset) => void;
  onChangeAttentionBadge: (badge: AttentionBadgeId) => void;
}

export const TruckVisibilityControls: React.FC<TruckVisibilityControlsProps> = ({
  visibilityMode,
  photoEnhancement,
  attentionBadge,
  onChangeVisibilityMode,
  onChangePhotoEnhancement,
  onChangeAttentionBadge,
}) => {
  return (
    <div
      data-testid="truck-visibility-controls"
      className="space-y-2 pt-2 border-t border-slate-200 dark:border-blue-500/20"
    >
      {/* 1. Visibility Layout Priority */}
      <div className="space-y-1">
        <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
          <Eye className="w-3 h-3 text-[#1877f2] dark:text-[#38bdf8]" />
          Destaque do Caminhão
        </span>
        <div className="grid grid-cols-3 gap-1">
          {TRUCK_VISIBILITY_MODES.map((mode) => {
            const active = visibilityMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                data-testid={`visibility-mode-${mode.id}`}
                title={mode.shortDesc}
                onClick={() => onChangeVisibilityMode(mode.id)}
                className={`px-1.5 py-1 rounded-md border text-[10px] font-extrabold transition-colors cursor-pointer text-center truncate ${
                  active
                    ? 'bg-slate-900 dark:bg-[#1877f2] text-white border-slate-900 dark:border-[#1877f2]'
                    : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Photo Enhancement */}
      <div className="space-y-1">
        <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-amber-500" />
          Filtro da Foto
        </span>
        <div className="grid grid-cols-4 gap-1">
          {PHOTO_ENHANCEMENT_PRESETS.map((preset) => {
            const active = photoEnhancement === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`photo-enhance-${preset.id}`}
                title={preset.shortDesc}
                onClick={() => onChangePhotoEnhancement(preset.id)}
                className={`px-1 py-1 rounded-md border text-[10px] font-bold transition-colors cursor-pointer text-center truncate ${
                  active
                    ? 'bg-amber-400 text-slate-950 border-amber-400 font-extrabold'
                    : 'bg-slate-50 dark:bg-[#050c1d] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Attention Badge */}
      <div className="space-y-1">
        <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
          <Tag className="w-3 h-3 text-emerald-500" />
          Selo de Destaque
        </span>
        <div className="flex flex-wrap gap-1">
          {ATTENTION_BADGE_PRESETS.map((badge) => {
            const active = attentionBadge === badge.id;
            return (
              <button
                key={badge.id}
                type="button"
                data-testid={`attention-badge-${badge.id}`}
                onClick={() => onChangeAttentionBadge(badge.id)}
                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 border-slate-900 dark:border-amber-400 font-extrabold'
                    : 'bg-slate-50 dark:bg-[#050c1d] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
                }`}
              >
                {badge.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
