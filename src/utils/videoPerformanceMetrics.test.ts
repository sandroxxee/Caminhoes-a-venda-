import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_VIDEO_PERFORMANCE_SUMMARY,
  recordGeminiMetric,
  recordRenderMetric,
  recordExecutionAudit,
  diagnoseExecutionBottleneck,
  formatBottleneckLabel,
  computeGeminiLatencyByApi,
  formatLatencyLabel,
  classifyGeminiLatencyStatus,
  inferVideoPipelinePhase,
} from './videoPerformanceMetrics';

describe('videoPerformanceMetrics', () => {
  it('aggregates Gemini API response latency metrics across calls', () => {
    let summary = INITIAL_VIDEO_PERFORMANCE_SUMMARY;

    summary = recordGeminiMetric(summary, {
      id: 'm1',
      operation: 'diretor-ia',
      model: 'gemini-4-hydrogen',
      attempt: 1,
      latencyMs: 1200,
      httpStatus: 503,
      outcome: 'retry',
      timestamp: '10:00:01',
    });

    summary = recordGeminiMetric(summary, {
      id: 'm2',
      operation: 'diretor-ia',
      model: 'gemini-4-hydrogen',
      attempt: 2,
      latencyMs: 2400,
      httpStatus: 200,
      outcome: 'sucesso',
      timestamp: '10:00:05',
    });

    assert.equal(summary.totalGeminiCalls, 2);
    assert.equal(summary.successfulGeminiCalls, 1);
    assert.equal(summary.lastGeminiLatencyMs, 2400);
    assert.equal(summary.minGeminiLatencyMs, 1200);
    assert.equal(summary.maxGeminiLatencyMs, 2400);
    assert.equal(summary.avgGeminiLatencyMs, 1800);
    assert.equal(summary.lastModel, 'gemini-4-hydrogen');
    assert.equal(summary.recentCalls.length, 2);
    assert.equal(summary.recentCalls[0].id, 'm2');
  });

  it('records render, Web Worker mode, transfer mode, resolution, and FFmpeg finalization timings cleanly', () => {
    let summary = recordRenderMetric(INITIAL_VIDEO_PERFORMANCE_SUMMARY, {
      renderDurationMs: 5320,
      finalizeDurationMs: 1840,
      effectiveFps: 29.84,
      renderMode: 'web-worker',
      workerTransferMode: 'shared-ring-buffer',
      resolutionLabel: '3840×2160',
    });

    assert.equal(summary.lastRenderDurationMs, 5320);
    assert.equal(summary.lastFinalizeDurationMs, 1840);
    assert.equal(summary.lastEffectiveFps, 29.8);
    assert.equal(summary.lastRenderMode, 'web-worker');
    assert.equal(summary.lastWorkerTransferMode, 'shared-ring-buffer');
    assert.equal(summary.lastRenderResolution, '3840×2160');
    assert.equal(summary.totalLocalRenders, 1);
    assert.equal(summary.webWorkerRenders, 1);
    assert.equal(summary.sharedRingBufferRenders, 1);

    summary = recordRenderMetric(summary, {
      renderDurationMs: 6100,
      finalizeDurationMs: null,
      effectiveFps: 24.4,
      renderMode: 'main-thread',
      workerTransferMode: 'main-thread',
      resolutionLabel: '720×1280',
    });

    assert.equal(summary.lastRenderMode, 'main-thread');
    assert.equal(summary.lastWorkerTransferMode, 'main-thread');
    assert.equal(summary.lastRenderResolution, '720×1280');
    assert.equal(summary.totalLocalRenders, 2);
    assert.equal(summary.webWorkerRenders, 1);
    assert.equal(summary.sharedRingBufferRenders, 1);
    assert.equal(summary.offscreenCanvasRenders, 0);

    summary = recordRenderMetric(summary, {
      renderDurationMs: 4120,
      finalizeDurationMs: 1450,
      effectiveFps: 30,
      renderMode: 'web-worker',
      workerTransferMode: 'offscreen-canvas',
      resolutionLabel: '3840×2160',
    });

    assert.equal(summary.lastRenderMode, 'web-worker');
    assert.equal(summary.lastWorkerTransferMode, 'offscreen-canvas');
    assert.equal(summary.totalLocalRenders, 3);
    assert.equal(summary.webWorkerRenders, 2);
    assert.equal(summary.sharedRingBufferRenders, 1);
    assert.equal(summary.offscreenCanvasRenders, 1);
  });

  it('formats latency labels, classifies speeds, and infers processing phases', () => {
    assert.equal(formatLatencyLabel(null), '—');
    assert.equal(formatLatencyLabel(640), '640 ms');
    assert.equal(formatLatencyLabel(2450), '2,45 s');

    assert.equal(classifyGeminiLatencyStatus(null).tone, 'idle');
    assert.equal(classifyGeminiLatencyStatus(900).tone, 'fast');
    assert.equal(classifyGeminiLatencyStatus(4000).tone, 'normal');
    assert.equal(classifyGeminiLatencyStatus(11000).tone, 'slow');

    assert.equal(inferVideoPipelinePhase('Consultando Diretor IA (gemini-4-hydrogen)...'), 'gemini-api');
    assert.equal(inferVideoPipelinePhase('Otimizando camada de efeitos e reflexos...'), 'effects-layer');
    assert.equal(inferVideoPipelinePhase('Calculando mapa de profundidade 3D...'), 'depth-3d');
    assert.equal(inferVideoPipelinePhase('Processando frame 12/150...'), 'frame-render');
    assert.equal(inferVideoPipelinePhase('Finalizando MP4 (H.264 + AAC)...'), 'mp4-finalize');
  });

  it('diagnoses network vs frame processing bottlenecks accurately across stages', () => {
    const geminiBottleneck = diagnoseExecutionBottleneck({
      totalDurationMs: 12000,
      geminiLatencyMs: 8500,
      frameLoopMs: 2500,
      finalizeMs: 1000,
      effectiveFps: 29.5,
      renderMode: 'web-worker',
    });
    assert.equal(geminiBottleneck.bottleneck, 'network-gemini-api');
    assert.equal(formatBottleneckLabel(geminiBottleneck.bottleneck), 'Gargalo: Rede / API Gemini');

    const mp4Bottleneck = diagnoseExecutionBottleneck({
      totalDurationMs: 9000,
      geminiLatencyMs: 0,
      frameLoopMs: 3000,
      finalizeMs: 5600,
      effectiveFps: 29.0,
      renderMode: 'web-worker',
    });
    assert.equal(mp4Bottleneck.bottleneck, 'network-mp4-upload');

    const depthBottleneck = diagnoseExecutionBottleneck({
      totalDurationMs: 9500,
      depthMapMs: 4200,
      frameLoopMs: 3800,
      finalizeMs: 1200,
      effectiveFps: 28.0,
      renderMode: 'web-worker',
    });
    assert.equal(depthBottleneck.bottleneck, 'depth-3d-cpu');

    const frameBottleneck = diagnoseExecutionBottleneck({
      totalDurationMs: 14000,
      depthMapMs: 400,
      frameLoopMs: 11800,
      finalizeMs: 1400,
      effectiveFps: 12.4,
      renderMode: 'main-thread',
    });
    assert.equal(frameBottleneck.bottleneck, 'frame-processing-cpu');

    const balanced = diagnoseExecutionBottleneck({
      totalDurationMs: 6500,
      geminiLatencyMs: 1400,
      depthMapMs: 500,
      frameLoopMs: 3400,
      finalizeMs: 1100,
      effectiveFps: 29.8,
      renderMode: 'web-worker',
    });
    assert.equal(balanced.bottleneck, 'balanced');
  });

  it('groups Gemini API latencies by endpoint/model and records execution audit history', () => {
    let summary = INITIAL_VIDEO_PERFORMANCE_SUMMARY;

    summary = recordGeminiMetric(summary, {
      id: 'c1',
      operation: 'diretor-ia',
      model: 'gemini-4-hydrogen',
      attempt: 1,
      latencyMs: 900,
      httpStatus: 200,
      outcome: 'sucesso',
      timestamp: '10:01:00',
    });
    summary = recordGeminiMetric(summary, {
      id: 'c2',
      operation: 'gemini-omni',
      model: 'gemini-omni-1.2-flash',
      attempt: 1,
      latencyMs: 9200,
      httpStatus: 200,
      outcome: 'sucesso',
      timestamp: '10:01:20',
    });
    summary = recordGeminiMetric(summary, {
      id: 'c3',
      operation: 'pool-check',
      model: 'gemini-4-hydrogen',
      endpointPath: '/api/gemini/video-director-plan',
      attempt: 1,
      latencyMs: 420,
      httpStatus: 200,
      outcome: 'sucesso',
      timestamp: '10:01:25',
    });

    const breakdown = computeGeminiLatencyByApi(summary.recentCalls);
    assert.equal(breakdown.length, 3);
    // Slowest first
    assert.equal(breakdown[0].model, 'gemini-omni-1.2-flash');
    assert.equal(breakdown[0].avgMs, 9200);
    assert.equal(breakdown[2].endpointPath, '/api/gemini/video-director-plan');

    summary = recordExecutionAudit(summary, {
      id: 'exec-1',
      traceId: 'trace-1',
      timestamp: '10:02:00',
      label: 'Volvo FH 540',
      engineMode: 'gemini',
      modelOrEngine: 'gemini-4-hydrogen',
      resolutionLabel: '3840×2160',
      status: 'sucesso',
      totalDurationMs: 11500,
      geminiLatencyMs: 6800,
      geminiCallsCount: 1,
      imagesLoadMs: 250,
      depthMapMs: 650,
      frameLoopMs: 2800,
      finalizeMs: 1000,
      totalFrames: 150,
      avgFrameMs: 18.7,
      effectiveFps: 29.4,
      renderMode: 'web-worker',
      workerTransferMode: 'shared-ring-buffer',
    });

    assert.equal(summary.recentExecutions.length, 1);
    assert.equal(summary.recentExecutions[0].bottleneck, 'network-gemini-api');
    assert.equal(summary.recentExecutions[0].effectiveFps, 29.4);
  });
});
