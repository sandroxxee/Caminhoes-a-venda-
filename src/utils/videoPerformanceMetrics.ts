export type GeminiMetricOperation = 'diretor-ia' | 'gemini-omni' | 'pool-check';
export type GeminiMetricOutcome = 'sucesso' | 'retry' | 'erro';

export type VideoPipelinePhaseId =
  | 'gemini-api'
  | 'effects-layer'
  | 'depth-3d'
  | 'frame-render'
  | 'mp4-finalize';

export type VideoExecutionBottleneckKind =
  | 'balanced'
  | 'network-gemini-api'
  | 'network-mp4-upload'
  | 'depth-3d-cpu'
  | 'frame-processing-cpu';

export interface GeminiApiCallMetric {
  id: string;
  operation: GeminiMetricOperation;
  model: string;
  attempt: number;
  latencyMs: number;
  httpStatus?: number;
  outcome: GeminiMetricOutcome;
  timestamp: string;
  endpointPath?: string;
  accountLabel?: string;
}

export interface VideoExecutionAuditRecord {
  id: string;
  traceId: string;
  timestamp: string;
  label: string;
  engineMode: 'local' | 'gemini';
  modelOrEngine: string;
  resolutionLabel: string;
  status: 'sucesso' | 'erro' | 'cancelado';
  totalDurationMs: number;
  geminiLatencyMs: number | null;
  geminiCallsCount: number;
  imagesLoadMs: number | null;
  depthMapMs: number | null;
  frameLoopMs: number | null;
  finalizeMs: number | null;
  totalFrames: number | null;
  avgFrameMs: number | null;
  effectiveFps: number | null;
  renderMode: 'web-worker' | 'main-thread' | null;
  workerTransferMode:
    | 'offscreen-canvas'
    | 'shared-ring-buffer'
    | 'image-bitmap'
    | 'typed-array-pool'
    | 'main-thread'
    | null;
  bottleneck: VideoExecutionBottleneckKind;
  bottleneckSharePct: number;
  bottleneckReason: string;
  errorDetail?: string;
}

export interface GeminiApiLatencyBreakdownItem {
  key: string;
  label: string;
  model: string;
  endpointPath?: string;
  count: number;
  successCount: number;
  successRatePct: number;
  lastMs: number;
  avgMs: number;
  maxMs: number;
  latestOutcome: GeminiMetricOutcome;
  latestHttpStatus?: number;
  latestTimestamp: string;
}

export interface LivePipelineTelemetry {
  isGenerating: boolean;
  engineMode: 'local' | 'gemini';
  activePhase: VideoPipelinePhaseId;
  stageText: string;
  elapsedSeconds: number;
  phaseElapsedMs: number;
  currentFrame: number | null;
  totalFrames: number | null;
  liveFps: number | null;
  liveAvgFrameMs: number | null;
  activeGeminiLatencyMs: number | null;
}

export interface VideoProcessingStatusState {
  phase: VideoPipelinePhaseId;
  stageLabel: string;
  currentFrame: number | null;
  totalFrames: number | null;
  percent: number;
  activeAttempt: number;
  maxAttempts: number;
}

export interface VideoPerformanceSummary {
  lastGeminiLatencyMs: number | null;
  avgGeminiLatencyMs: number | null;
  minGeminiLatencyMs: number | null;
  maxGeminiLatencyMs: number | null;
  totalGeminiCalls: number;
  successfulGeminiCalls: number;
  lastModel: string | null;
  lastRenderDurationMs: number | null;
  lastFinalizeDurationMs: number | null;
  lastEffectiveFps: number | null;
  lastRenderMode: 'web-worker' | 'main-thread' | null;
  lastWorkerTransferMode:
    | 'offscreen-canvas'
    | 'shared-ring-buffer'
    | 'image-bitmap'
    | 'typed-array-pool'
    | 'main-thread'
    | null;
  lastRenderResolution: string | null;
  totalLocalRenders: number;
  webWorkerRenders: number;
  offscreenCanvasRenders: number;
  sharedRingBufferRenders: number;
  recentCalls: GeminiApiCallMetric[];
  recentExecutions: VideoExecutionAuditRecord[];
}

