import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createVideoTraceId,
  sanitizeLogString,
  sanitizeLogPayload,
  classifyVideoTransportError,
  sanitizeStackTrace,
  buildGeminiBackendErrorDiagnostic,
  formatGeminiDiagnosticText,
  estimateRgbaBufferBytes,
  estimateDataUrlDecodedBytes,
  summarizeImageBuffers,
  logVideoStage,
  logFrameMemoryTransition,
} from './videoDebugLogger';

describe('videoDebugLogger', () => {
  it('generates unique prefixed trace IDs', () => {
    const a = createVideoTraceId('studio');
    const b = createVideoTraceId('studio');
    assert.ok(a.startsWith('studio-'));
    assert.notEqual(a, b);
  });

  it('redacts credentials and truncates base64 data URLs safely', () => {
    const scrubbedKey = sanitizeLogString('Request failed with AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz1234');
    assert.ok(!scrubbedKey.includes('AIzaSy'));
    assert.ok(scrubbedKey.includes('[REDACTED_API_KEY]'));

    const scrubbedDataUrl = sanitizeLogString('data:image/jpeg;base64,' + 'A'.repeat(2000));
    assert.ok(scrubbedDataUrl.includes('data:image/jpeg;base64,[base64 ~1500 bytes]'));

    const payload = sanitizeLogPayload({
      apiKey: 'AIzaSySecret1234567890',
      authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.abc.def',
      hasApiKey: true,
      keyLength: 39,
      envVar: 'GEMINI_API_KEY',
      rawBuffer: new Uint8Array([1, 2, 3, 4]),
    });

    assert.equal(payload.apiKey, '[REDACTED]');
    assert.equal(payload.authorization, '[REDACTED]');
    assert.equal(payload.hasApiKey, true);
    assert.equal(payload.keyLength, 39);
    assert.equal(payload.envVar, 'GEMINI_API_KEY');
    assert.equal(payload.rawBuffer, '[Binary 4 bytes]');
  });

  it('classifies timeout, permission, payload limit, and 404 errors accurately', () => {
    const timeoutErr = classifyVideoTransportError({ killed: true, signal: 'SIGTERM', message: 'Command failed' });
    assert.equal(timeoutErr.category, 'timeout');
    assert.equal(timeoutErr.isTimeout, true);
    assert.equal(timeoutErr.statusCode, 504);

    const abortErr = classifyVideoTransportError({ name: 'AbortError', message: 'The operation was aborted.' });
    assert.equal(abortErr.category, 'timeout');
    assert.equal(abortErr.isTimeout, true);

    const permErr = classifyVideoTransportError({ code: 'EACCES', message: 'EACCES: permission denied, open /tmp/x' });
    assert.equal(permErr.category, 'permission');
    assert.equal(permErr.isPermissionError, true);

    const apiPermErr = classifyVideoTransportError({ status: 403, message: 'PERMISSION_DENIED' });
    assert.equal(apiPermErr.category, 'permission');
    assert.equal(apiPermErr.statusCode, 403);

    const payloadErr = classifyVideoTransportError({ message: 'request entity too large' }, 413);
    assert.equal(payloadErr.category, 'payload_too_large');
    assert.equal(payloadErr.statusCode, 413);

    const notFoundErr = classifyVideoTransportError({ status: 404, message: 'Model not found' });
    assert.equal(notFoundErr.category, 'model_unavailable');
    assert.equal(notFoundErr.statusCode, 404);

    const unavailableErr = classifyVideoTransportError({ status: 503, message: 'This model is currently experiencing high demand' });
    assert.equal(unavailableErr.category, 'service_unavailable');
    assert.equal(unavailableErr.statusCode, 503);
  });

  it('builds sanitized backend Gemini error diagnostic with status code, response message, and stack trace', () => {
    const fakeErr = Object.assign(
      new Error('API call failed with key=AIzaSySuperSecretKeyValue123456: RESOURCE_EXHAUSTED'),
      {
        status: 429,
        code: 'RESOURCE_EXHAUSTED',
        details: {
          reason: 'RATE_LIMIT_EXCEEDED',
          apiKey: 'AIzaSySuperSecretKeyValue123456',
        },
        stack:
          'ApiError: failure AIzaSySuperSecretKeyValue123456\n    at generateVideo (server.ts:2441:28)\n    at processTicksAndRejections (node:internal/process/task_queues:95:5)',
      }
    );

    const diag = buildGeminiBackendErrorDiagnostic({
      err: fakeErr,
      traceId: 'srv-omni-abc',
      route: '/api/gemini/animate-video',
      model: 'gemini-omni-1.2-flash',
      accountId: 'acc-1',
      elapsedMs: 1420,
    });

    assert.equal(diag.traceId, 'srv-omni-abc');
    assert.equal(diag.route, '/api/gemini/animate-video');
    assert.equal(diag.model, 'gemini-omni-1.2-flash');
    assert.equal(diag.statusCode, 429);
    assert.equal(diag.category, 'quota');
    assert.ok(!diag.responseMessage.includes('AIzaSySuperSecretKeyValue123456'));
    assert.ok(!diag.stackTrace.includes('AIzaSySuperSecretKeyValue123456'));
    assert.ok(diag.stackTrace.includes('server.ts:2441:28'));
    assert.ok(diag.responseDetail?.includes('RATE_LIMIT_EXCEEDED'));
    assert.ok(!diag.responseDetail?.includes('AIzaSySuperSecretKeyValue123456'));

    const formatted = formatGeminiDiagnosticText(diag);
    assert.ok(formatted.includes('Status HTTP: 429 (quota)'));
    assert.ok(formatted.includes('Stack trace:'));

    assert.equal(sanitizeStackTrace(''), 'Stack trace indisponível.');
  });

  it('captures response.data, errorDetails, and fallback messages for non-video Gemini routes', () => {
    const apiErr = {
      name: 'ApiError',
      status: 403,
      response: {
        data: {
          error: {
            code: 403,
            status: 'PERMISSION_DENIED',
            message: 'Caller does not have permission with key AIzaSySecretToken999999',
          },
        },
      },
      errorDetails: [{ reason: 'API_KEY_SERVICE_BLOCKED', authorization: 'Bearer supersecret' }],
      stack: 'ApiError: Forbidden\n    at analyzeVehicleImage (server.ts:2100:19)',
    };

    const diag = buildGeminiBackendErrorDiagnostic({
      err: apiErr,
      traceId: 'srv-anl-xyz',
      route: '/api/gemini/analyze-vehicle-image',
      model: 'gemini-4-hydrogen',
      httpStatus: 403,
      elapsedMs: 312,
      fallbackMessage: 'Chave da API Gemini inválida ou sem permissão.',
    });

    assert.equal(diag.route, '/api/gemini/analyze-vehicle-image');
    assert.equal(diag.model, 'gemini-4-hydrogen');
    assert.equal(diag.statusCode, 403);
    assert.equal(diag.category, 'permission');
    assert.equal(diag.responseMessage, 'Chave da API Gemini inválida ou sem permissão.');
    assert.ok(diag.responseDetail?.includes('API_KEY_SERVICE_BLOCKED'));
    assert.ok(!diag.responseDetail?.includes('AIzaSySecretToken999999'));
    assert.ok(!diag.responseDetail?.includes('supersecret'));
    assert.ok(diag.stackTrace.includes('server.ts:2100:19'));

    const genImgDiag = buildGeminiBackendErrorDiagnostic({
      err: new Error('Model image output empty'),
      traceId: 'srv-img-123',
      route: '/api/gemini/generate-image',
      model: 'gemini-3.1-flash-lite-image',
      httpStatus: 500,
    });
    assert.equal(genImgDiag.route, '/api/gemini/generate-image');
    assert.equal(genImgDiag.model, 'gemini-3.1-flash-lite-image');
    assert.equal(genImgDiag.statusCode, 500);
    assert.ok(formatGeminiDiagnosticText(genImgDiag).includes('Rota: /api/gemini/generate-image'));
  });

  it('estimates RGBA and data URL buffer footprints accurately and logs DEBUG transitions via console.debug', () => {
    assert.equal(estimateRgbaBufferBytes(1920, 1080), 1920 * 1080 * 4);
    assert.equal(estimateRgbaBufferBytes(0, 100), 0);

    const jpegDataUrl = 'data:image/jpeg;base64,' + 'A'.repeat(400);
    const parsed = estimateDataUrlDecodedBytes(jpegDataUrl);
    assert.equal(parsed.mimeType, 'image/jpeg');
    assert.equal(parsed.approxPayloadBytes, 300);

    const before = summarizeImageBuffers('before-bake', [
      { label: 'sourceRGBA', width: 100, height: 50, bytesPerPixel: 4, format: 'RGBA8' },
      { label: 'releasedTmp', width: 96, height: 96, count: 0, format: 'released' },
    ]);
    assert.equal(before.totalBytes, 20_000);
    assert.equal(before.items[1].bytes, 0);

    const after = summarizeImageBuffers('after-bake', [
      { label: 'sourceRGBA', width: 100, height: 50, bytesPerPixel: 4, format: 'RGBA8' },
      { label: 'bakedRGBA', width: 200, height: 100, bytesPerPixel: 4, format: 'RGBA8' },
    ]);
    assert.equal(after.totalBytes, 100_000);

    const capturedDebugCalls: Array<{ prefix: string; payload: Record<string, unknown> }> = [];
    const origDebug = console.debug;
    console.debug = (prefix: string, payload: Record<string, unknown>) => {
      capturedDebugCalls.push({ prefix, payload });
    };

    try {
      logVideoStage('studio', 'trace-dbg', 'stage:raw-debug', { token: 'secret-val' }, 'debug');
      logFrameMemoryTransition({
        scope: 'local-render',
        traceId: 'trace-dbg',
        stage: 'compositor:test-bake',
        before,
        after,
        extra: { colorGrade: 'showroom' },
      });
    } finally {
      console.debug = origDebug;
    }

    assert.equal(capturedDebugCalls.length, 2);
    assert.equal(capturedDebugCalls[0].prefix, '[VideoPipeline][studio][trace-dbg] stage:raw-debug');
    assert.equal(capturedDebugCalls[0].payload.token, '[REDACTED]');

    assert.equal(
      capturedDebugCalls[1].prefix,
      '[VideoPipeline][local-render][trace-dbg] compositor:test-bake'
    );
    assert.equal(capturedDebugCalls[1].payload.memoryDeltaBytes, 80_000);
    assert.equal((capturedDebugCalls[1].payload.bufferBefore as any).totalBytes, 20_000);
    assert.equal((capturedDebugCalls[1].payload.bufferAfter as any).totalBytes, 100_000);
    assert.equal(capturedDebugCalls[1].payload.colorGrade, 'showroom');
  });
});
