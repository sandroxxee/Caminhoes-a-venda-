import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Cpu,
  Globe,
  Layers,
  Wifi,
  XCircle,
} from 'lucide-react';
import {
  GeminiApiCallMetric,
  LivePipelineTelemetry,
  VideoExecutionAuditRecord,
  VideoExecutionBottleneckKind,
  VideoPerformanceSummary,
  classifyGeminiLatencyStatus,
  computeGeminiLatencyByApi,
  formatBottleneckLabel,
  formatLatencyLabel,
} from '../utils/videoPerformanceMetrics';

export type AuditExecutionFilter = 'all' | 'bottlenecks' | 'gemini' | 'local';

export interface VideoAuditDashboardProps {
  summary: VideoPerformanceSummary;
  liveTelemetry?: LivePipelineTelemetry | null;
}

function getBottleneckToneClasses(kind: VideoExecutionBottleneckKind): {
  textClass: string;
  dotClass: string;
  categoryLabel: string;
} {
  switch (kind) {
    case 'network-gemini-api':
    case 'network-mp4-upload':
      return {
        textClass: 'text-red-700 dark:text-red-300',
        dotClass: 'bg-red-500',
        categoryLabel: 'Rede / API',
      };
    case 'depth-3d-cpu':
    case 'frame-processing-cpu':
      return {
        textClass: 'text-amber-800 dark:text-amber-300',
        dotClass: 'bg-amber-500',
        categoryLabel: 'CPU / Frames',
      };
    case 'balanced':
    default:
      return {
        textClass: 'text-emerald-700 dark:text-emerald-300',
        dotClass: 'bg-emerald-500',
        categoryLabel: 'Equilibrado',
      };
  }
}

function getLivePhaseLabel(phase: LivePipelineTelemetry['activePhase']): string {
  switch (phase) {
    case 'gemini-api':
      return 'Rede / API Gemini';
    case 'effects-layer':
      return 'Decodificação & Efeitos';
    case 'depth-3d':
      return 'Mapa de Profundidade 3D';
    case 'frame-render':
      return 'Processamento de Frames';
    case 'mp4-finalize':
      return 'Upload & Finalização MP4';
  }
}

function detectLiveBottleneck(live: LivePipelineTelemetry): {
  isBottleneck: boolean;
  tone: 'nominal' | 'warning' | 'critical';
  headline: string;
  detail: string;
} {
  if (live.activePhase === 'gemini-api' && live.phaseElapsedMs >= 8000) {
    return {
      isBottleneck: true,
      tone: 'critical',
      headline: 'Gargalo de rede detectado na API Gemini',
      detail: `Requisição aguardando resposta há ${formatLatencyLabel(live.phaseElapsedMs)}.`,
    };
  }
  if (live.activePhase === 'gemini-api' && live.phaseElapsedMs >= 4000) {
    return {
      isBottleneck: true,
      tone: 'warning',
      headline: 'Latência moderada na rede / API Gemini',
      detail: `Tempo decorrido nesta etapa: ${formatLatencyLabel(live.phaseElapsedMs)}.`,
    };
  }
  if (live.activePhase === 'mp4-finalize' && live.phaseElapsedMs >= 5000) {
    return {
      isBottleneck: true,
      tone: 'warning',
      headline: 'Gargalo de rede ou transcodificação MP4',
      detail: `Servidor FFmpeg processando upload há ${formatLatencyLabel(live.phaseElapsedMs)}.`,
    };
  }
  if (
    live.activePhase === 'frame-render' &&
    live.liveFps !== null &&
    live.liveFps < 18
  ) {
    return {
      isBottleneck: true,
      tone: 'critical',
      headline: 'Gargalo local no processamento de frames',
      detail: `Cadência atual em ${live.liveFps.toFixed(1)} fps (${formatLatencyLabel(live.liveAvgFrameMs)}/frame).`,
    };
  }
  if (live.activePhase === 'depth-3d' && live.phaseElapsedMs >= 3500) {
    return {
      isBottleneck: true,
      tone: 'warning',
      headline: 'Cálculo intensivo de mapa 3D',
      detail: `Extração de profundidade em ${formatLatencyLabel(live.phaseElapsedMs)}.`,
    };
  }

  return {
    isBottleneck: false,
    tone: 'nominal',
    headline: 'Fluxo equilibrado em tempo real',
    detail:
      live.liveFps !== null
        ? `Ritmo de frames em ${live.liveFps.toFixed(1)} fps (${formatLatencyLabel(live.liveAvgFrameMs)}/frame).`
        : `Etapa atual executando há ${formatLatencyLabel(live.phaseElapsedMs)}.`,
  };
}