export const INITIAL_VIDEO_PERFORMANCE_SUMMARY: VideoPerformanceSummary = {
  lastGeminiLatencyMs: null,
  avgGeminiLatencyMs: null,
  minGeminiLatencyMs: null,
  maxGeminiLatencyMs: null,
  totalGeminiCalls: 0,
  successfulGeminiCalls: 0,
  lastModel: null,
  lastRenderDurationMs: null,
  lastFinalizeDurationMs: null,
  lastEffectiveFps: null,
  lastRenderMode: null,
  lastWorkerTransferMode: null,
  lastRenderResolution: null,
  totalLocalRenders: 0,
  webWorkerRenders: 0,
  offscreenCanvasRenders: 0,
  sharedRingBufferRenders: 0,
  recentCalls: [],
  recentExecutions: [],
};

const MAX_RECENT_GEMINI_CALLS = 20;
const MAX_RECENT_EXECUTIONS = 12;

export function recordGeminiMetric(
  prev: VideoPerformanceSummary,
  metric: GeminiApiCallMetric
): VideoPerformanceSummary {
  const safeLatency = Math.max(0, Math.round(metric.latencyMs));
  const normalized: GeminiApiCallMetric = {
    ...metric,
    latencyMs: safeLatency,
  };
  const recentCalls = [normalized, ...prev.recentCalls].slice(0, MAX_RECENT_GEMINI_CALLS);
  const totalGeminiCalls = prev.totalGeminiCalls + 1;
  const successfulGeminiCalls =
    prev.successfulGeminiCalls + (normalized.outcome === 'sucesso' ? 1 : 0);

  const prevTotalLatency =
    prev.avgGeminiLatencyMs !== null ? prev.avgGeminiLatencyMs * prev.totalGeminiCalls : 0;
  const avgGeminiLatencyMs = Math.round((prevTotalLatency + safeLatency) / totalGeminiCalls);
  const minGeminiLatencyMs =
    prev.minGeminiLatencyMs === null ? safeLatency : Math.min(prev.minGeminiLatencyMs, safeLatency);
  const maxGeminiLatencyMs =
    prev.maxGeminiLatencyMs === null ? safeLatency : Math.max(prev.maxGeminiLatencyMs, safeLatency);

  return {
    ...prev,
    lastGeminiLatencyMs: safeLatency,
    avgGeminiLatencyMs,
    minGeminiLatencyMs,
    maxGeminiLatencyMs,
    totalGeminiCalls,
    successfulGeminiCalls,
    lastModel: normalized.model,
    recentCalls,
  };
}

export function recordRenderMetric(
  prev: VideoPerformanceSummary,
  meta: {
    renderDurationMs: number;
    finalizeDurationMs: number | null;
    effectiveFps: number | null;
    renderMode?: 'web-worker' | 'main-thread';
    workerTransferMode?:
      | 'offscreen-canvas'
      | 'shared-ring-buffer'
      | 'image-bitmap'
      | 'typed-array-pool'
      | 'main-thread';
    resolutionLabel?: string;
  }
): VideoPerformanceSummary {
  const nextMode = meta.renderMode ?? prev.lastRenderMode ?? null;
  const nextTransferMode =
    meta.workerTransferMode ??
    (meta.renderMode === 'main-thread' ? 'main-thread' : prev.lastWorkerTransferMode ?? null);
  return {
    ...prev,
    lastRenderDurationMs: Math.max(0, Math.round(meta.renderDurationMs)),
    lastFinalizeDurationMs:
      meta.finalizeDurationMs !== null ? Math.max(0, Math.round(meta.finalizeDurationMs)) : null,
    lastEffectiveFps:
      meta.effectiveFps !== null ? Number(meta.effectiveFps.toFixed(1)) : null,
    lastRenderMode: nextMode,
    lastWorkerTransferMode: nextTransferMode,
    lastRenderResolution: meta.resolutionLabel ?? prev.lastRenderResolution ?? null,
    totalLocalRenders: prev.totalLocalRenders + 1,
    webWorkerRenders: prev.webWorkerRenders + (meta.renderMode === 'web-worker' ? 1 : 0),
    offscreenCanvasRenders:
      prev.offscreenCanvasRenders + (meta.workerTransferMode === 'offscreen-canvas' ? 1 : 0),
    sharedRingBufferRenders:
      prev.sharedRingBufferRenders + (meta.workerTransferMode === 'shared-ring-buffer' ? 1 : 0),
  };
}

