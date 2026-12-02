import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVideoDiagnosticFilename,
  buildVideoSupportDiagnosticTxt,
  downloadDiagnosticTxtFile,
} from './videoDiagnosticExport';
import {
  INITIAL_VIDEO_PERFORMANCE_SUMMARY,
  recordGeminiMetric,
  recordRenderMetric,
} from './videoPerformanceMetrics';
import {
  clearCapturedVideoLogs,
  getCapturedVideoLogs,
  logVideoStage,
} from './videoDebugLogger';

describe('videoDiagnosticExport', () => {
  beforeEach(() => {
    clearCapturedVideoLogs();
  });

  it('builds a properly formatted .txt filename with timestamp', () => {
    const dt = new Date(2026, 10, 26, 9, 5, 7); // 2026-11-26 09:05:07
    assert.equal(
      buildVideoDiagnosticFilename(dt),
      'diagnostico-video-studio-20261126-090507.txt'
    );
  });

  it('captures structured pipeline and Web Worker debug logs into memory ring buffer', () => {
    logVideoStage(
      'local-render',
      'trace-worker-1',
      'worker:frame-batch-complete',
      {
        frames: 30,
        renderMode: 'web-worker',
        apiKey: 'AIzaSyFakeKeyThatMustNotAppear123456',
      },
      'debug'
    );

    const captured = getCapturedVideoLogs();
    assert.equal(captured.length, 1);
    assert.equal(captured[0].scope, 'local-render');
    assert.equal(captured[0].level, 'debug');
    assert.equal(captured[0].stage, 'worker:frame-batch-complete');
    assert.equal(captured[0].meta.apiKey, '[REDACTED]');
  });

  it('generates comprehensive secret-safe .txt report with Web Worker metrics, Gemini errors, and logs', () => {
    logVideoStage(
      'local-render',
      'vid-test-01',
      'worker-client:render-complete',
      {
        renderMode: 'web-worker',
        fps: 29.7,
        samplePayload: 'data:image/jpeg;base64,AAAAABBBBBCCCCCDDDDDEEEEEFFFFF',
      },
      'debug'
    );

    let perf = recordRenderMetric(INITIAL_VIDEO_PERFORMANCE_SUMMARY, {
      renderDurationMs: 4200,
      finalizeDurationMs: 1350,
      effectiveFps: 29.7,
      renderMode: 'web-worker',
      workerTransferMode: 'shared-ring-buffer',
      resolutionLabel: '1080×1920',
    });

    perf = recordGeminiMetric(perf, {
      id: 'call-1',
      operation: 'diretor-ia',
      model: 'gemini-4-hydrogen',
      attempt: 1,
      latencyMs: 1850,
      httpStatus: 503,
      outcome: 'retry',
      timestamp: '09:04:55',
    });

    const txt = buildVideoSupportDiagnosticTxt({
      generatedAt: new Date('2026-11-26T12:00:00.000Z'),
      studioContext: {
        engineMode: 'local',
        aiVideoModel: 'gemini-4-hydrogen',
        resolution: '1080p',
        aiResolution: '4k',
        duration: '5s',
        formatMode: '9:16',
        localEngineId: 'parallax-3d',
        colorGrade: 'showroom',
        soundtrack: 'commercial-beat',
        webWorkerSupported: true,
        hasOffscreenCanvas: true,
        hasCreateImageBitmap: true,
        directOffscreenCanvasTransferSupported: true,
        sharedArrayBufferSupported: true,
        crossOriginIsolated: true,
        hardwareConcurrency: 8,
        userAgent: 'Mozilla/5.0 TestAgent Bearer secret-token-999',
      },
      performanceSummary: perf,
      capturedLogs: getCapturedVideoLogs(),
      errorMessage: 'Falha temporária na chave AIzaSySecretKeyLeak9876543210',
      lastErrorDiagnostic: {
        traceId: 'vid-test-01',
        route: '/api/video/direct-free',
        model: 'gemini-4-hydrogen',
        statusCode: 503,
        category: 'service_unavailable',
        errorName: 'GeminiBackendError',
        errorCode: 'UNAVAILABLE',
        responseMessage: 'Model overloaded for Bearer abcdef123456',
        stackTrace: 'Error: overloaded\n    at callGemini (server.ts:42:10)',
        accountId: 'acc-1',
        elapsedMs: 1850,
        timestamp: '2026-11-26T11:59:58.000Z',
      },
      failoverTrail: [
        {
          accountId: 'acc-1',
          accountLabel: 'Conta Principal',
          outcome: 'falha',
          statusCode: 429,
          reason: 'Quota exceeded for AIzaSySecretKeyLeak9876543210',
        },
      ],
      queueJobs: [
        {
          id: 'job-1',
          traceId: 'vid-test-01',
          status: 'failed',
          createdAt: 1795694340000,
          updatedAt: 1795694398000,
          attempts: 1,
          resumeCount: 0,
          label: 'Volvo FH 540',
          engineMode: 'local',
          aiVideoModel: 'gemini-4-hydrogen',
          formatMode: '9:16',
          resolution: '1080p',
          aiResolution: '4k',
          duration: '5s',
          targetRatios: ['9:16'],
          completedRatios: [],
          localEngineId: 'parallax-3d',
          colorGrade: 'showroom',
          soundtrack: 'commercial-beat',
          selectedPresetId: 'reels-dynamic',
          prompt: 'Showroom camera pass',
          preferredAccountId: 'auto',
          photoLabel: 'Foto Volvo',
          selectedListingUrl: '',
          photos: [],
          overlay: {
            enabled: true,
            style: 'cinema',
            badge: 'DESTAQUE',
            title: 'Volvo FH 540',
            priceText: 'R$ 750.000',
            subtitle: '2023',
            whatsapp: '(11) 99999-0000',
          },
          resultClipsMeta: [],
          errorMessage: 'Erro com AIzaSySecretKeyLeak9876543210',
        },
      ],
    });

    // Core sections & telemetry
    assert.match(txt, /1\. AMBIENTE E CONFIGURACAO DO ESTUDIO/);
    assert.match(txt, /Suporte Web Worker: SIM.*transferControlToOffscreen=ok/);
    assert.match(txt, /Buffer circular SharedArrayBuffer: DISPONIVEL/);
    assert.match(txt, /Modo de execucao do ultimo render: web-worker/);
    assert.match(txt, /Transferencia de frames Worker: shared-ring-buffer/);
    assert.match(txt, /Resolucao do ultimo render: 1080×1920/);
    assert.match(
      txt,
      /Total de renders locais: 1 \(via Web Worker: 1 \| Ring SAB: 1\) · OffscreenCanvas GPU: 0/
    );
    assert.match(txt, /FPS efetivo do ultimo render: 29\.7 fps/);
    assert.match(txt, /Finalizacao FFmpeg MP4: 1,35 s/);
    assert.match(txt, /Status HTTP: 503 \(service_unavailable\)/);
    assert.match(txt, /at callGemini \(server\.ts:42:10\)/);
    assert.match(txt, /worker-client:render-complete/);

    // Secret & raw base64 redaction
    assert.equal(txt.includes('AIzaSySecretKeyLeak9876543210'), false);
    assert.equal(txt.includes('secret-token-999'), false);
    assert.equal(txt.includes('abcdef123456'), false);
    assert.equal(txt.includes('AAAAABBBBBCCCCCDDDDDEEEEEFFFFF'), false);
    assert.match(txt, /\[REDACTED_API_KEY\]/);
    assert.match(txt, /Bearer \[REDACTED\]/);
  });

  it('returns false cleanly when downloadDiagnosticTxtFile is called without DOM', () => {
    assert.equal(downloadDiagnosticTxtFile('conteudo', 'teste.txt'), false);
  });
});
