import React from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Cpu,
  FileDown,
  Gauge,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  LivePipelineTelemetry,
  VideoPerformanceSummary,
  VideoPipelinePhaseId,
  classifyGeminiLatencyStatus,
  formatLatencyLabel,
  inferVideoPipelinePhase,
} from '../utils/videoPerformanceMetrics';
import { VideoAuditDashboard } from './VideoAuditDashboard';

interface PipelineStepDef {
  id: VideoPipelinePhaseId;
  label: string;
}

const GEMINI_PIPELINE_STEPS: PipelineStepDef[] = [
  { id: 'gemini-api', label: 'API Gemini' },
  { id: 'effects-layer', label: 'Efeitos' },
  { id: 'depth-3d', label: 'Mapa 3D' },
  { id: 'frame-render', label: 'Frames' },
  { id: 'mp4-finalize', label: 'MP4' },
];

const LOCAL_PIPELINE_STEPS: PipelineStepDef[] = [
  { id: 'effects-layer', label: 'Efeitos' },
  { id: 'depth-3d', label: 'Mapa 3D' },
  { id: 'frame-render', label: 'Frames' },
  { id: 'mp4-finalize', label: 'MP4' },
];

export interface VideoProcessingStatusBannerProps {
  engineMode: 'local' | 'gemini';
  resolutionLabel: string;
  queueProgress: string;
  renderPercent: number;
  elapsedSeconds: number;
  frameProgress: { currentFrame: number; totalFrames: number } | null;
  lastGeminiLatencyMs: number | null;
}