export function diagnoseExecutionBottleneck(input: {
  totalDurationMs: number;
  geminiLatencyMs?: number | null;
  imagesLoadMs?: number | null;
  depthMapMs?: number | null;
  frameLoopMs?: number | null;
  finalizeMs?: number | null;
  effectiveFps?: number | null;
  renderMode?: 'web-worker' | 'main-thread' | null;
}): {
  bottleneck: VideoExecutionBottleneckKind;
  sharePct: number;
  reason: string;
} {
  const gemini = Math.max(0, Math.round(input.geminiLatencyMs ?? 0));
  const images = Math.max(0, Math.round(input.imagesLoadMs ?? 0));
  const depth = Math.max(0, Math.round(input.depthMapMs ?? 0));
  const frames = Math.max(0, Math.round(input.frameLoopMs ?? 0));
  const finalize = Math.max(0, Math.round(input.finalizeMs ?? 0));
  const trackedTotal = Math.max(1, gemini + images + depth + frames + finalize, input.totalDurationMs);

  const geminiShare = Math.round((gemini / trackedTotal) * 100);
  const finalizeShare = Math.round((finalize / trackedTotal) * 100);
  const depthShare = Math.round((depth / trackedTotal) * 100);
  const framesShare = Math.round((frames / trackedTotal) * 100);

  if (gemini > 0 && (gemini >= 6000 || (geminiShare >= 38 && gemini >= frames && gemini >= finalize))) {
    return {
      bottleneck: 'network-gemini-api',
      sharePct: geminiShare,
      reason: `API Gemini concentrou ${geminiShare}% (${formatLatencyLabel(gemini)}) do tempo total.`,
    };
  }

  if (finalize > 0 && (finalize >= 5000 || (finalizeShare >= 38 && finalize >= frames && finalize >= gemini))) {
    return {
      bottleneck: 'network-mp4-upload',
      sharePct: finalizeShare,
      reason: `Envio e transcodificação MP4 no servidor levou ${finalizeShare}% (${formatLatencyLabel(finalize)}).`,
    };
  }

  if (depth > 0 && (depthShare >= 30 || depth >= 4000)) {
    return {
      bottleneck: 'depth-3d-cpu',
      sharePct: depthShare,
      reason: `Cálculo do mapa de profundidade 3D consumiu ${depthShare}% (${formatLatencyLabel(depth)}).`,
    };
  }

  if (
    frames > 0 &&
    ((input.effectiveFps !== null &&
      input.effectiveFps !== undefined &&
      input.effectiveFps < 22 &&
      framesShare >= 40) ||
      framesShare >= 68)
  ) {
    const fpsText =
      input.effectiveFps !== null && input.effectiveFps !== undefined
        ? ` a ${input.effectiveFps} fps`
        : '';
    const modeText = input.renderMode === 'main-thread' ? ' no Main Thread' : ' no Worker';
    return {
      bottleneck: 'frame-processing-cpu',
      sharePct: framesShare,
      reason: `Loop de frames${modeText}${fpsText} representou ${framesShare}% (${formatLatencyLabel(frames)}).`,
    };
  }

  const dominantShare = Math.max(geminiShare, finalizeShare, depthShare, framesShare);
  return {
    bottleneck: 'balanced',
    sharePct: dominantShare,
    reason: 'Tempos de rede e processamento de frames dentro da faixa esperada.',
  };
}

export function formatBottleneckLabel(kind: VideoExecutionBottleneckKind): string {
  switch (kind) {
    case 'network-gemini-api':
      return 'Gargalo: Rede / API Gemini';
    case 'network-mp4-upload':
      return 'Gargalo: Rede / MP4 FFmpeg';
    case 'depth-3d-cpu':
      return 'Gargalo: Mapa 3D (CPU)';
    case 'frame-processing-cpu':
      return 'Gargalo: Processamento de Frames';
    case 'balanced':
    default:
      return 'Fluxo equilibrado';
  }
}

export function recordExecutionAudit(
  prev: VideoPerformanceSummary,
  input: Omit<VideoExecutionAuditRecord, 'bottleneck' | 'bottleneckSharePct' | 'bottleneckReason'> & {
    bottleneck?: VideoExecutionBottleneckKind;
    bottleneckSharePct?: number;
    bottleneckReason?: string;
  }
): VideoPerformanceSummary {
  const diagnosed = diagnoseExecutionBottleneck({
    totalDurationMs: input.totalDurationMs,
    geminiLatencyMs: input.geminiLatencyMs,
    imagesLoadMs: input.imagesLoadMs,
    depthMapMs: input.depthMapMs,
    frameLoopMs: input.frameLoopMs,
    finalizeMs: input.finalizeMs,
    effectiveFps: input.effectiveFps,
    renderMode: input.renderMode,
  });

  const record: VideoExecutionAuditRecord = {
    ...input,
    totalDurationMs: Math.max(0, Math.round(input.totalDurationMs)),
    bottleneck: input.bottleneck ?? diagnosed.bottleneck,
    bottleneckSharePct: input.bottleneckSharePct ?? diagnosed.sharePct,
    bottleneckReason: input.bottleneckReason ?? diagnosed.reason,
  };

  const recentExecutions = [record, ...prev.recentExecutions].slice(0, MAX_RECENT_EXECUTIONS);
  return {
    ...prev,
    recentExecutions,
  };
}

