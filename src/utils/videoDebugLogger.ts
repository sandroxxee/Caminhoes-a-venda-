export type VideoLogScope =
  | 'studio'
  | 'gemini-client'
  | 'local-render'
  | 'fb-export'
  | 'server-gemini'
  | 'server-ffmpeg';

export type VideoLogLevel = 'debug' | 'info' | 'warn' | 'error';

export type BufferErrorCategory =
  | 'timeout'
  | 'permission'
  | 'payload_too_large'
  | 'model_unavailable'
  | 'service_unavailable'
  | 'quota'
  | 'network'
  | 'ffmpeg'
  | 'unknown';

export interface ClassifiedVideoTransportError {
  category: BufferErrorCategory;
  statusCode?: number;
  code?: string;
  isTimeout: boolean;
  isPermissionError: boolean;
  detail: string;
}

const SENSITIVE_KEY_PATTERN = /(api[_-]?key|token|secret|password|authorization|credential)/i;
const SAFE_METADATA_KEYS = new Set([
  'hasApiKey',
  'keyLength',
  'keyEnvVar',
  'envVar',
  'totalAccounts',
  'availableAccounts',
]);

/**
 * Generates a short correlation ID shared between frontend console logs
 * and backend Express logs via the X-Video-Trace-Id HTTP header.
 */
