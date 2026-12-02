import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isRetryableGeminiFailure,
  computeExponentialBackoffMs,
  executeWithGeminiExponentialRetry,
} from './geminiRetry';

describe('geminiRetry', () => {
  it('detects network, timeout, 429, and 503 errors as retryable while skipping 400/403/404', () => {
    assert.equal(isRetryableGeminiFailure({ httpStatus: 429 }), '429');
    assert.equal(isRetryableGeminiFailure({ httpStatus: 503 }), '503');
    assert.equal(isRetryableGeminiFailure({ httpStatus: 504 }), 'timeout');
    assert.equal(isRetryableGeminiFailure({ errorCategory: 'timeout' }), 'timeout');
    assert.equal(isRetryableGeminiFailure({ errorCategory: 'network' }), 'network');
    assert.equal(isRetryableGeminiFailure({ errorMessage: 'Failed to fetch' }), 'network');

    assert.equal(isRetryableGeminiFailure({ httpStatus: 404, errorMessage: 'NOT_FOUND' }), null);
    assert.equal(isRetryableGeminiFailure({ httpStatus: 403, errorMessage: 'PERMISSION_DENIED' }), null);
    assert.equal(isRetryableGeminiFailure({ httpStatus: 400, errorMessage: 'Bad request' }), null);
  });

  it('computes exponential backoff delays with bounded jitter', () => {
    const d1 = computeExponentialBackoffMs(1, 1500, 12000, 0.2, () => 0);
    const d2 = computeExponentialBackoffMs(2, 1500, 12000, 0.2, () => 0);
    const d2Max = computeExponentialBackoffMs(2, 1500, 12000, 0.2, () => 1);

    assert.equal(d1, 1500);
    assert.equal(d2, 3000);
    assert.equal(d2Max, 3600);
  });

  it('retries up to 3 attempts on 503/429/timeout/network and succeeds when a retry recovers', async () => {
    const delays: number[] = [];
    let callCount = 0;

    const outcome = await executeWithGeminiExponentialRetry({
      operationLabel: 'Diretor IA (gemini-4-hydrogen)',
      maxAttempts: 3,
      baseDelayMs: 100,
      jitterRatio: 0,
      sleepFn: async (ms) => {
        delays.push(ms);
      },
      runAttempt: async () => {
        callCount += 1;
        if (callCount === 1) return { ok: false, httpStatus: 503, error: 'High demand' };
        if (callCount === 2) return { ok: false, httpStatus: 429, error: 'Quota' };
        return { ok: true, model: 'gemini-4-hydrogen' };
      },
      isSuccess: (res) => res.ok,
      getFailureMeta: (res) => ({
        httpStatus: res.httpStatus,
        errorMessage: res.error,
      }),
    });

    assert.equal(callCount, 3);
    assert.deepEqual(delays, [100, 200]);
    assert.equal(outcome.result.ok, true);
    assert.equal(outcome.attempts, 3);
    assert.equal(outcome.retried, true);
    assert.equal(outcome.exhausted, false);
    assert.equal(outcome.specificError, null);
  });

  it('stops after 3 attempts and builds a specific error message when retries are exhausted', async () => {
    const scheduled: number[] = [];
    let callCount = 0;

    const outcome = await executeWithGeminiExponentialRetry({
      operationLabel: 'Vídeo IA (gemini-omni-1.2-flash)',
      maxAttempts: 3,
      baseDelayMs: 50,
      jitterRatio: 0,
      sleepFn: async (ms) => {
        scheduled.push(ms);
      },
      runAttempt: async () => {
        callCount += 1;
        return { ok: false, httpStatus: 503, error: 'Model overloaded' };
      },
      isSuccess: (res) => res.ok,
      getFailureMeta: (res) => ({
        httpStatus: res.httpStatus,
        errorMessage: res.error,
      }),
    });

    assert.equal(callCount, 3);
    assert.deepEqual(scheduled, [50, 100]);
    assert.equal(outcome.exhausted, true);
    assert.equal(outcome.retryReason, '503');
    assert.ok(outcome.specificError?.includes('503'));
    assert.ok(outcome.specificError?.includes('3 tentativas'));
  });

  it('does not retry non-retryable 404 model/key errors', async () => {
    let callCount = 0;

    const outcome = await executeWithGeminiExponentialRetry({
      operationLabel: 'Vídeo IA (gemini-omni-1.2-flash)',
      maxAttempts: 3,
      sleepFn: async () => {},
      runAttempt: async () => {
        callCount += 1;
        return { ok: false, httpStatus: 404, error: 'Modelo indisponível' };
      },
      isSuccess: (res) => res.ok,
      getFailureMeta: (res) => ({
        httpStatus: res.httpStatus,
        errorMessage: res.error,
      }),
    });

    assert.equal(callCount, 1);
    assert.equal(outcome.exhausted, false);
    assert.equal(outcome.retryReason, null);
    assert.equal(outcome.specificError, 'Modelo indisponível');
  });
});
