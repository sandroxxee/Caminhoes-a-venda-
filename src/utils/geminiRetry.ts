export type GeminiRetryReason = 'network' | 'timeout' | '429' | '503';

export const GEMINI_MAX_RETRY_ATTEMPTS = 3;
export const GEMINI_RETRY_BASE_DELAY_MS = 1500;
export const GEMINI_RETRY_MAX_DELAY_MS = 12_000;

export interface GeminiFailureDescriptor {
  httpStatus?: number;
  errorCategory?: string;
  errorMessage?: string;
}

export interface GeminiRetryScheduleInfo {
  attempt: number;
  nextAttempt: number;
  maxAttempts: number;
  delayMs: number;
  reason: GeminiRetryReason;
  httpStatus?: number;
  errorMessage?: string;
}

export interface GeminiRetryExecutionResult<T> {
  result: T;
  attempts: number;
  retried: boolean;
  retryReason: GeminiRetryReason | null;
  exhausted: boolean;
  specificError: string | null;
}

/**
 * Determines if a Gemini API failure should trigger exponential retry:
 * - Network connection errors
 * - Request/gateway timeouts (AbortError, TimeoutError, HTTP 408/504)
 * - Rate limit / quota exhaustion (HTTP 429)
 * - Transient service overload / unavailability (HTTP 503)
 *
 * Non-transient client/permission errors (400, 401, 403, 404, 413) return null.
 */
export function isRetryableGeminiFailure(
  failure: GeminiFailureDescriptor
): GeminiRetryReason | null {
  const status = failure.httpStatus;
  const cat = (failure.errorCategory || '').toLowerCase();
  const msg = (failure.errorMessage || '').toLowerCase();

  if (status === 400 || status === 401 || status === 403 || status === 404 || status === 413) {
    return null;
  }

  if (
    status === 408 ||
    status === 504 ||
    cat === 'timeout' ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('tempo limite') ||
    msg.includes('aborted')
  ) {
    return 'timeout';
  }

  if (
    status === 429 ||
    cat === 'quota' ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('cota atingido') ||
    msg.includes('quota')
  ) {
    return '429';
  }

  if (
    status === 503 ||
    cat === 'service_unavailable' ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('alta demanda')
  ) {
    return '503';
  }

  if (
    cat === 'network' ||
    msg.includes('erro de conexão') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('socket hang up')
  ) {
    return 'network';
  }

  return null;
}

/**
 * Computes exponential backoff delay with bounded jitter:
 * attempt=1 -> ~1.5s, attempt=2 -> ~3.0s, etc.
 */
export function computeExponentialBackoffMs(
  failedAttempt: number,
  baseDelayMs = GEMINI_RETRY_BASE_DELAY_MS,
  maxDelayMs = GEMINI_RETRY_MAX_DELAY_MS,
  jitterRatio = 0.2,
  randomFn: () => number = Math.random
): number {
  const safeAttempt = Math.max(1, Math.floor(failedAttempt));
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, safeAttempt - 1));
  const clampedRandom = Math.max(0, Math.min(1, randomFn()));
  const jitter = exp * jitterRatio * clampedRandom;
  return Math.round(Math.min(maxDelayMs, exp + jitter));
}

export function getRetryReasonShortLabel(reason: GeminiRetryReason): string {
  switch (reason) {
    case 'timeout':
      return 'tempo limite excedido';
    case 'network':
      return 'falha de rede';
    case '429':
      return 'limite de requisições (429)';
    case '503':
      return 'alta demanda no servidor (503)';
  }
}

/**
 * Formats a specific, actionable Portuguese error message after retries are exhausted
 * or a non-retryable failure occurs.
 */
export function formatSpecificGeminiErrorMessage(params: {
  reason: GeminiRetryReason | null;
  httpStatus?: number;
  rawError?: string;
  attempts: number;
  operationLabel: string;
}): string {
  const raw = (params.rawError || '').trim();
  const attemptsNote =
    params.attempts > 1 ? ` após ${params.attempts} tentativas` : '';

  switch (params.reason) {
    case 'timeout':
      return `Tempo limite excedido (timeout) ao chamar ${params.operationLabel}${attemptsNote}. O servidor ou modelo demorou além do esperado — tente uma duração menor (5s) ou foto mais leve.`;
    case 'network':
      return `Erro de rede ao comunicar com o servidor em ${params.operationLabel}${attemptsNote}. Verifique sua conexão com a internet e tente novamente.`;
    case '429':
      return `Limite de cota/requisições atingido (HTTP 429) no Gemini em ${params.operationLabel}${attemptsNote}. Aguarde alguns instantes ou verifique o plano/faturamento da chave em Settings > Secrets.`;
    case '503':
      return `Serviço Gemini temporariamente indisponível ou com alta demanda (HTTP 503) em ${params.operationLabel}${attemptsNote}. Tente novamente em alguns segundos.`;
    default:
      if (raw) return raw;
      if (params.httpStatus) {
        return `Falha HTTP ${params.httpStatus} em ${params.operationLabel}.`;
      }
      return `Não foi possível concluir ${params.operationLabel}.`;
  }
}

