import type { FailoverAttemptRecord, PoolPublicSnapshot } from './videoAccountPool';
import type { GeminiPoolConnectivityReport } from './geminiPoolConnectivity';
import {
  formatGeminiDiagnosticText,
  getJsHeapSnapshotMb,
  sanitizeLogPayload,
  sanitizeLogString,
  type CapturedVideoLogEntry,
  type GeminiBackendErrorDiagnostic,
} from './videoDebugLogger';
import {
  formatLatencyLabel,
  type VideoPerformanceSummary,
} from './videoPerformanceMetrics';
import type { VideoQueueJob } from './videoJobQueue';

export interface VideoSupportDiagnosticInput {
  generatedAt?: Date;
  studioContext: {
    engineMode: 'local' | 'gemini';
    aiVideoModel: string;
    resolution: string;
    aiResolution: string;
    duration: string;
    formatMode: string;
    localEngineId: string;
    colorGrade: string;
    soundtrack: string;
    webWorkerSupported: boolean;
    hasOffscreenCanvas: boolean;
    directOffscreenCanvasTransferSupported?: boolean;
    hasCreateImageBitmap: boolean;
    sharedArrayBufferSupported?: boolean;
    crossOriginIsolated?: boolean;
    hardwareConcurrency?: number | null;
    userAgent?: string;
  };
  performanceSummary: VideoPerformanceSummary;
  capturedLogs: ReadonlyArray<CapturedVideoLogEntry>;
  errorMessage?: string | null;
  lastErrorDiagnostic?: GeminiBackendErrorDiagnostic | null;
  backendRecentDiagnostics?: ReadonlyArray<GeminiBackendErrorDiagnostic>;
  failoverTrail?: ReadonlyArray<FailoverAttemptRecord>;
  poolSnapshot?: PoolPublicSnapshot | null;
  poolHealthReport?: GeminiPoolConnectivityReport | null;
  queueJobs?: ReadonlyArray<VideoQueueJob>;
}

export function buildVideoDiagnosticFilename(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return `diagnostico-video-studio-${y}${m}${d}-${hh}${mm}${ss}.txt`;
}

/**
 * Generates a secret-safe plain-text (.txt) diagnostic report combining
 * Web Worker performance metrics, Gemini API latencies, backend error stack traces,
 * key pool health, queue status, and structured DEBUG pipeline logs.
 */
