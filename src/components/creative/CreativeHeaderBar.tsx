import React from 'react';
import {
  ArrowLeft,
  Sparkles,
  Layers,
  Image as ImageIcon,
  Grid2x2,
  RefreshCw,
  AlertTriangle,
  X,
} from 'lucide-react';
import type { StudioWorkspaceMode } from './CreativeTypes';

export interface CreativeHeaderBarProps {
  studioMode: StudioWorkspaceMode;
  onSetStudioMode: (mode: StudioWorkspaceMode) => void;
  isGeneratingAi: boolean;
  onGenerateWithAi: () => void;
  aiGeneratedModel: string | null;
  isExportingKit: boolean;
  isLoadingAssets: boolean;
  onExportAllFourKit: () => void;
  aiError: string | null;
  onClearAiError: () => void;
  availableTrucksCount: number;
  onNavigateBack: () => void;
}

export const CreativeHeaderBar: React.FC<CreativeHeaderBarProps> = ({
  studioMode,
  onSetStudioMode,
  isGeneratingAi,
  onGenerateWithAi,
  aiGeneratedModel,
  isExportingKit,
  isLoadingAssets,
  onExportAllFourKit,
  aiError,
  onClearAiError,
  availableTrucksCount,
  onNavigateBack,
}) => {
  return (
    <>
      <header className="bg-white dark:bg-[#0b162f] border border-slate-200 dark:border-blue-500/25 rounded-xl px-3 py-2 sm:px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onNavigateBack}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-blue-500/30 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 inline-flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer"
            title="Voltar ao Painel"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Painel</span>
          </button>

          <div
            role="tablist"
            aria-label="Modo do Estúdio"
            className="bg-slate-100 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/25 rounded-lg p-0.5 inline-flex items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'individual'}
              data-testid="studio-tab-individual"
              onClick={() => onSetStudioMode('individual')}
              className={`px-2.5 py-1 rounded-md text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                studioMode === 'individual'
                  ? 'bg-slate-900 dark:bg-[#1877f2] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Arte & Reels</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={studioMode === 'feirao'}
              data-testid="studio-tab-feirao"
              onClick={() => onSetStudioMode('feirao')}
              className={`px-2.5 py-1 rounded-md text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                studioMode === 'feirao'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
              <span>Feirão & Carrossel</span>
            </button>
          </div>
        </div>

        {studioMode === 'individual' ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="studio-btn-ai-generate"
              onClick={onGenerateWithAi}
              disabled={isGeneratingAi}
              className="px-3 py-1.5 rounded-lg bg-[#1877f2] hover:bg-[#0f5fc8] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isGeneratingAi ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span className="hidden sm:inline">Criando com IA...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#fde047]" />
                  <span>{aiGeneratedModel ? 'Regerar IA' : 'Textos & Reels IA'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="studio-btn-export-kit"
              onClick={onExportAllFourKit}
              disabled={isExportingKit || isLoadingAssets}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isExportingKit ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span className="hidden sm:inline">Gerando 4 Formatos...</span>
                </>
              ) : (
                <>
                  <Layers className="w-3.5 h-3.5" />
                  <span>Kit 4 Formatos</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
            {availableTrucksCount} caminhões no estoque
          </div>
        )}
      </header>

      {aiError && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-500/45 px-3.5 py-2 text-xs text-red-800 dark:text-red-100 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{aiError} Você pode continuar editando e exportando normalmente.</span>
          </div>
          <button
            type="button"
            onClick={onClearAiError}
            aria-label="Fechar aviso"
            className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/60 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};
