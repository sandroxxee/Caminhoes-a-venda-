import React from 'react';
import { Terminal, Copy, FileDown } from 'lucide-react';
import {
  formatGeminiDiagnosticText,
  type GeminiBackendErrorDiagnostic,
} from '../utils/videoDebugLogger';

interface GeminiErrorDiagnosticPanelProps {
  diagnostic: GeminiBackendErrorDiagnostic | null | undefined;
  defaultOpen?: boolean;
  onCopySuccess?: () => void;
  onCopyError?: () => void;
  onExportReport?: () => void;
  exportingReport?: boolean;
  testId?: string;
}

export const GeminiErrorDiagnosticPanel: React.FC<GeminiErrorDiagnosticPanelProps> = ({
  diagnostic,
  defaultOpen = false,
  onCopySuccess,
  onCopyError,
  onExportReport,
  exportingReport = false,
  testId = 'backend-error-diagnostic',
}) => {
  if (!diagnostic) return null;

  const handleCopy = () => {
    void navigator.clipboard
      ?.writeText(formatGeminiDiagnosticText(diagnostic))
      .then(() => onCopySuccess?.())
      .catch(() => onCopyError?.());
  };

  return (
    <details
      open={defaultOpen}
      data-testid={testId}
      className="rounded-md bg-white/90 dark:bg-[#050c1d]/90 border border-red-200 dark:border-red-500/35 p-2.5 text-[11px] text-slate-800 dark:text-slate-200"
    >
      <summary className="font-extrabold text-red-900 dark:text-red-200 cursor-pointer flex items-center justify-between gap-2 select-none">
        <span className="flex items-center gap-1.5 min-w-0">
          <Terminal className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Diagnóstico Técnico do Backend (Status, Resposta e Stack Trace)
          </span>
        </span>
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 dark:bg-red-900/60 dark:text-red-200 dark:border-red-500/40 tabular-nums shrink-0">
          HTTP {diagnostic.statusCode} · {diagnostic.traceId}
        </span>
      </summary>

      <div className="mt-2.5 space-y-2 text-slate-700 dark:text-slate-300">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 tabular-nums">
          <div>
            <span className="font-bold">Status Code:</span>{' '}
            {diagnostic.statusCode} ({diagnostic.category})
          </div>
          <div>
            <span className="font-bold">Modelo:</span> {diagnostic.model}
          </div>
          <div className="truncate" title={diagnostic.route}>
            <span className="font-bold">Rota:</span> {diagnostic.route}
          </div>
          <div className="truncate" title={diagnostic.traceId}>
            <span className="font-bold">Trace ID:</span> {diagnostic.traceId}
          </div>
          {typeof diagnostic.elapsedMs === 'number' && (
            <div>
              <span className="font-bold">Tempo:</span> {diagnostic.elapsedMs} ms
            </div>
          )}
          <div>
            <span className="font-bold">Erro:</span> {diagnostic.errorName}
            {diagnostic.errorCode ? ` [${diagnostic.errorCode}]` : ''}
          </div>
        </div>

        <div>
          <div className="font-bold text-slate-900 dark:text-white">
            Mensagem de resposta:
          </div>
          <p className="font-mono text-[10.5px] break-words bg-slate-100 dark:bg-[#09132b] p-1.5 rounded mt-0.5">
            {diagnostic.responseMessage}
          </p>
        </div>

        {diagnostic.responseDetail && (
          <div>
            <div className="font-bold text-slate-900 dark:text-white">
              Detalhes da API:
            </div>
            <p className="font-mono text-[10.5px] break-words bg-slate-100 dark:bg-[#09132b] p-1.5 rounded mt-0.5">
              {diagnostic.responseDetail}
            </p>
          </div>
        )}

        <div>
          <div className="font-bold text-slate-900 dark:text-white">
            Stack trace:
          </div>
          <pre className="font-mono text-[10px] leading-snug whitespace-pre-wrap break-all bg-slate-950 text-red-200 p-2 rounded mt-0.5 max-h-40 overflow-y-auto">
            {diagnostic.stackTrace}
          </pre>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-100 font-bold text-[10.5px] cursor-pointer transition-colors"
          >
            <Copy className="w-3 h-3" /> Copiar diagnóstico
          </button>

          {onExportReport && (
            <button
              type="button"
              disabled={exportingReport}
              onClick={onExportReport}
              data-testid="export-error-diagnostic-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#1d4ed8] hover:bg-[#2563eb] disabled:opacity-60 text-white font-bold text-[10.5px] cursor-pointer transition-colors"
            >
              <FileDown className="w-3 h-3" />
              {exportingReport ? 'Exportando...' : 'Exportar Log (.txt)'}
            </button>
          )}
        </div>
      </div>
    </details>
  );
};
