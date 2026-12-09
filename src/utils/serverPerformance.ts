import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import type express from 'express';

export type NegotiatedEncoding = 'br' | 'gzip' | null;

export interface StaticHttpCachePolicy {
  cacheControl: string;
  immutable: boolean;
  crossOriginResourcePolicy?: 'cross-origin';
  timingAllowOrigin?: '*';
  vary?: string;
}

const IMAGE_ASSET_EXT_RE = /\.(?:webp|avif|jpe?g|png|gif|svg|ico)$/i;
const FONT_ASSET_EXT_RE = /\.(?:woff2?|ttf|otf|eot)$/i;
const STATIC_ASSET_FALLBACK_EXT_RE = /\.(?:js|mjs|css|json|xml|txt|map)$/i;

/**
 * Resolves aggressive HTTP caching headers tailored for truck catalog photos,
 * fingerprinted Vite bundles, fonts, and PWA control assets.
 */
export function resolveStaticCacheHeaders(
  reqPath: string,
  options?: { isProd?: boolean }
): StaticHttpCachePolicy | null {
  const isProd = options?.isProd ?? true;
  const cleanPath = (reqPath || '/').split('?')[0].split('#')[0] || '/';
  const normalizedPath = cleanPath.startsWith('/') ? cleanPath : `/${cleanPath}`;
  const lower = normalizedPath.toLowerCase();

  // PWA Service Worker & manifest must always revalidate to avoid stuck worker versions
  if (
    lower === '/sw.js' ||
    lower === '/dev-sw.js' ||
    lower === '/register-sw.js' ||
    lower === '/registersw.js' ||
    lower === '/manifest.webmanifest'
  ) {
    return {
      cacheControl: 'no-cache, no-store, must-revalidate',
      immutable: false,
    };
  }

  // HTML documents must revalidate so clients always resolve latest asset hashes
  if (lower === '/' || lower.endsWith('.html')) {
    return {
      cacheControl: 'no-cache, must-revalidate',
      immutable: false,
    };
  }

  // Immutable hashed Vite output (/assets/*) and unique random-named uploaded site assets
  if (lower.startsWith('/assets/') || lower.startsWith('/api/site-assets/')) {
    return {
      cacheControl: isProd
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400, stale-while-revalidate=604800',
      immutable: isProd,
      crossOriginResourcePolicy: 'cross-origin',
      timingAllowOrigin: '*',
    };
  }

  // Timestamped & WebP-preprocessed catalog truck & hero images
  if (lower.startsWith('/src/assets/images/')) {
    return {
      cacheControl: isProd
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=86400, stale-while-revalidate=604800',
      immutable: isProd,
      crossOriginResourcePolicy: 'cross-origin',
      timingAllowOrigin: '*',
      vary: 'Accept',
    };
  }

  // Public Supabase CORS image proxy endpoint (supports 304 + long SWR window)
  if (lower === '/api/media/image-proxy') {
    return {
      cacheControl: 'public, max-age=2592000, stale-while-revalidate=31536000',
      immutable: false,
      crossOriginResourcePolicy: 'cross-origin',
      timingAllowOrigin: '*',
    };
  }

  // Web fonts (/fonts/* or font extensions)
  if (lower.startsWith('/fonts/') || FONT_ASSET_EXT_RE.test(lower)) {
    return {
      cacheControl: isProd ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      immutable: isProd,
      crossOriginResourcePolicy: 'cross-origin',
      timingAllowOrigin: '*',
    };
  }

  // Unhashed public images/icons/uploads (.webp, .avif, .jpg, .png, .svg, .ico)
  if (IMAGE_ASSET_EXT_RE.test(lower)) {
    return {
      cacheControl: isProd
        ? 'public, max-age=604800, stale-while-revalidate=2592000'
        : 'public, max-age=3600, stale-while-revalidate=86400',
      immutable: false,
      crossOriginResourcePolicy: 'cross-origin',
      timingAllowOrigin: '*',
    };
  }

  // Other static files inside dist/ (unhashed JS/CSS/JSON outside /assets/)
  if (STATIC_ASSET_FALLBACK_EXT_RE.test(lower)) {
    return {
      cacheControl: isProd ? 'public, max-age=86400, stale-while-revalidate=604800' : 'no-cache',
      immutable: false,
    };
  }

  return null;
}