export const VideoProcessingStatusBanner: React.FC<VideoProcessingStatusBannerProps> = ({
  engineMode,
  resolutionLabel,
  queueProgress,
  renderPercent,
  elapsedSeconds,
  frameProgress,
  lastGeminiLatencyMs,
}) => {
  const statusText = queueProgress || 'Preparando quadros...';
  const activePhase = inferVideoPipelinePhase(statusText);
  const steps = engineMode === 'gemini' ? GEMINI_PIPELINE_STEPS : LOCAL_PIPELINE_STEPS;
  const activeStepIndex = Math.max(
    0,
    steps.findIndex((s) => s.id === activePhase)
  );
  const showProgressBar =
    engineMode === 'local' || renderPercent > 0 || frameProgress !== null;
  const clampedPercent = Math.max(0, Math.min(100, Math.round(renderPercent)));

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="video-processing-status"
      className="text-center space-y-3.5 py-6 max-w-md w-full px-2"
    >
      <div className="relative mx-auto w-11 h-11 rounded-full bg-[#0a1936] border border-[#38bdf8]/40 flex items-center justify-center">
        <RefreshCw className="w-5 h-5 text-[#38bdf8] animate-spin" />
      </div>

      <div className="space-y-1">
        <h3 className="text-sm font-black text-white">
          {engineMode === 'local'
            ? `Renderizando MP4 ${resolutionLabel} com reflexos`
            : `Gerando vídeo IA ${resolutionLabel}`}
        </h3>
        <p
          data-testid="video-processing-stage-text"
          className="text-xs font-semibold text-sky-200 min-h-[1rem]"
        >
          {statusText}
        </p>
      </div>

      {/* Pipeline visual step tracker */}
      <div
        aria-label="Etapas do processamento de vídeo"
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((step, idx) => {
          const isCompleted = idx < activeStepIndex;
          const isCurrent = idx === activeStepIndex;
          return (
            <div
              key={step.id}
              data-phase={step.id}
              data-state={isCompleted ? 'done' : isCurrent ? 'active' : 'pending'}
              className={`rounded-md px-1.5 py-1.5 border text-[10px] font-bold flex flex-col items-center gap-0.5 transition-colors ${
                isCompleted
                  ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-300'
                  : isCurrent
                    ? 'bg-sky-950/80 border-sky-400/70 text-white'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500'
              }`}
            >
              <span className="inline-flex items-center gap-1 leading-none">
                {isCompleted ? (
                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                ) : (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isCurrent ? 'bg-[#38bdf8] animate-pulse' : 'bg-slate-600'
                    }`}
                  />
                )}
                <span>{idx + 1}</span>
              </span>
              <span className="truncate w-full text-center">{step.label}</span>
            </div>
          );
        })}
      </div>

      {/* Progress bar & frame/latency counters */}
      <div className="space-y-1.5 pt-0.5">
        {showProgressBar ? (
          <>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#25d366] to-[#38bdf8] transition-all duration-150"
                style={{ width: `${clampedPercent}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold tabular-nums">
              <span className="text-[#4ade80]">{clampedPercent}% concluído</span>
              {frameProgress ? (
                <span
                  data-testid="video-frame-counter"
                  className="text-sky-300 bg-sky-950/70 border border-sky-500/35 px-2 py-0.5 rounded"
                >
                  Frame {frameProgress.currentFrame}/{frameProgress.totalFrames}
                </span>
              ) : null}
              <span className="text-slate-400">{elapsedSeconds}s</span>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold tabular-nums">
            <span className="text-[#38bdf8] inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {elapsedSeconds}s decorridos
            </span>
            {lastGeminiLatencyMs !== null && (
              <span className="text-slate-300">
                Última API: {formatLatencyLabel(lastGeminiLatencyMs)}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export interface VideoPerformanceMonitorProps {
  summary: VideoPerformanceSummary;
  liveTelemetry?: LivePipelineTelemetry | null;
  onReset?: () => void;
  onExportReport?: () => void;
  exportingReport?: boolean;
}

export const VideoPerformanceMonitor: React.FC<VideoPerformanceMonitorProps> = ({
  summary,
  liveTelemetry,
  onReset,
  onExportReport,
  exportingReport = false,
}) => {
  const latencyStatus = classifyGeminiLatencyStatus(summary.lastGeminiLatencyMs);
  const hasAnyMetric =
    summary.totalGeminiCalls > 0 ||
    summary.lastRenderDurationMs !== null ||
    summary.recentExecutions.length > 0;

  const badgeToneClass =
    latencyStatus.tone === 'fast'
      ? 'text-emerald-700 dark:text-emerald-300'
      : latencyStatus.tone === 'normal'
        ? 'text-sky-700 dark:text-sky-300'
        : latencyStatus.tone === 'slow'
          ? 'text-amber-800 dark:text-amber-300'
          : 'text-slate-500 dark:text-slate-400';

  const successRateLabel =
    summary.totalGeminiCalls > 0
      ? `${Math.round((summary.successfulGeminiCalls / summary.totalGeminiCalls) * 100)}%`
      : '—';

  return (
    <section
      aria-label="Auditoria visual e performance de geração de vídeo"
      data-testid="video-performance-monitor"
      className="rounded-lg border border-slate-200 dark:border-blue-500/20 bg-slate-50/80 dark:bg-[#050c1d] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Gauge className="w-4 h-4 text-[#1d4ed8] dark:text-[#38bdf8] shrink-0" />
          <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
            Auditoria Visual · Gemini & Frames
          </h3>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className={`text-[11px] font-bold ${badgeToneClass}`}>
            {latencyStatus.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {onExportReport && (
            <button
              type="button"
              disabled={exportingReport}
              onClick={onExportReport}
              data-testid="export-video-diagnostic-btn"
              className="text-[11px] font-bold text-[#1d4ed8] hover:text-blue-900 dark:text-[#38bdf8] dark:hover:text-white bg-white dark:bg-[#071127] border border-blue-200 dark:border-blue-500/30 px-2.5 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              title="Exportar logs de erro e métricas do Web Worker em formato .txt"
            >
              <FileDown className="w-3 h-3" />
              {exportingReport ? 'Exportando...' : 'Exportar Log (.txt)'}
            </button>
          )}
          {hasAnyMetric && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              title="Zerar métricas desta sessão"
            >
              <RotateCcw className="w-3 h-3" />
              Zerar métricas
            </button>
          )}
        </div>
      </div>

      {/* Unified hairline KPI bar (single elevation, no nested cards) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-blue-500/20 rounded-md border border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#071127] tabular-nums">
        <div className="px-3 py-2">
          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-[#38bdf8]" />
            Última API Gemini
          </div>
          <div
            data-testid="perf-last-gemini-latency"
            className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5"
          >
            {formatLatencyLabel(summary.lastGeminiLatencyMs)}
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
            {summary.lastModel || 'Nenhuma chamada'}
          </div>
        </div>

        <div className="px-3 py-2">
          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Activity className="w-3 h-3 text-emerald-500" />
            Média / Min–Máx
          </div>
          <div
            data-testid="perf-avg-gemini-latency"
            className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5"
          >
            {formatLatencyLabel(summary.avgGeminiLatencyMs)}
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate font-mono">
            {summary.totalGeminiCalls > 0
              ? `Min ${formatLatencyLabel(summary.minGeminiLatencyMs)} · Máx ${formatLatencyLabel(summary.maxGeminiLatencyMs)}`
              : 'Sem histórico'}
          </div>
        </div>

        <div className="px-3 py-2">
          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
            Sucesso API
          </div>
          <div className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5">
            {successRateLabel}
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
            {summary.totalGeminiCalls > 0
              ? `${summary.successfulGeminiCalls}/${summary.totalGeminiCalls} chamadas`
              : '0 chamadas'}
          </div>
        </div>

        <div className="px-3 py-2">
          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Cpu className="w-3 h-3 text-indigo-400" />
            Render & FFmpeg
          </div>
          <div className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5">
            {formatLatencyLabel(summary.lastRenderDurationMs)}
          </div>
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {summary.lastRenderDurationMs !== null
              ? `${summary.lastEffectiveFps ?? 30} fps · ${
                  summary.lastRenderMode === 'web-worker'
                    ? summary.lastWorkerTransferMode === 'offscreen-canvas'
                      ? 'OffscreenCanvas GPU'
                      : summary.lastWorkerTransferMode === 'shared-ring-buffer'
                        ? 'Web Worker (Ring SAB)'
                        : summary.lastWorkerTransferMode === 'typed-array-pool'
                          ? 'Web Worker (TypedPool)'
                          : 'Web Worker'
                    : 'Main Thread'
                } · MP4 ${formatLatencyLabel(summary.lastFinalizeDurationMs)}`
              : 'Aguardando render'}
          </div>
        </div>
      </div>

      <VideoAuditDashboard summary={summary} liveTelemetry={liveTelemetry} />
    </section>
  );
};