export async function executeWithGeminiExponentialRetry<T>(options: {
  operationLabel: string;
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  randomFn?: () => number;
  sleepFn?: (ms: number) => Promise<void>;
  signal?: AbortSignal;
  runAttempt: (attempt: number) => Promise<T>;
  isSuccess: (result: T) => boolean;
  getFailureMeta: (result: T) => GeminiFailureDescriptor;
  onRetryScheduled?: (info: GeminiRetryScheduleInfo) => void;
}): Promise<GeminiRetryExecutionResult<T>> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? GEMINI_MAX_RETRY_ATTEMPTS);
  const throwIfAborted = () => {
    if (options.signal?.aborted) {
      const abortErr = new Error('Operação cancelada.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
  };
  const defaultSleep = (ms: number) =>
    new Promise<void>((resolve, reject) => {
      if (options.signal?.aborted) {
        const abortErr = new Error('Operação cancelada.');
        abortErr.name = 'AbortError';
        reject(abortErr);
        return;
      }
      const onAbort = () => {
        clearTimeout(timer);
        const abortErr = new Error('Operação cancelada.');
        abortErr.name = 'AbortError';
        reject(abortErr);
      };
      const timer = setTimeout(() => {
        options.signal?.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      options.signal?.addEventListener('abort', onAbort, { once: true });
    });
  const sleepFn = options.sleepFn ?? defaultSleep;

  let lastResult!: T;
  let lastReason: GeminiRetryReason | null = null;
  let attempts = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    throwIfAborted();
    attempts = attempt;
    let result: T;
    try {
      result = await options.runAttempt(attempt);
    } catch (thrownErr: any) {
      throwIfAborted();
      const msg = thrownErr?.message || String(thrownErr || 'Erro inesperado');
      const reason = isRetryableGeminiFailure({
        httpStatus: Number(thrownErr?.status || thrownErr?.statusCode) || undefined,
        errorCategory: thrownErr?.name === 'AbortError' ? 'timeout' : 'network',
        errorMessage: msg,
      });
      lastReason = reason;
      if (reason && attempt < maxAttempts) {
        const delayMs = computeExponentialBackoffMs(
          attempt,
          options.baseDelayMs ?? GEMINI_RETRY_BASE_DELAY_MS,
          options.maxDelayMs ?? GEMINI_RETRY_MAX_DELAY_MS,
          options.jitterRatio ?? 0.2,
          options.randomFn
        );
        options.onRetryScheduled?.({
          attempt,
          nextAttempt: attempt + 1,
          maxAttempts,
          delayMs,
          reason,
          errorMessage: msg,
        });
        await sleepFn(delayMs);
        continue;
      }
      throw Object.assign(
        new Error(
          formatSpecificGeminiErrorMessage({
            reason,
            rawError: msg,
            attempts,
            operationLabel: options.operationLabel,
          })
        ),
        { cause: thrownErr }
      );
    }

    lastResult = result;
    if (options.isSuccess(result)) {
      return {
        result,
        attempts,
        retried: attempts > 1,
        retryReason: null,
        exhausted: false,
        specificError: null,
      };
    }

    const meta = options.getFailureMeta(result);
    const reason = isRetryableGeminiFailure(meta);
    lastReason = reason;

    if (reason && attempt < maxAttempts) {
      const delayMs = computeExponentialBackoffMs(
        attempt,
        options.baseDelayMs ?? GEMINI_RETRY_BASE_DELAY_MS,
        options.maxDelayMs ?? GEMINI_RETRY_MAX_DELAY_MS,
        options.jitterRatio ?? 0.2,
        options.randomFn
      );
      options.onRetryScheduled?.({
        attempt,
        nextAttempt: attempt + 1,
        maxAttempts,
        delayMs,
        reason,
        httpStatus: meta.httpStatus,
        errorMessage: meta.errorMessage,
      });
      await sleepFn(delayMs);
      continue;
    }

    const specificError = formatSpecificGeminiErrorMessage({
      reason,
      httpStatus: meta.httpStatus,
      rawError: meta.errorMessage,
      attempts,
      operationLabel: options.operationLabel,
    });

    return {
      result,
      attempts,
      retried: attempts > 1,
      retryReason: reason,
      exhausted: Boolean(reason && attempt >= maxAttempts),
      specificError,
    };
  }

  const finalMeta = options.getFailureMeta(lastResult);
  return {
    result: lastResult,
    attempts,
    retried: attempts > 1,
    retryReason: lastReason,
    exhausted: Boolean(lastReason),
    specificError: formatSpecificGeminiErrorMessage({
      reason: lastReason,
      httpStatus: finalMeta.httpStatus,
      rawError: finalMeta.errorMessage,
      attempts,
      operationLabel: options.operationLabel,
    }),
  };
}