export function applyStaticCacheHeaders(
  res: { setHeader(name: string, value: string | number | readonly string[]): unknown },
  reqPath: string,
  options?: { isProd?: boolean }
): StaticHttpCachePolicy | null {
  const policy = resolveStaticCacheHeaders(reqPath, options);
  if (!policy) return null;

  res.setHeader('Cache-Control', policy.cacheControl);
  if (policy.crossOriginResourcePolicy) {
    res.setHeader('Cross-Origin-Resource-Policy', policy.crossOriginResourcePolicy);
  }
  if (policy.timingAllowOrigin) {
    res.setHeader('Timing-Allow-Origin', policy.timingAllowOrigin);
  }
  if (policy.vary) {
    res.setHeader('Vary', policy.vary);
  }
  return policy;
}

export function computeWeakEtag(payload: Buffer | string): string {
  const buf = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
  const digest = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
  return `W/"${buf.length}-${digest}"`;
}

const COMPRESSIBLE_CONTENT_TYPE_RE =
  /^(text\/|application\/(?:json|javascript|ecmascript|xml|xhtml\+xml|manifest\+json|ld\+json)|image\/svg\+xml)/i;

const STATIC_MIME_TYPES: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const DEFAULT_MIN_COMPRESS_BYTES = 1024;
const DEFAULT_MAX_COMPRESS_BYTES = 4 * 1024 * 1024;

/**
 * Selects the best supported encoding from an Accept-Encoding header.
 * Prefers Brotli (`br`) for ~15-25% smaller payloads over gzip when supported.
 */
export function selectBestEncoding(acceptEncodingHeader: string | undefined): NegotiatedEncoding {
  if (!acceptEncodingHeader) return null;
  const lower = acceptEncodingHeader.toLowerCase();
  const tokens = lower.split(',').map((t) => t.trim());

  let brAllowed = false;
  let gzipAllowed = false;

  for (const token of tokens) {
    if (!token) continue;
    const [encodingPart, ...params] = token.split(';').map((p) => p.trim());
    const qParam = params.find((p) => p.startsWith('q='));
    const q = qParam ? Number(qParam.slice(2)) : 1;
    if (Number.isFinite(q) && q <= 0) continue;

    if (encodingPart === 'br') brAllowed = true;
    else if (encodingPart === 'gzip') gzipAllowed = true;
  }

  if (brAllowed) return 'br';
  if (gzipAllowed) return 'gzip';
  return null;
}

export function isCompressibleContentType(contentType: string | undefined): boolean {
  if (!contentType) return false;
  const trimmed = contentType.trim().toLowerCase();
  if (trimmed.startsWith('text/event-stream')) return false;
  return COMPRESSIBLE_CONTENT_TYPE_RE.test(trimmed);
}

/**
 * Compresses a payload buffer with fast Brotli (quality 4) or Gzip (level 6)
 * only when it falls within safe byte bounds and actually reduces transfer size.
 */
export function compressPayloadBuffer(
  buffer: Buffer,
  encoding: NegotiatedEncoding,
  options?: { minBytes?: number; maxBytes?: number }
): { buffer: Buffer; encoding: NegotiatedEncoding } {
  const minBytes = options?.minBytes ?? DEFAULT_MIN_COMPRESS_BYTES;
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_COMPRESS_BYTES;

  if (!encoding || buffer.length < minBytes || buffer.length > maxBytes) {
    return { buffer, encoding: null };
  }

  const compressed =
    encoding === 'br'
      ? brotliCompressSync(buffer, {
          params: {
            [zlibConstants.BROTLI_PARAM_QUALITY]: 4,
            [zlibConstants.BROTLI_PARAM_SIZE_HINT]: buffer.length,
          },
        })
      : gzipSync(buffer, { level: 6 });

  if (compressed.length < buffer.length) {
    return { buffer: compressed, encoding };
  }
  return { buffer, encoding: null };
}

