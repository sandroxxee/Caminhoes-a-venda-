import React from 'react';
import { WifiOff, Database, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatOfflineTimestamp } from '../utils/offlineCatalogDb';

export const OfflineIndicator: React.FC = () => {
  const { offlineCatalogState, refreshSupabaseCatalog } = useApp();
  const { isOnline, usingOfflineCache, cachedCount, lastCachedAt } = offlineCatalogState;

  if (isOnline && !usingOfflineCache) {
    return null;
  }

  const formattedTime = formatOfflineTimestamp(lastCachedAt);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="no-print fixed bottom-4 left-4 right-4 sm:right-auto z-50 max-w-md flex items-center gap-2.5 rounded-xl bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950 px-3.5 py-2.5 text-xs font-bold shadow-xl border border-amber-400/50"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="font-extrabold leading-tight">
          {!isOnline ? 'Modo Offline — Catálogo local ativo' : 'Exibindo catálogo salvo no IndexedDB'}
        </div>
        <div className="text-[11px] opacity-95 flex items-center gap-1.5 mt-0.5 flex-wrap">
          <Database className="w-3 h-3 shrink-0" />
          <span>
            {cachedCount > 0
              ? `${cachedCount} anúncio(s) em cache${formattedTime ? ` · salvo em ${formattedTime}` : ''}`
              : 'Sem conexão com o servidor no momento'}
          </span>
        </div>
      </div>
      {isOnline && (
        <button
          type="button"
          onClick={() => void refreshSupabaseCatalog({ forceRefresh: true })}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 dark:bg-slate-950/15 dark:hover:bg-slate-950/25 text-[11px] font-extrabold shrink-0 cursor-pointer transition-colors"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Atualizar</span>
        </button>
      )}
    </div>
  );
};