export function createVideoTraceId(prefix = 'vid'): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${ts}-${rand}`;
}

/**
 * Scrubs any accidental credential substrings or huge base64 data URLs from log strings.
 */
export function sanitizeLogString(value: string, maxLength = 320): string {
  if (!value) return '';
  if (value.startsWith('data:') && value.includes(';base64,')) {
    const commaIdx = value.indexOf(',');
    const header = value.slice(0, commaIdx);
    const b64Len = Math.max(0, value.length - commaIdx - 1);
    const approxBytes = Math.floor((b64Len * 3) / 4);
    return `${header},[base64 ~${approxBytes} bytes]`;
  }

  const scrubbed = value
    .replace(/AIza[0-9A-Za-z_-]{12,}/g, '[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:key|api_key|token)=)[^&\s]+/gi, '$1[REDACTED]');

  if (scrubbed.length <= maxLength) return scrubbed;
  return `${scrubbed.slice(0, maxLength)}... [truncated ${scrubbed.length} chars]`;
}

/**
 * Recursively sanitizes structured log metadata so secrets and raw media buffers
 * are never printed to browser or server logs.
 */
export function sanitizeLogPayload(
  meta: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!meta) return {};
  const out: Record<string, unknown> = {};

  for (const [key, val] of Object.entries(meta)) {
    if (!SAFE_METADATA_KEYS.has(key) && SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = '[REDACTED]';
      continue;
    }

    if (typeof val === 'string') {
      out[key] = sanitizeLogString(val);
    } else if (
      val instanceof Uint8Array ||
      (typeof Buffer !== 'undefined' && Buffer.isBuffer(val))
    ) {
      out[key] = `[Binary ${val.byteLength} bytes]`;
    } else if (Array.isArray(val)) {
      out[key] = val.slice(0, 12).map((item) => {
        if (typeof item === 'string') return sanitizeLogString(item, 160);
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          return sanitizeLogPayload(item as Record<string, unknown>);
        }
        return item;
      });
    } else if (val && typeof val === 'object') {
      out[key] = sanitizeLogPayload(val as Record<string, unknown>);
    } else {
      out[key] = val;
    }
  }

  return out;
}

/**
 * Classifies browser/server errors during Gemini or video buffer upload/transcoding
 * so timeout, permission, payload limit, and codec failures are immediately obvious in logs.
 */
export function classifyVideoTransportError(
  err: unknown,
  httpStatus?: number
): ClassifiedVideoTransportError {
  const e = (err && typeof err === 'object' ? err : {}) as Record<string, any>;
  const name = typeof e.name === 'string' ? e.name : '';
  const code = typeof e.code === 'string' ? e.code : typeof e.errno === 'string' ? e.errno : undefined;
  const signal = typeof e.signal === 'string' ? e.signal : undefined;
  const killed = Boolean(e.killed);
  const rawMessage =
    typeof err === 'string'
      ? err
      : typeof e.message === 'string'
        ? e.message
        : '';
  const stderr = typeof e.stderr === 'string' ? e.stderr : '';
  const statusFromErr = Number(e.status || e.statusCode || httpStatus || 0);
  const statusCode = statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : undefined;
  const combined = `${name} ${code || ''} ${signal || ''} ${rawMessage} ${stderr}`.toLowerCase();

  const isTimeout =
    killed ||
    signal === 'SIGTERM' ||
    signal === 'SIGKILL' ||
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    code === 'ETIMEDOUT' ||
    code === 'UND_ERR_HEADERS_TIMEOUT' ||
    code === 'UND_ERR_BODY_TIMEOUT' ||
    statusCode === 504 ||
    statusCode === 408 ||
    combined.includes('timeout') ||
    combined.includes('timed out') ||
    combined.includes('aborted');

  if (isTimeout) {
    return {
      category: 'timeout',
      statusCode: statusCode || 504,
      code: code || signal || name || 'TIMEOUT',
      isTimeout: true,
      isPermissionError: false,
      detail: sanitizeLogString(rawMessage || stderr || 'Tempo limite excedido na operação de vídeo.'),
    };
  }

  const isPermissionError =
    statusCode === 401 ||
    statusCode === 403 ||
    code === 'EACCES' ||
    code === 'EPERM' ||
    combined.includes('permission_denied') ||
    combined.includes('api_key_invalid') ||
    combined.includes('permission denied') ||
    combined.includes('notallowederror');

  if (isPermissionError) {
    return {
      category: 'permission',
      statusCode: statusCode || 403,
      code: code || 'PERMISSION_DENIED',
      isTimeout: false,
      isPermissionError: true,
      detail: sanitizeLogString(rawMessage || stderr || 'Erro de permissão ou autorização.'),
    };
  }

  if (statusCode === 413 || combined.includes('entity too large') || combined.includes('payload too large')) {
    return {
      category: 'payload_too_large',
      statusCode: 413,
      code: code || 'PAYLOAD_TOO_LARGE',
      isTimeout: false,
      isPermissionError: false,
      detail: sanitizeLogString(rawMessage || 'Buffer de vídeo excedeu o limite máximo aceito pelo servidor.'),
    };
  }

  if (statusCode === 404 || combined.includes('not_found')) {
    return {
      category: 'model_unavailable',
      statusCode: 404,
      code: code || 'NOT_FOUND',
      isTimeout: false,
      isPermissionError: false,
      detail: sanitizeLogString(rawMessage || 'Modelo ou rota indisponível (404).'),
    };
  }

  if (statusCode === 429 || combined.includes('resource_exhausted') || combined.includes('quota')) {
    return {
      category: 'quota',
      statusCode: 429,
      code: code || 'RESOURCE_EXHAUSTED',
      isTimeout: false,
      isPermissionError: false,
      detail: sanitizeLogString(rawMessage || 'Cota ou limite de taxa atingido (429).'),
    };
  }

  if (
    statusCode === 503 ||
    combined.includes('unavailable') ||
    combined.includes('high demand') ||
    combined.includes('overloaded')
  ) {
    return {
      category: 'service_unavailable',
      statusCode: statusCode || 503,
      code: code || 'UNAVAILABLE',
      isTimeout: false,
      isPermissionError: false,
      detail: sanitizeLogString(rawMessage || 'Serviço temporariamente indisponível ou em alta demanda (503).'),
    };
  }

  if (combined.includes('ffmpeg') || combined.includes('libx264') || combined.includes('moov atom')) {
    return {
      category: 'ffmpeg',
      statusCode: statusCode || 500,
      code: code || 'FFMPEG_ERROR',
      isTimeout: false,
      isPermissionError: false,
      detail: sanitizeLogString(stderr || rawMessage || 'Falha de processamento no FFmpeg.'),
    };
  }

  if (
    name === 'TypeError' &&
    (combined.includes('failed to fetch') || combined.includes('networkerror') || combined.includes('load failed'))
  ) {
    return {
      category: 'network',
      statusCode,
      code: 'NETWORK_ERROR',
      isTimeout: false,
      isPermissionError: false,
      detail: sanitizeLogString(rawMessage || 'Falha de conexão ao enviar buffer de vídeo.'),
    };
  }

  return {
    category: 'unknown',
    statusCode,
    code: code || name || undefined,
    isTimeout: false,
    isPermissionError: false,
    detail: sanitizeLogString(rawMessage || stderr || 'Erro desconhecido no pipeline de vídeo.'),
  };
}

export interface CapturedVideoLogEntry {
  ts: string;
  level: VideoLogLevel;
  scope: VideoLogScope;
  traceId: string;
  stage: string;
  meta: Record<string, unknown>;
}

const MAX_CAPTURED_VIDEO_LOGS = 200;
const capturedVideoLogs: CapturedVideoLogEntry[] = [];

export function getCapturedVideoLogs(): CapturedVideoLogEntry[] {
  return [...capturedVideoLogs];
}

export function clearCapturedVideoLogs(): void {
  capturedVideoLogs.length = 0;
}

/**
 * Emits a structured, timestamped, secret-safe diagnostic log for the video pipeline.
 */
export function logVideoStage(
  scope: VideoLogScope,
  traceId: string,
  stage: string,
  meta?: Record<string, unknown>,
  level: VideoLogLevel = 'info'
): void {
  const ts = new Date().toISOString();
  const prefix = `[VideoPipeline][${scope}][${traceId}] ${stage}`;
  const sanitizedMeta = sanitizeLogPayload(meta);
  const payload = {
    ts,
    ...sanitizedMeta,
  };

  capturedVideoLogs.push({
    ts,
    level,
    scope,
    traceId,
    stage,
    meta: sanitizedMeta,
  });
  if (capturedVideoLogs.length > MAX_CAPTURED_VIDEO_LOGS) {
    capturedVideoLogs.splice(0, capturedVideoLogs.length - MAX_CAPTURED_VIDEO_LOGS);
  }

  if (level === 'error') {
    console.error(prefix, payload);
  } else if (level === 'warn') {
    console.warn(prefix, payload);
  } else if (level === 'debug') {
    console.debug(prefix, payload);
  } else {
    console.info(prefix, payload);
  }
}

export interface ImageBufferDescriptor {
  label: string;
  width?: number;
  height?: number;
  bytesPerPixel?: number;
  byteLength?: number;
  count?: number;
  format?: string;
}

export interface ImageBufferSnapshotItem {
  label: string;
  dims?: string;
  format?: string;
  count: number;
  bytes: number;
}

export interface ImageBufferStateSnapshot {
  label: string;
  totalBytes: number;
  totalMB: number;
  items: ImageBufferSnapshotItem[];
}

export interface JsHeapSnapshot {
  usedJSHeapMB: number;
  totalJSHeapMB: number;
  jsHeapLimitMB: number;
}

export function estimateRgbaBufferBytes(
  width: number,
  height: number,
  bytesPerPixel = 4
): number {
  const w = Math.max(0, Math.round(Number.isFinite(width) ? width : 0));
  const h = Math.max(0, Math.round(Number.isFinite(height) ? height : 0));
  const bpp = Math.max(1, Math.round(Number.isFinite(bytesPerPixel) ? bytesPerPixel : 4));
  return w * h * bpp;
}

export function estimateDataUrlDecodedBytes(dataUrl: string): {
  encodedChars: number;
  approxPayloadBytes: number;
  mimeType: string | null;
} {
  if (!dataUrl || typeof dataUrl !== 'string') {
    return { encodedChars: 0, approxPayloadBytes: 0, mimeType: null };
  }
  const encodedChars = dataUrl.length;
  if (!dataUrl.startsWith('data:')) {
    return { encodedChars, approxPayloadBytes: encodedChars, mimeType: null };
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return { encodedChars, approxPayloadBytes: 0, mimeType: null };
  }
  const header = dataUrl.slice(5, commaIdx);
  const semiIdx = header.indexOf(';');
  const mimeType = semiIdx >= 0 ? header.slice(0, semiIdx) || null : header || null;
  const payloadLen = Math.max(0, encodedChars - commaIdx - 1);
  const approxPayloadBytes = header.includes('base64')
    ? Math.floor((payloadLen * 3) / 4)
    : payloadLen;
  return { encodedChars, approxPayloadBytes, mimeType };
}

export function getJsHeapSnapshotMb(): JsHeapSnapshot | null {
  try {
    const perf =
      typeof performance !== 'undefined'
        ? (performance as unknown as {
            memory?: {
              usedJSHeapSize?: number;
              totalJSHeapSize?: number;
              jsHeapSizeLimit?: number;
            };
          })
        : null;
    const mem = perf?.memory;
    if (!mem || typeof mem.usedJSHeapSize !== 'number') return null;
    const toMb = (bytes: number | undefined) =>
      Number(((bytes || 0) / (1024 * 1024)).toFixed(2));
    return {
      usedJSHeapMB: toMb(mem.usedJSHeapSize),
      totalJSHeapMB: toMb(mem.totalJSHeapSize),
      jsHeapLimitMB: toMb(mem.jsHeapSizeLimit),
    };
  } catch {
    return null;
  }
}

export function summarizeImageBuffers(
  label: string,
  descriptors: ReadonlyArray<ImageBufferDescriptor>
): ImageBufferStateSnapshot {
  let totalBytes = 0;
  const items: ImageBufferSnapshotItem[] = [];

  for (const desc of descriptors) {
    const count = Math.max(0, Math.round(desc.count ?? 1));
    const singleBytes =
      typeof desc.byteLength === 'number' && Number.isFinite(desc.byteLength)
        ? Math.max(0, Math.round(desc.byteLength))
        : typeof desc.width === 'number' && typeof desc.height === 'number'
          ? estimateRgbaBufferBytes(desc.width, desc.height, desc.bytesPerPixel ?? 4)
          : 0;
    const bytes =
      typeof desc.byteLength === 'number' ? singleBytes : singleBytes * count;
    totalBytes += bytes;
    const dims =
      typeof desc.width === 'number' && typeof desc.height === 'number'
        ? `${Math.max(0, Math.round(desc.width))}x${Math.max(0, Math.round(desc.height))}`
        : undefined;
    items.push({
      label: desc.label,
      dims,
      format: desc.format,
      count,
      bytes,
    });
  }

  return {
    label,
    totalBytes,
    totalMB: Number((totalBytes / (1024 * 1024)).toFixed(3)),
    items,
  };
}

export function logFrameMemoryTransition(params: {
  scope: VideoLogScope;
  traceId: string;
  stage: string;
  before: ImageBufferStateSnapshot;
  after: ImageBufferStateSnapshot;
  extra?: Record<string, unknown>;
}): void {
  const deltaBytes = params.after.totalBytes - params.before.totalBytes;
  const deltaMB = Number((deltaBytes / (1024 * 1024)).toFixed(3));
  const jsHeap = getJsHeapSnapshotMb();

  logVideoStage(
    params.scope,
    params.traceId,
    params.stage,
    {
      memoryDeltaBytes: deltaBytes,
      memoryDeltaMB: deltaMB,
      bufferBefore: params.before,
      bufferAfter: params.after,
      ...(jsHeap ? { jsHeap } : {}),
      ...(params.extra || {}),
    },
    'debug'
  );
}

export interface GeminiBackendErrorDiagnostic {
  traceId: string;
  route: string;
  model: string;
  statusCode: number;
  category: BufferErrorCategory;
  errorName: string;
  errorCode?: string;
  responseMessage: string;
  responseDetail?: string;
  stackTrace: string;
  accountId?: string;
  elapsedMs?: number;
  timestamp: string;
}

/**
 * Sanitizes an Error stack trace so credentials, bearer tokens, and raw query keys
 * are never exposed while preserving actionable file/line frames for diagnostics.
 */
export function sanitizeStackTrace(
  stack: unknown,
  maxLines = 16,
  maxLength = 2000
): string {
  const raw = typeof stack === 'string' && stack.trim() ? stack : '';
  if (!raw) return 'Stack trace indisponível.';

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .slice(0, maxLines)
    .map((line) => sanitizeLogString(line, 260));

  const joined = lines.join('\n');
  if (joined.length <= maxLength) return joined;
  return `${joined.slice(0, maxLength)}\n... [stack truncated]`;
}

function safeSerializeValue(value: unknown, maxLength = 700): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return sanitizeLogString(value, maxLength);
  if (typeof value === 'object') {
    try {
      const sanitized = Array.isArray(value)
        ? value.slice(0, 8)
        : sanitizeLogPayload(value as Record<string, unknown>);
      return sanitizeLogString(JSON.stringify(sanitized), maxLength);
    } catch {
      return sanitizeLogString(String(value), maxLength);
    }
  }
  return sanitizeLogString(String(value), maxLength);
}

/**
 * Extracts sanitized response message and raw API error details from
 * @google/genai ApiError, fetch exceptions, or Express HTTP failures.
 */
export function extractGeminiResponseDetails(
  err: unknown,
  fallbackMessage?: string
): { responseMessage: string; responseDetail?: string } {
  const e = (err && typeof err === 'object' ? err : {}) as Record<string, any>;
  const rawMsg =
    typeof err === 'string'
      ? err
      : typeof e.message === 'string'
        ? e.message
        : typeof e.error?.message === 'string'
          ? e.error.message
          : '';

  const responseMessage = sanitizeLogString(
    rawMsg || fallbackMessage || 'Erro sem mensagem detalhada retornada pelo serviço.',
    600
  );

  const candidateDetails: unknown[] = [
    e.response?.data,
    e.errorDetails,
    e.details,
    e.body,
    e.error && typeof e.error === 'object' ? e.error : undefined,
    e.cause && typeof e.cause === 'object'
      ? {
          name: e.cause.name,
          code: e.cause.code,
          message: e.cause.message,
        }
      : e.cause,
  ];

  const serializedParts: string[] = [];
  for (const part of candidateDetails) {
    if (!part) continue;
    const serialized = safeSerializeValue(part, 500);
    if (serialized && serialized !== '{}' && serialized !== responseMessage) {
      serializedParts.push(serialized);
    }
  }

  const responseDetail =
    serializedParts.length > 0
      ? sanitizeLogString(serializedParts.join(' | '), 900)
      : undefined;

  return { responseMessage, responseDetail };
}

export function buildGeminiBackendErrorDiagnostic(params: {
  err: unknown;
  traceId: string;
  route: string;
  model: string;
  httpStatus?: number;
  accountId?: string;
  elapsedMs?: number;
  fallbackMessage?: string;
}): GeminiBackendErrorDiagnostic {
  const e = (params.err && typeof params.err === 'object' ? params.err : {}) as Record<string, any>;
  const classified = classifyVideoTransportError(params.err, params.httpStatus);
  const statusCode = classified.statusCode || params.httpStatus || 500;
  const errorName =
    typeof e.name === 'string' && e.name.trim()
      ? sanitizeLogString(e.name.trim(), 80)
      : params.err instanceof Error
        ? params.err.name
        : 'GeminiBackendError';

  const { responseMessage, responseDetail } = extractGeminiResponseDetails(
    params.err,
    params.fallbackMessage || classified.detail
  );

  const stackSource =
    typeof e.stack === 'string' && e.stack.trim()
      ? e.stack
      : new Error(responseMessage).stack;

  return {
    traceId: params.traceId,
    route: params.route,
    model: params.model,
    statusCode,
    category: classified.category,
    errorName,
    errorCode: classified.code,
    responseMessage,
    responseDetail,
    stackTrace: sanitizeStackTrace(stackSource),
    accountId: params.accountId,
    elapsedMs: params.elapsedMs,
    timestamp: new Date().toISOString(),
  };
}

export function formatGeminiDiagnosticText(diag: GeminiBackendErrorDiagnostic): string {
  return [
    `Timestamp: ${diag.timestamp}`,
    `Trace ID: ${diag.traceId}`,
    `Rota: ${diag.route}`,
    `Modelo: ${diag.model}`,
    `Status HTTP: ${diag.statusCode} (${diag.category})`,
    `Erro: ${diag.errorName}${diag.errorCode ? ` [${diag.errorCode}]` : ''}`,
    diag.accountId ? `Conta: ${diag.accountId}` : null,
    typeof diag.elapsedMs === 'number' ? `Duração: ${diag.elapsedMs} ms` : null,
    `Mensagem de resposta: ${sanitizeLogString(diag.responseMessage, 600)}`,
    diag.responseDetail ? `Detalhes da API: ${sanitizeLogString(diag.responseDetail, 900)}` : null,
    `Stack trace:\n${sanitizeStackTrace(diag.stackTrace)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