function getTransferLabel(mode: VideoExecutionAuditRecord['workerTransferMode']): string {
  switch (mode) {
    case 'offscreen-canvas':
      return 'OffscreenCanvas GPU';
    case 'shared-ring-buffer':
      return 'Worker (Ring SAB)';
    case 'typed-array-pool':
      return 'Worker (TypedPool)';
    case 'image-bitmap':
      return 'Worker (ImageBitmap)';
    case 'main-thread':
      return 'Main Thread';
    default:
      return 'Nuvem Gemini';
  }
}

export const VideoAuditDashboard: React.FC<VideoAuditDashboardProps> = ({
  summary,
  liveTelemetry,
}) => {
  const [execFilter, setExecFilter] = useState<AuditExecutionFilter>('all');
  const [showRawCalls, setShowRawCalls] = useState(false);

  const apiBreakdown = useMemo(
    () => computeGeminiLatencyByApi(summary.recentCalls),
    [summary.recentCalls]
  );

  const maxApiScaleMs = useMemo(() => {
    if (apiBreakdown.length === 0) return 5000;
    const peak = Math.max(...apiBreakdown.map((item) => Math.max(item.avgMs, item.lastMs)));
    return Math.max(2500, peak);
  }, [apiBreakdown]);

  const filteredExecutions = useMemo(() => {
    const list = summary.recentExecutions || [];
    if (execFilter === 'bottlenecks') {
      return list.filter((item) => item.bottleneck !== 'balanced' || item.status !== 'sucesso');
    }
    if (execFilter === 'gemini') {
      return list.filter((item) => item.engineMode === 'gemini');
    }
    if (execFilter === 'local') {
      return list.filter((item) => item.engineMode === 'local');
    }
    return list;
  }, [execFilter, summary.recentExecutions]);

  const liveDiagnosis = useMemo(
    () => (liveTelemetry?.isGenerating ? detectLiveBottleneck(liveTelemetry) : null),
    [liveTelemetry]
  );

  return (
    <div
      data-testid="video-audit-dashboard"
      className="pt-2.5 border-t border-slate-200 dark:border-blue-500/20 space-y-3"
    >
      {/* Live real-time bottleneck radar during execution */}
      {liveTelemetry?.isGenerating && liveDiagnosis && (
        <div
          data-testid="audit-live-bottleneck"
          className={`rounded-md border px-3 py-2.5 space-y-1.5 ${
            liveDiagnosis.tone === 'critical'
              ? 'bg-red-50/80 border-red-200 dark:bg-red-950/35 dark:border-red-500/35'
              : liveDiagnosis.tone === 'warning'
                ? 'bg-amber-50/80 border-amber-200 dark:bg-amber-950/35 dark:border-amber-500/35'
                : 'bg-sky-50/70 border-sky-200 dark:bg-[#071127] dark:border-sky-500/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              {liveDiagnosis.tone === 'nominal' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              ) : (
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    liveDiagnosis.tone === 'critical' ? 'text-red-500' : 'text-amber-500'
                  }`}
                />
              )}
              <span>{liveDiagnosis.headline}</span>
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {getLivePhaseLabel(liveTelemetry.activePhase)} ·{' '}
              {formatLatencyLabel(liveTelemetry.phaseElapsedMs)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
            <span>{liveDiagnosis.detail}</span>
            <div className="flex items-center gap-3 font-mono">
              {liveTelemetry.currentFrame !== null && liveTelemetry.totalFrames !== null && (
                <span>
                  Quadros: {liveTelemetry.currentFrame}/{liveTelemetry.totalFrames}
                </span>
              )}
              {liveTelemetry.liveFps !== null && (
                <span>{liveTelemetry.liveFps.toFixed(1)} fps</span>
              )}
              {liveTelemetry.activeGeminiLatencyMs !== null && (
                <span>Última API: {formatLatencyLabel(liveTelemetry.activeGeminiLatencyMs)}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Section 1: Per-API Gemini Latency Visual Breakdown */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[#1d4ed8] dark:text-[#38bdf8]" />
            <span>Latência por API do Gemini</span>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {apiBreakdown.length > 0
              ? `${apiBreakdown.length} endpoint(s) monitorado(s) · ${summary.totalGeminiCalls} chamada(s)`
              : 'Nenhuma chamada registrada nesta sessão'}
          </span>
        </div>

        {apiBreakdown.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-200 dark:border-blue-500/20 px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            Execute uma geração com IA ou clique em verificar chaves do pool para visualizar a latência comparativa de cada endpoint do Gemini.
          </div>
        ) : (
          <div
            data-testid="audit-gemini-api-breakdown"
            className="divide-y divide-slate-200/80 dark:divide-blue-500/15 rounded-md border border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#071127]"
          >
            {apiBreakdown.map((api) => {
              const barPct = Math.max(4, Math.min(100, Math.round((api.avgMs / maxApiScaleMs) * 100)));
              const tone = classifyGeminiLatencyStatus(api.avgMs);
              const barColor =
                tone.tone === 'fast'
                  ? 'bg-emerald-500'
                  : tone.tone === 'normal'
                    ? 'bg-sky-500'
                    : 'bg-red-500';
              const statusTextClass =
                tone.tone === 'fast'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : tone.tone === 'normal'
                    ? 'text-sky-700 dark:text-sky-300'
                    : 'text-red-700 dark:text-red-300';

              return (
                <div key={api.key} className="px-3 py-2 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {api.label}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-600 dark:text-slate-300 font-mono truncate">
                        {api.model}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {api.successCount}/{api.count} OK ({api.successRatePct}%)
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className={`text-[10.5px] font-bold ${statusTextClass}`}>
                        {tone.tone === 'slow' ? 'Gargalo Rede' : tone.label}
                      </span>
                      <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                        Méd {formatLatencyLabel(api.avgMs)}
                      </span>
                      <span className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                        Últ {formatLatencyLabel(api.lastMs)} · Máx {formatLatencyLabel(api.maxMs)}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Recent Executions Audit History + Bottleneck Proportion Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
            <span>Histórico Recente de Execuções e Gargalos</span>
          </div>

          {/* Segmented filter tabs (interactive buttons) */}
          <div
            role="group"
            aria-label="Filtrar execuções na auditoria"
            className="flex items-center gap-1 p-0.5 rounded-md bg-slate-200/70 dark:bg-[#071127] border border-slate-200 dark:border-blue-500/20"
          >
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'bottlenecks', label: 'Gargalos' },
                { id: 'gemini', label: 'Gemini IA' },
                { id: 'local', label: 'Render Local' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`audit-filter-${tab.id}`}
                onClick={() => setExecFilter(tab.id)}
                className={`px-2 py-1 text-[10.5px] font-bold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  execFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1d4ed8] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Color key legend */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-sky-500 shrink-0" />
            Rede / API Gemini
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-amber-500 shrink-0" />
            Fotos & Mapa 3D
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-emerald-500 shrink-0" />
            Processamento de Frames
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-indigo-500 shrink-0" />
            Upload & MP4 FFmpeg
          </span>
        </div>

        {filteredExecutions.length === 0 ? (
          <div
            data-testid="audit-executions-empty"
            className="rounded-md border border-dashed border-slate-200 dark:border-blue-500/20 px-3 py-3 text-[11px] text-slate-500 dark:text-slate-400"
          >
            {summary.recentExecutions.length === 0
              ? 'Nenhuma execução concluída nesta sessão ainda. Ao gerar um vídeo local ou IA, o gráfico de distribuição por etapa e gargalos aparecerá aqui.'
              : 'Nenhuma execução corresponde ao filtro selecionado.'}
          </div>
        ) : (
          <div
            data-testid="audit-executions-list"
            className="divide-y divide-slate-200/80 dark:divide-blue-500/15 rounded-md border border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#071127] max-h-72 overflow-y-auto"
          >
            {filteredExecutions.map((exec) => {
              const geminiMs = Math.max(0, exec.geminiLatencyMs ?? 0);
              const prepMs = Math.max(0, (exec.imagesLoadMs ?? 0) + (exec.depthMapMs ?? 0));
              const framesMs = Math.max(0, exec.frameLoopMs ?? 0);
              const finalizeMs = Math.max(0, exec.finalizeMs ?? 0);
              const sumTracked = Math.max(1, geminiMs + prepMs + framesMs + finalizeMs);

              const pctGemini = Math.round((geminiMs / sumTracked) * 100);
              const pctPrep = Math.round((prepMs / sumTracked) * 100);
              const pctFrames = Math.round((framesMs / sumTracked) * 100);
              const pctFinalize = Math.max(0, 100 - pctGemini - pctPrep - pctFrames);

              const bottleneckTone = getBottleneckToneClasses(exec.bottleneck);

              return (
                <div
                  key={exec.id}
                  data-testid="audit-execution-row"
                  className="px-3 py-2.5 space-y-1.5"
                >
                  {/* Header line */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {exec.label}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-600 dark:text-slate-300 font-mono">
                        {exec.modelOrEngine}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {exec.resolutionLabel}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {getTransferLabel(exec.workerTransferMode)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 font-bold text-[10.5px] ${
                          exec.status === 'sucesso'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-red-700 dark:text-red-300'
                        }`}
                      >
                        {exec.status === 'sucesso' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        {exec.status === 'sucesso'
                          ? 'Sucesso'
                          : exec.status === 'cancelado'
                            ? 'Cancelado'
                            : 'Erro'}
                      </span>
                      <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                        {formatLatencyLabel(exec.totalDurationMs)}
                      </span>
                      <span className="text-[10.5px] font-mono text-slate-400">
                        {exec.timestamp}
                      </span>
                    </div>
                  </div>

                  {/* Stacked proportion bar */}
                  <div
                    className="w-full h-2 rounded-sm bg-slate-100 dark:bg-slate-800 overflow-hidden flex"
                    title={`Gemini ${pctGemini}% · Prep/3D ${pctPrep}% · Frames ${pctFrames}% · MP4 ${pctFinalize}%`}
                  >
                    {geminiMs > 0 && (
                      <div
                        className="h-full bg-sky-500"
                        style={{ width: `${Math.max(2, pctGemini)}%` }}
                      />
                    )}
                    {prepMs > 0 && (
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${Math.max(2, pctPrep)}%` }}
                      />
                    )}
                    {framesMs > 0 && (
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${Math.max(2, pctFrames)}%` }}
                      />
                    )}
                    {finalizeMs > 0 && (
                      <div
                        className="h-full bg-indigo-500"
                        style={{ width: `${Math.max(2, pctFinalize)}%` }}
                      />
                    )}
                  </div>

                  {/* Breakdown numbers + bottleneck diagnosis */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-slate-600 dark:text-slate-300 font-mono">
                      {exec.geminiLatencyMs !== null && (
                        <span>
                          API Gemini: {formatLatencyLabel(exec.geminiLatencyMs)}
                          {exec.geminiCallsCount > 1 ? ` (${exec.geminiCallsCount}x)` : ''}
                        </span>
                      )}
                      {exec.depthMapMs !== null && exec.depthMapMs > 0 && (
                        <span>3D: {formatLatencyLabel(exec.depthMapMs)}</span>
                      )}
                      {exec.frameLoopMs !== null && (
                        <span>
                          Frames: {formatLatencyLabel(exec.frameLoopMs)}
                          {exec.effectiveFps !== null ? ` (${exec.effectiveFps} fps` : ''}
                          {exec.avgFrameMs !== null ? ` · ${exec.avgFrameMs} ms/f)` : exec.effectiveFps !== null ? ')' : ''}
                        </span>
                      )}
                      {exec.finalizeMs !== null && (
                        <span>MP4: {formatLatencyLabel(exec.finalizeMs)}</span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 font-bold ${bottleneckTone.textClass}`}
                    >
                      {exec.bottleneck === 'network-gemini-api' ||
                      exec.bottleneck === 'network-mp4-upload' ? (
                        <Wifi className="w-3 h-3 shrink-0" />
                      ) : exec.bottleneck === 'balanced' ? (
                        <Layers className="w-3 h-3 shrink-0" />
                      ) : (
                        <Cpu className="w-3 h-3 shrink-0" />
                      )}
                      <span>{formatBottleneckLabel(exec.bottleneck)}</span>
                      {exec.bottleneck !== 'balanced' && exec.bottleneckSharePct > 0 && (
                        <span className="font-mono">({exec.bottleneckSharePct}%)</span>
                      )}
                    </span>
                  </div>

                  {exec.errorDetail && (
                    <div className="text-[10.5px] text-red-700 dark:text-red-300 truncate">
                      Erro: {exec.errorDetail}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 3: Collapsible Individual Gemini Calls Log */}
      {summary.recentCalls.length > 0 && (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setShowRawCalls((prev) => !prev)}
            className="text-[11px] font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>
              {showRawCalls
                ? `Ocultar histórico detalhado de chamadas (${summary.recentCalls.length})`
                : `Ver todas as ${summary.recentCalls.length} chamadas individuais da API Gemini`}
            </span>
          </button>

          {showRawCalls && (
            <div className="divide-y divide-slate-200/80 dark:divide-blue-500/15 rounded-md border border-slate-200 dark:border-blue-500/20 bg-white dark:bg-[#071127] max-h-40 overflow-y-auto">
              {summary.recentCalls.map((call: GeminiApiCallMetric) => {
                const outcomeText =
                  call.outcome === 'sucesso'
                    ? 'OK'
                    : call.outcome === 'retry'
                      ? 'Retry'
                      : 'Erro';
                const outcomeColor =
                  call.outcome === 'sucesso'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : call.outcome === 'retry'
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-red-700 dark:text-red-300';

                return (
                  <div
                    key={call.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px] tabular-nums"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {call.operation === 'diretor-ia'
                          ? 'Diretor IA'
                          : call.operation === 'gemini-omni'
                            ? 'Gemini Omni'
                            : 'Pool Check'}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono truncate">
                        {call.endpointPath || call.model} · #{call.attempt}
                      </span>
                      {call.httpStatus ? (
                        <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          HTTP {call.httpStatus}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {formatLatencyLabel(call.latencyMs)}
                      </span>
                      <span className={`font-bold ${outcomeColor}`}>{outcomeText}</span>
                      <span className="text-slate-400">{call.timestamp}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