/**
 * Express middleware that dynamically compresses JSON, HTML, SVG, CSS, JS, and XML
 * responses using Brotli (`br`) or Gzip (`gzip`) when not already encoded.
 */
export function createDynamicCompressionMiddleware(options?: {
  minBytes?: number;
  maxBytes?: number;
  pathFilter?: (reqPath: string) => boolean;
}): express.RequestHandler {
  return (req, res, next) => {
    if (req.method === 'HEAD' || req.method === 'OPTIONS') {
      return next();
    }
    if (options?.pathFilter && !options.pathFilter(req.path)) {
      return next();
    }

    const encoding = selectBestEncoding(
      typeof req.headers['accept-encoding'] === 'string' ? req.headers['accept-encoding'] : undefined
    );
    if (!encoding) {
      return next();
    }

    const originalSend = res.send.bind(res);
    let intercepted = false;

    res.send = ((body?: unknown) => {
      if (intercepted || res.headersSent) {
        return originalSend(body as any);
      }
      intercepted = true;

      if (body === undefined || body === null || res.statusCode === 204 || res.statusCode === 304) {
        return originalSend(body as any);
      }
      if (res.getHeader('Content-Encoding')) {
        return originalSend(body as any);
      }

      let rawBuffer: Buffer | null = null;
      if (Buffer.isBuffer(body)) {
        rawBuffer = body;
      } else if (typeof body === 'string') {
        rawBuffer = Buffer.from(body, 'utf8');
      } else if (typeof body === 'object') {
        if (!res.getHeader('Content-Type')) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        }
        rawBuffer = Buffer.from(JSON.stringify(body), 'utf8');
      }

      const contentType = String(res.getHeader('Content-Type') || '');
      if (!rawBuffer || !isCompressibleContentType(contentType)) {
        return originalSend(body as any);
      }

      const result = compressPayloadBuffer(rawBuffer, encoding, options);
      if (!result.encoding) {
        return originalSend(body as any);
      }

      res.vary('Accept-Encoding');
      res.setHeader('Content-Encoding', result.encoding);
      res.setHeader('Content-Length', String(result.buffer.length));
      return originalSend(result.buffer);
    }) as typeof res.send;

    next();
  };
}

export interface PrecompressedAssetMatch {
  encodedFilePath: string;
  encoding: 'br' | 'gzip';
  contentType: string;
}

/**
 * Safely resolves pre-compressed `.br` or `.gz` static build assets inside `distDir`,
 * preventing path traversal and avoiding disk misses via an in-memory bounded existence cache.
 */
export function resolvePrecompressedStaticAsset(
  distDir: string,
  reqPath: string,
  acceptEncodingHeader: string | undefined,
  existsSyncFn: (target: string) => boolean = fs.existsSync
): PrecompressedAssetMatch | null {
  const preferred = selectBestEncoding(acceptEncodingHeader);
  if (!preferred) return null;

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch {
    return null;
  }

  if (!decodedPath.startsWith('/') || decodedPath.includes('\0') || decodedPath.includes('..')) {
    return null;
  }

  const ext = path.extname(decodedPath).toLowerCase();
  const contentType = STATIC_MIME_TYPES[ext];
  if (!contentType) return null;

  const resolvedRoot = path.resolve(distDir);
  const candidateBase = path.resolve(resolvedRoot, decodedPath.slice(1));
  if (!candidateBase.startsWith(resolvedRoot + path.sep)) {
    return null;
  }

  const lowerHeader = (acceptEncodingHeader || '').toLowerCase();
  const order: Array<{ ext: '.br' | '.gz'; encoding: 'br' | 'gzip' }> = [];
  if (preferred === 'br') {
    order.push({ ext: '.br', encoding: 'br' });
    if (lowerHeader.includes('gzip')) {
      order.push({ ext: '.gz', encoding: 'gzip' });
    }
  } else {
    order.push({ ext: '.gz', encoding: 'gzip' });
  }

  for (const item of order) {
    const encodedPath = `${candidateBase}${item.ext}`;
    if (existsSyncFn(encodedPath)) {
      return {
        encodedFilePath: encodedPath,
        encoding: item.encoding,
        contentType,
      };
    }
  }

  return null;
}

