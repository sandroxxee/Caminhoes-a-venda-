import React from 'react';
import { Sparkles, RefreshCw, RotateCcw } from 'lucide-react';
import {
  CREATIVE_OBJECTIVES,
  MAX_CREATIVE_PHOTOS,
  type CreativeObjectiveId,
  type CreativeStudioConfig,
} from '../../utils/socialCreativeStudio';

export interface CreativeTextosTabProps {
  config: CreativeStudioConfig;
  objective: CreativeObjectiveId;
  isGeneratingAi: boolean;
  onUpdateConfig: (patch: Partial<CreativeStudioConfig>) => void;
  onSetObjective: (objId: CreativeObjectiveId) => void;
  onGenerateWithAi: () => Promise<void>;
  onResetToDefaults: () => void;
}

export const CreativeTextosTab: React.FC<CreativeTextosTabProps> = ({
  config,
  objective,
  isGeneratingAi,
  onUpdateConfig,
  onSetObjective,
  onGenerateWithAi,
  onResetToDefaults,
}) => {
  const sceneSlotCount = Math.max(
    4,
    Math.min(MAX_CREATIVE_PHOTOS, config.selectedPhotoUrls.length)
  );

  return (
    <div className="space-y-3">
      {/* Campaign Objective */}
      <div className="space-y-1">
        <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200 block">
          Objetivo da Campanha
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(CREATIVE_OBJECTIVES) as CreativeObjectiveId[]).map((objId) => {
            const active = objective === objId;
            return (
              <button
                key={objId}
                type="button"
                onClick={() => {
                  onSetObjective(objId);
                  const nextObj = CREATIVE_OBJECTIVES[objId];
                  onUpdateConfig({ kicker: nextObj.defaultKicker });
                }}
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-extrabold text-left transition-colors cursor-pointer truncate ${
                  active
                    ? 'border-[#1877f2] bg-blue-50 dark:bg-blue-500/20 text-[#1877f2] dark:text-[#38bdf8]'
                    : 'border-slate-200 dark:border-blue-500/25 text-slate-700 dark:text-slate-300'
                }`}
              >
                {CREATIVE_OBJECTIVES[objId].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* AI Button & Reset */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void onGenerateWithAi()}
          disabled={isGeneratingAi}
          className="flex-1 py-2 px-3 rounded-lg bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {isGeneratingAi ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
          )}
          <span>{isGeneratingAi ? 'Gerando copy...' : 'Preencher com IA'}</span>
        </button>
        <button
          type="button"
          title="Restaurar textos padrão"
          onClick={onResetToDefaults}
          className="p-2 rounded-lg border border-slate-300 dark:border-blue-500/30 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Inputs */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor="studio-kicker" className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block">
              Etiqueta Topo
            </label>
            <input
              id="studio-kicker"
              type="text"
              maxLength={34}
              value={config.kicker}
              onChange={(e) => onUpdateConfig({ kicker: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="studio-price" className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block">
              Preço na Arte
            </label>
            <input
              id="studio-price"
              type="text"
              maxLength={28}
              value={config.priceText}
              onChange={(e) => onUpdateConfig({ priceText: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="studio-headline" className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block">
            Título Principal
          </label>
          <input
            id="studio-headline"
            type="text"
            maxLength={64}
            value={config.headline}
            onChange={(e) => onUpdateConfig({ headline: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs font-bold text-slate-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label htmlFor="studio-cta" className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block">
              Chamada (CTA)
            </label>
            <input
              id="studio-cta"
              type="text"
              maxLength={46}
              value={config.ctaText}
              onChange={(e) => onUpdateConfig({ ctaText: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="studio-specs" className="text-[10px] font-bold text-slate-600 dark:text-slate-300 block">
              Destaques Técnicos
            </label>
            <input
              id="studio-specs"
              type="text"
              value={config.specItems.join(', ')}
              onChange={(e) =>
                onUpdateConfig({
                  specItems: e.target.value
                    .split(',')
                    .map((item) => item.trim())
                    .filter(Boolean)
                    .slice(0, 4),
                })
              }
              placeholder="Diesel, 6x2, 2020..."
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/30 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Reels Scene Captions */}
        <div className="pt-2 border-t border-slate-200 dark:border-blue-500/20 space-y-1.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-extrabold text-slate-800 dark:text-slate-200">
              Frases por Cena do Reels (9:16)
            </span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {sceneSlotCount} cenas
            </span>
          </div>
          <div className="space-y-1">
            {Array.from({ length: sceneSlotCount }, (_, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 w-8 shrink-0 tabular-nums">
                  C0{idx + 1}
                </span>
                <input
                  type="text"
                  maxLength={48}
                  value={config.reelsScenes[idx] || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const next = [...config.reelsScenes];
                    while (next.length < sceneSlotCount) next.push('');
                    next[idx] = val;
                    onUpdateConfig({ reelsScenes: next });
                  }}
                  placeholder={`Cena ${idx + 1}...`}
                  className="flex-1 px-2 py-1 rounded bg-slate-50 dark:bg-[#050c1d] border border-slate-300 dark:border-blue-500/25 text-xs text-slate-900 dark:text-white"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
