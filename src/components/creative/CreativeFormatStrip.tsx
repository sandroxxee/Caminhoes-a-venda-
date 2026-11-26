import React from 'react';
import {
  CREATIVE_FORMATS,
  type CreativeFormatId,
  type CreativeStudioConfig,
  getThemeSpec,
} from '../../utils/socialCreativeStudio';

export interface CreativeFormatStripProps {
  config: CreativeStudioConfig;
  miniCanvasRefs: React.MutableRefObject<Partial<Record<CreativeFormatId, HTMLCanvasElement | null>>>;
  onSelectFormat: (formatId: CreativeFormatId) => void;
}

export const CreativeFormatStrip: React.FC<CreativeFormatStripProps> = ({
  config,
  miniCanvasRefs,
  onSelectFormat,
}) => {
  const activeThemeSpec = getThemeSpec(config.theme);

  return (
    <div className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-xl p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
        <span>Comparar nos 4 Formatos ({activeThemeSpec.label})</span>
        <span className="text-[10px] text-slate-400 font-normal">Clique para alternar</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {CREATIVE_FORMATS.map((fmt) => {
          const selected = config.format === fmt.id;
          return (
            <button
              key={fmt.id}
              type="button"
              onClick={() => onSelectFormat(fmt.id)}
              className={`p-1.5 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                selected
                  ? 'border-[#1877f2] bg-blue-50/70 dark:bg-blue-500/15 ring-1 ring-[#1877f2]'
                  : 'border-slate-200 dark:border-blue-500/20 hover:border-slate-300'
              }`}
            >
              <div className="w-full h-20 rounded bg-slate-950 flex items-center justify-center p-0.5 overflow-hidden">
                <canvas
                  ref={(el) => {
                    miniCanvasRefs.current[fmt.id] = el;
                  }}
                  className="max-w-full max-h-full rounded object-contain"
                />
              </div>
              <div className="space-y-0.2">
                <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                  {fmt.shortLabel}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {fmt.ratioLabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