export function buildVideoSupportDiagnosticTxt(input: VideoSupportDiagnosticInput): string {
  const now = input.generatedAt ?? new Date();
  const perf = input.performanceSummary;
  const ctx = input.studioContext;
  const jsHeap = getJsHeapSnapshotMb();

  const lines: string[] = [];
  lines.push('================================================================================');
  lines.push('RELATORIO TECNICO DE DIAGNOSTICO - ESTUDIO DE VIDEO (CAMINHOES A VENDA)');
  lines.push('================================================================================');
  lines.push(`Gerado em (ISO): ${now.toISOString()}`);
  lines.push(`Gerado em (Local): ${now.toLocaleString('pt-BR')}`);
  lines.push('');

  lines.push('--- 1. AMBIENTE E CONFIGURACAO DO ESTUDIO ---');
  lines.push(`Modo ativo: ${ctx.engineMode}`);
  lines.push(`Modelo IA selecionado: ${ctx.aiVideoModel}`);
  lines.push(`Resolucao Local / IA: ${ctx.resolution} / ${ctx.aiResolution}`);
  lines.push(`Formato / Duracao: ${ctx.formatMode} / ${ctx.duration}`);
  lines.push(`Motor local / Cor / Trilha: ${ctx.localEngineId} / ${ctx.colorGrade} / ${ctx.soundtrack}`);
  lines.push(
    `Suporte Web Worker: ${ctx.webWorkerSupported ? 'SIM' : 'NAO'} ` +
      `(Worker=${ctx.webWorkerSupported ? 'ok' : 'ausente'}, ` +
      `OffscreenCanvas=${ctx.hasOffscreenCanvas ? 'ok' : 'ausente'}, ` +
      `transferControlToOffscreen=${ctx.directOffscreenCanvasTransferSupported ? 'ok' : 'ausente'}, ` +
      `createImageBitmap=${ctx.hasCreateImageBitmap ? 'ok' : 'ausente'})`
  );
  lines.push(
    `Buffer circular SharedArrayBuffer: ${ctx.sharedArrayBufferSupported ? 'DISPONIVEL' : 'INDISPONIVEL (fallback ImageBitmap)'} ` +
      `(crossOriginIsolated=${ctx.crossOriginIsolated ? 'sim' : 'nao'})`
  );
  if (typeof ctx.hardwareConcurrency === 'number' && ctx.hardwareConcurrency > 0) {
    lines.push(`Nucleos CPU (hardwareConcurrency): ${ctx.hardwareConcurrency}`);
  }
  if (jsHeap) {
    lines.push(
      `JS Heap: used=${jsHeap.usedJSHeapMB} MB / total=${jsHeap.totalJSHeapMB} MB / limit=${jsHeap.jsHeapLimitMB} MB`
    );
  }
  if (ctx.userAgent) {
    lines.push(`User-Agent: ${sanitizeLogString(ctx.userAgent, 240)}`);
  }
  lines.push('');

  lines.push('--- 2. METRICAS DE PERFORMANCE (WEB WORKER, RENDER E API GEMINI) ---');
  lines.push(`Modo de execucao do ultimo render: ${perf.lastRenderMode || 'nenhum ainda'}`);
  lines.push(
    `Transferencia de frames Worker: ${perf.lastWorkerTransferMode || 'nenhum ainda'}`
  );
  lines.push(`Resolucao do ultimo render: ${perf.lastRenderResolution || '—'}`);
  lines.push(
    `Total de renders locais: ${perf.totalLocalRenders} (via Web Worker: ${perf.webWorkerRenders} | Ring SAB: ${perf.sharedRingBufferRenders}) · OffscreenCanvas GPU: ${perf.offscreenCanvasRenders ?? 0}`
  );
  lines.push(`Duracao do ultimo render: ${formatLatencyLabel(perf.lastRenderDurationMs)}`);
  lines.push(
    `Finalizacao FFmpeg MP4: ${formatLatencyLabel(perf.lastFinalizeDurationMs)}`
  );
  lines.push(
    `FPS efetivo do ultimo render: ${perf.lastEffectiveFps !== null ? `${perf.lastEffectiveFps} fps` : '—'}`
  );
  lines.push(
    `Chamadas API Gemini: ${perf.totalGeminiCalls} (sucesso: ${perf.successfulGeminiCalls})`
  );
  lines.push(
    `Latencia API Gemini: ultima=${formatLatencyLabel(perf.lastGeminiLatencyMs)} | ` +
      `media=${formatLatencyLabel(perf.avgGeminiLatencyMs)} | ` +
      `min=${formatLatencyLabel(perf.minGeminiLatencyMs)} | ` +
      `max=${formatLatencyLabel(perf.maxGeminiLatencyMs)}`
  );
  if (perf.lastModel) {
    lines.push(`Ultimo modelo Gemini consultado: ${perf.lastModel}`);
  }

  if (perf.recentCalls.length > 0) {
    lines.push('Historico recente de chamadas Gemini:');
    for (const call of perf.recentCalls) {
      lines.push(
        `  - [${call.timestamp}] ${call.operation}${call.endpointPath ? ` (${call.endpointPath})` : ''} | model=${call.model} | attempt=#${call.attempt} | ` +
          `http=${call.httpStatus ?? '—'} | latency=${formatLatencyLabel(call.latencyMs)} | outcome=${call.outcome}`
      );
    }
  }

  if (perf.recentExecutions && perf.recentExecutions.length > 0) {
    lines.push('Historico recente de auditoria de execucoes:');
    for (const exec of perf.recentExecutions) {
      lines.push(
        `  - [${exec.timestamp}] ${exec.label} | engine=${exec.modelOrEngine} | res=${exec.resolutionLabel} | ` +
          `status=${exec.status} | total=${formatLatencyLabel(exec.totalDurationMs)} | ` +
          `gemini=${formatLatencyLabel(exec.geminiLatencyMs)} | frames=${formatLatencyLabel(exec.frameLoopMs)} | ` +
          `mp4=${formatLatencyLabel(exec.finalizeMs)} | gargalo=${exec.bottleneck} (${exec.bottleneckSharePct}%)`
      );
    }
  }
  lines.push('');

  lines.push('--- 3. FILA DE PROCESSAMENTO E POOL DE CHAVES GEMINI ---');
  if (input.queueJobs && input.queueJobs.length > 0) {
    lines.push(`Total de jobs na fila persistente: ${input.queueJobs.length}`);
    for (const job of input.queueJobs.slice(0, 10)) {
      lines.push(
        `  - job=${job.id} | trace=${job.traceId} | status=${job.status} | engine=${job.engineMode} | ` +
          `ratios=${job.targetRatios.join(',')} | completed=${job.completedRatios.join(',') || 'none'}` +
          (job.errorMessage ? ` | erro="${sanitizeLogString(job.errorMessage, 180)}"` : '')
      );
    }
  } else {
    lines.push('Fila persistente vazia.');
  }

  if (input.poolSnapshot) {
    lines.push(
      `Pool de contas Gemini: strategy=${input.poolSnapshot.strategy} | ` +
        `disponiveis=${input.poolSnapshot.availableAccounts}/${input.poolSnapshot.totalAccounts}`
    );
    for (const acc of input.poolSnapshot.accounts) {
      lines.push(
        `  - ${acc.id} (${acc.label} / ${acc.envVar}): status=${acc.status} | ` +
          `ok=${acc.successCount} | falhas=${acc.failureCount} | cooldown=${acc.cooldownRemainingSec}s` +
          (acc.lastErrorSummary ? ` | ultimoErro="${sanitizeLogString(acc.lastErrorSummary, 160)}"` : '')
      );
    }
  }

  if (input.poolHealthReport) {
    lines.push(
      `Ultima verificacao pre-render do pool (${input.poolHealthReport.checkedAt}): ` +
        sanitizeLogString(input.poolHealthReport.reportText, 500)
    );
  }
  lines.push('');

  lines.push('--- 4. ERROS ATIVOS E DIAGNOSTICOS DO BACKEND ---');
  if (input.errorMessage) {
    lines.push(`Mensagem exibida na UI: ${sanitizeLogString(input.errorMessage, 500)}`);
  } else {
    lines.push('Nenhum erro ativo exibido na UI no momento.');
  }

  if (input.failoverTrail && input.failoverTrail.length > 0) {
    lines.push('Trilha de failover da ultima tentativa:');
    for (const step of input.failoverTrail) {
      lines.push(
        `  - ${step.accountLabel} (${step.accountId}): outcome=${step.outcome} ` +
          `status=${step.statusCode ?? '—'} reason="${sanitizeLogString(step.reason || '', 180)}"`
      );
    }
  }

  if (input.lastErrorDiagnostic) {
    lines.push('');
    lines.push('[Diagnostico Tecnico do Ultimo Erro]');
    lines.push(formatGeminiDiagnosticText(input.lastErrorDiagnostic));
  }

  if (input.backendRecentDiagnostics && input.backendRecentDiagnostics.length > 0) {
    lines.push('');
    lines.push(
      `[Ultimos Erros Registrados no Backend (${input.backendRecentDiagnostics.length})]`
    );
    for (const diag of input.backendRecentDiagnostics.slice(0, 10)) {
      lines.push('----------------------------------------');
      lines.push(formatGeminiDiagnosticText(diag));
    }
  }
  lines.push('');

  const workerLogs = input.capturedLogs.filter(
    (entry) =>
      entry.scope === 'local-render' ||
      entry.stage.startsWith('worker') ||
      entry.level === 'error' ||
      entry.level === 'warn'
  );

  lines.push(
    `--- 5. LOGS ESTRUTURADOS DE EXECUCAO E WEB WORKER (${input.capturedLogs.length} eventos; ${workerLogs.length} worker/render/erros) ---`
  );
  if (input.capturedLogs.length === 0) {
    lines.push('Nenhum evento capturado nesta sessao ainda.');
  } else {
    for (const entry of input.capturedLogs) {
      const safeMeta = sanitizeLogPayload(entry.meta);
      let serializedMeta = '{}';
      try {
        serializedMeta = JSON.stringify(safeMeta);
      } catch {
        serializedMeta = '[unserializable meta]';
      }
      lines.push(
        `[${entry.ts}] [${entry.level.toUpperCase()}] [${entry.scope}] [${entry.traceId}] ${entry.stage} ${serializedMeta}`
      );
    }
  }

  lines.push('');
  lines.push('================================================================================');
  lines.push('FIM DO RELATORIO TECNICO (CREDENCIAIS E BUFFERS BRUTOS OMITIDOS POR SEGURANCA)');
  lines.push('================================================================================');

  return lines.join('\n');
}

export function downloadDiagnosticTxtFile(
  content: string,
  filename: string = buildVideoDiagnosticFilename()
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const blob = new Blob(['\uFEFF' + content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
  return true;
}