export function computeGeminiLatencyByApi(
  calls: ReadonlyArray<GeminiApiCallMetric>
): GeminiApiLatencyBreakdownItem[] {
  const grouped = new Map<
    string,
    {
      key: string;
      label: string;
      model: string;
      endpointPath?: string;
      latencies: number[];
      successCount: number;
      lastMs: number;
      latestOutcome: GeminiMetricOutcome;
      latestHttpStatus?: number;
      latestTimestamp: string;
    }
  >();

  for (const call of calls) {
    const endpointSuffix = call.endpointPath ? `:${call.endpointPath}` : '';
    const key = `${call.operation}:${call.model}${endpointSuffix}`;
    const existing = grouped.get(key);
    const label =
      call.operation === 'diretor-ia'
        ? 'Diretor IA (Plano 4K)'
        : call.operation === 'gemini-omni'
          ? 'Gemini Omni (Vídeo IA)'
          : call.endpointPath
            ? `Sonda Endpoint (${call.endpointPath})`
            : 'Conectividade Pool Gemini';

    if (!existing) {
      grouped.set(key, {
        key,
        label,
        model: call.model,
        endpointPath: call.endpointPath,
        latencies: [call.latencyMs],
        successCount: call.outcome === 'sucesso' ? 1 : 0,
        lastMs: call.latencyMs,
        latestOutcome: call.outcome,
        latestHttpStatus: call.httpStatus,
        latestTimestamp: call.timestamp,
      });
    } else {
      existing.latencies.push(call.latencyMs);
      if (call.outcome === 'sucesso') {
        existing.successCount += 1;
      }
    }
  }

  const items: GeminiApiLatencyBreakdownItem[] = [];
  for (const group of grouped.values()) {
    const count = group.latencies.length;
    const sum = group.latencies.reduce((acc, v) => acc + v, 0);
    const maxMs = Math.max(...group.latencies);
    items.push({
      key: group.key,
      label: group.label,
      model: group.model,
      endpointPath: group.endpointPath,
      count,
      successCount: group.successCount,
      successRatePct: Math.round((group.successCount / Math.max(1, count)) * 100),
      lastMs: group.lastMs,
      avgMs: Math.round(sum / Math.max(1, count)),
      maxMs,
      latestOutcome: group.latestOutcome,
      latestHttpStatus: group.latestHttpStatus,
      latestTimestamp: group.latestTimestamp,
    });
  }

  return items.sort((a, b) => b.avgMs - a.avgMs);
}

export function formatLatencyLabel(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
}

export function classifyGeminiLatencyStatus(ms: number | null): {
  label: string;
  tone: 'fast' | 'normal' | 'slow' | 'idle';
} {
  if (ms === null || !Number.isFinite(ms)) {
    return { label: 'Aguardando chamada', tone: 'idle' };
  }
  if (ms <= 2500) {
    return { label: 'Rápida', tone: 'fast' };
  }
  if (ms <= 8000) {
    return { label: 'Moderada', tone: 'normal' };
  }
  return { label: 'Lenta', tone: 'slow' };
}

/**
 * Infers the current visual processing phase from stage labels emitted by
 * Gemini retries and localVideoRenderer.
 */
export function inferVideoPipelinePhase(stageLabel: string): VideoPipelinePhaseId {
  const s = stageLabel.toLowerCase();
  if (s.includes('finalizando mp4') || s.includes('ffmpeg')) {
    return 'mp4-finalize';
  }
  if (s.includes('processando frame')) {
    return 'frame-render';
  }
  if (s.includes('profundidade 3d') || s.includes('parallax')) {
    return 'depth-3d';
  }
  if (
    s.includes('camada de efeitos') ||
    s.includes('carregando fotos') ||
    s.includes('gravador')
  ) {
    return 'effects-layer';
  }
  if (
    s.includes('diretor ia') ||
    s.includes('gemini') ||
    s.includes('tentativa') ||
    s.includes('gerando clipe ia') ||
    s.includes('gerando vídeo ia') ||
    s.includes('verificando chaves')
  ) {
    return 'gemini-api';
  }
  return 'effects-layer';
}