/**
 * Express middleware that serves pre-compressed `.br` / `.gz` build artifacts
 * generated by `vite.config.ts` directly from `dist/` with optimal cache headers.
 */
export function createPrecompressedStaticMiddleware(distDir: string): express.RequestHandler {
  const existenceCache = new Map<string, boolean>();
  const MAX_EXISTENCE_CACHE = 1000;

  const cachedExists = (target: string): boolean => {
    const cached = existenceCache.get(target);
    if (cached !== undefined) return cached;
    const exists = fs.existsSync(target);
    if (existenceCache.size >= MAX_EXISTENCE_CACHE) {
      const oldest = existenceCache.keys().next().value;
      if (oldest !== undefined) existenceCache.delete(oldest);
    }
    existenceCache.set(target, exists);
    return exists;
  };

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }

    const match = resolvePrecompressedStaticAsset(
      distDir,
      req.path,
      typeof req.headers['accept-encoding'] === 'string' ? req.headers['accept-encoding'] : undefined,
      cachedExists
    );
    if (!match) {
      return next();
    }

    res.setHeader('Content-Encoding', match.encoding);
    res.setHeader('Content-Type', match.contentType);
    res.vary('Accept-Encoding');

    const policy = applyStaticCacheHeaders(res, req.path, { isProd: true });
    if (!policy) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }

    res.sendFile(match.encodedFilePath, (err) => {
      if (err && !res.headersSent) {
        res.removeHeader('Content-Encoding');
        next();
      }
    });
  };
}

/**
 * Bounded LRU + TTL in-memory cache that prevents unbounded server RAM growth.
 */
export class BoundedTtlCache<V> {
  private readonly store = new Map<string, { value: V; expiresAt: number }>();

  constructor(private readonly maxEntries: number) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new Error('maxEntries must be a positive integer');
    }
  }

  get size(): number {
    return this.store.size;
  }

  get(key: string, now = Date.now()): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return undefined;
    }
    // Refresh insertion order for LRU behavior
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V, ttlMs: number, now = Date.now()): void {
    const safeTtl = Math.max(1, ttlMs);
    if (this.store.has(key)) {
      this.store.delete(key);
    }
    while (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: now + safeTtl });
  }

  pruneExpired(now = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }
}

/**
 * Tunes Node.js HTTP server timeouts and TCP socket options so browser and reverse-proxy
 * connections stay persistent (HTTP Keep-Alive) with minimal latency and zero 502 races.
 */
export function applyHttpConnectionOptimizations(
  httpServer: Pick<
    http.Server,
    'keepAliveTimeout' | 'headersTimeout' | 'requestTimeout' | 'maxRequestsPerSocket' | 'on'
  >
): void {
  // Exceed common 60s reverse-proxy (Nginx/Cloud Run) upstream keep-alive to avoid 502 resets,
  // and keep requestTimeout (180s) safely above headersTimeout so AI/video/preview requests never abort mid-flight
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 180_000;
  httpServer.maxRequestsPerSocket = 0;

  httpServer.on('connection', (socket) => {
    if (typeof socket.setNoDelay === 'function') {
      socket.setNoDelay(true);
    }
    if (typeof socket.setKeepAlive === 'function') {
      socket.setKeepAlive(true, 30_000);
    }
  });
}
