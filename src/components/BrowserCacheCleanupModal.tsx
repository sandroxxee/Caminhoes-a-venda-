import React, { useEffect, useState } from 'react';
import {
  X,
  Trash2,
  RefreshCw,
  HardDrive,
  CheckCircle2,
  Database,
  RotateCcw,
} from 'lucide-react';
import {
  clearBrowserCachesAndMemory,
  formatBytesPtBr,
  measureStorageFootprint,
  readBrowserOriginEstimate,
  type BrowserCleanupReport,
  type BrowserOriginEstimate,
  type CleanupMode,
  type StorageFootprintSummary,
} from '../utils/browserCleanup';

interface BrowserCacheCleanupModalProps {
  onClose: () => void;
  onCleanupComplete?: (report: BrowserCleanupReport) => void;
}

export const BrowserCacheCleanupModal: React.FC<BrowserCacheCleanupModalProps> = ({
  onClose,
  onCleanupComplete,
}) => {
  const [estimate, setEstimate] = useState<BrowserOriginEstimate>({
    usageBytes: null,
    quotaBytes: null,
    jsHeapUsedBytes: null,
  });
  const [footprint, setFootprint] = useState<StorageFootprintSummary>(() =>
    typeof window !== 'undefined'
      ? measureStorageFootprint(window.localStorage)
      : {
          totalKeys: 0,
          totalBytes: 0,
          cacheKeysCount: 0,
          cacheBytes: 0,
          userKeysCount: 0,
          userBytes: 0,
        }
  );
  const [cacheBucketCount, setCacheBucketCount] = useState<number>(0);
  const [idbCount, setIdbCount] = useState<number>(0);
  const [runningMode, setRunningMode] = useState<CleanupMode | null>(null);
  const [report, setReport] = useState<BrowserCleanupReport | null>(null);

  const refreshDiagnostics = async () => {
    const est = await readBrowserOriginEstimate();
    setEstimate(est);

    if (typeof window !== 'undefined') {
      setFootprint(measureStorageFootprint(window.localStorage));
    }

    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      try {
        const keys = await caches.keys();
        setCacheBucketCount(keys.length);
      } catch {
        setCacheBucketCount(0);
      }
    }

    if (typeof indexedDB !== 'undefined') {
      const idbAny = indexedDB as IDBFactory & {
        databases?: () => Promise<Array<{ name?: string }>>;
      };
      if (typeof idbAny.databases === 'function') {
        try {
          const dbs = await idbAny.databases();
          setIdbCount(dbs.length);
        } catch {
          setIdbCount(0);
        }
      }
    }
  };

  useEffect(() => {
    void refreshDiagnostics();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleRunCleanup = async (mode: CleanupMode) => {
    setRunningMode(mode);
    try {
      const result = await clearBrowserCachesAndMemory({ mode });
      setReport(result);
      await refreshDiagnostics();
      onCleanupComplete?.(result);
    } finally {
      setRunningMode(null);
    }
  };

  const handleReloadTab = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="browser-cache-cleanup-title"
      data-testid="browser-cache-cleanup-modal"
      className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#09132b] border border-slate-200 dark:border-blue-500/35 shadow-xl p-5 sm:p-6 space-y-5 text-slate-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-blue-900/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-400/30 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5 text-[#1d4ed8] dark:text-[#38bdf8]" />
            </div>
            <div className="min-w-0">
              <h2
                id="browser-cache-cleanup-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate"
              >
                Limpar Cache e Memória
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Libera cache offline, IndexedDB, imagens em disco e memória RAM desta aba.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de limpeza"
            className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Measured storage & memory footprint */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 space-y-1">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
              Uso no Disco (Origem)
            </span>
            <strong
              data-testid="cleanup-origin-usage"
              className="text-sm font-black text-slate-900 dark:text-white tabular-nums"
            >
              {formatBytesPtBr(estimate.usageBytes)}
            </strong>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              {idbCount} banco(s) IndexedDB · {cacheBucketCount} cache(s) SW
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#050c1d] border border-slate-200 dark:border-blue-500/20 space-y-1">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
              LocalStorage &amp; Heap JS
            </span>
            <strong
              data-testid="cleanup-localstorage-usage"
              className="text-sm font-black text-slate-900 dark:text-white tabular-nums"
            >
              {formatBytesPtBr(footprint.totalBytes)}
            </strong>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              {estimate.jsHeapUsedBytes !== null
                ? `RAM JS: ${formatBytesPtBr(estimate.jsHeapUsedBytes)}`
                : `${footprint.cacheKeysCount} chave(s) de cache`}
            </span>
          </div>
        </div>

        {report && (
          <div
            data-testid="cleanup-result-summary"
            className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 text-xs text-emerald-900 dark:text-emerald-100 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 font-extrabold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Limpeza executada neste navegador</span>
            </div>
            <ul className="space-y-0.5 text-[11px] text-emerald-800 dark:text-emerald-200 pl-5 list-disc">
              <li>
                {report.deletedIndexedDbNames.length} banco(s) IndexedDB removidos ·{' '}
                {report.clearedCacheStorageBuckets.length} bucket(s) de CacheStorage apagados
              </li>
              <li>
                {report.removedLocalStorageKeys.length} chave(s) locais removidas ·{' '}
                {report.clearedInMemoryEntries} blob(s)/cache(s) liberados da RAM
              </li>
              <li>
                Service Workers desregistrados: {report.unregisteredServiceWorkers} · Sessão limpa:{' '}
                {report.clearedSessionStorageKeys} item(ns)
              </li>
            </ul>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            data-testid="cleanup-run-safe-btn"
            disabled={runningMode !== null}
            onClick={() => void handleRunCleanup('cache')}
            className="btn-ui btn-ui-primary w-full justify-center"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>
              {runningMode === 'cache'
                ? 'Limpando cache e memória...'
                : 'Limpar Cache e Memória (Manter Favoritos e Tema)'}
            </span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="cleanup-run-full-btn"
              disabled={runningMode !== null}
              onClick={() => void handleRunCleanup('full')}
              className="btn-ui btn-ui-secondary btn-ui-sm justify-center"
            >
              <Database className="w-4 h-4 shrink-0" />
              <span>
                {runningMode === 'full' ? 'Zerando dados...' : 'Limpar Tudo (Cache + Rascunhos)'}
              </span>
            </button>

            <button
              type="button"
              data-testid="cleanup-reload-tab-btn"
              onClick={handleReloadTab}
              className="btn-ui btn-ui-secondary btn-ui-sm justify-center"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Recarregar Aba (Liberar RAM)</span>
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-blue-900/60 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            Para limpar cache de outros sites no Chrome/Edge, use{' '}
            <strong className="text-slate-700 dark:text-slate-200">Ctrl+Shift+Del</strong>.
          </span>
          <button
            type="button"
            onClick={() => void refreshDiagnostics()}
            className="inline-flex items-center gap-1 font-bold text-[#1d4ed8] dark:text-[#38bdf8] hover:underline cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3 h-3" /> Atualizar
          </button>
        </div>
      </div>
    </div>
  );
};
