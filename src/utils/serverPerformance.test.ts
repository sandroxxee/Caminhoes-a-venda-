import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  BoundedTtlCache,
  applyHttpConnectionOptimizations,
  applyStaticCacheHeaders,
  compressPayloadBuffer,
  computeWeakEtag,
  isCompressibleContentType,
  resolvePrecompressedStaticAsset,
  resolveStaticCacheHeaders,
  selectBestEncoding,
} from './serverPerformance';

test('selectBestEncoding prefers brotli over gzip and respects q=0 rejections', () => {
  assert.equal(selectBestEncoding('gzip, deflate, br'), 'br');
  assert.equal(selectBestEncoding('gzip, deflate'), 'gzip');
  assert.equal(selectBestEncoding('br;q=0, gzip;q=0.8'), 'gzip');
  assert.equal(selectBestEncoding('br;q=0, gzip;q=0'), null);
  assert.equal(selectBestEncoding(undefined), null);
});

test('isCompressibleContentType identifies text/json/js/svg and excludes binary media and SSE streams', () => {
  assert.equal(isCompressibleContentType('application/json; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('text/html; charset=utf-8'), true);
  assert.equal(isCompressibleContentType('image/svg+xml'), true);
  assert.equal(isCompressibleContentType('text/event-stream; charset=utf-8'), false);
  assert.equal(isCompressibleContentType('image/webp'), false);
  assert.equal(isCompressibleContentType('video/mp4'), false);
});

test('compressPayloadBuffer shrinks compressible buffers with br/gzip and skips tiny payloads', () => {
  const repeated = Buffer.from(JSON.stringify({ listings: Array(40).fill({ marca: 'Scania', modelo: 'R450' }) }));
  const brResult = compressPayloadBuffer(repeated, 'br');
  assert.equal(brResult.encoding, 'br');
  assert.ok(brResult.buffer.length < repeated.length);

  const gzResult = compressPayloadBuffer(repeated, 'gzip');
  assert.equal(gzResult.encoding, 'gzip');
  assert.ok(gzResult.buffer.length < repeated.length);

  const tiny = Buffer.from('{"ok":true}');
  const skipped = compressPayloadBuffer(tiny, 'br');
  assert.equal(skipped.encoding, null);
  assert.equal(skipped.buffer.length, tiny.length);
});

test('resolvePrecompressedStaticAsset prefers .br, falls back to .gz, and blocks traversal', () => {
  const distDir = path.resolve('/tmp/mock-dist');
  const existing = new Set([
    path.join(distDir, 'assets', 'index.js.br'),
    path.join(distDir, 'assets', 'index.js.gz'),
    path.join(distDir, 'assets', 'legacy.css.gz'),
  ]);
  const fakeExists = (target: string) => existing.has(target);

  const brMatch = resolvePrecompressedStaticAsset(distDir, '/assets/index.js', 'gzip, br', fakeExists);
  assert.ok(brMatch);
  assert.equal(brMatch.encoding, 'br');
  assert.equal(brMatch.contentType, 'application/javascript; charset=utf-8');

  const gzFallback = resolvePrecompressedStaticAsset(distDir, '/assets/legacy.css', 'gzip, br', fakeExists);
  assert.ok(gzFallback);
  assert.equal(gzFallback.encoding, 'gzip');
  assert.equal(gzFallback.contentType, 'text/css; charset=utf-8');

  // Traversal attempt must be rejected
  assert.equal(
    resolvePrecompressedStaticAsset(distDir, '/../etc/passwd.js', 'br', () => true),
    null
  );
  // Images are not precompressed
  assert.equal(
    resolvePrecompressedStaticAsset(distDir, '/assets/photo.webp', 'br', () => true),
    null
  );
});

test('BoundedTtlCache enforces maxEntries via LRU eviction and prunes expired items', () => {
  const cache = new BoundedTtlCache<string>(2);
  cache.set('a', 'first', 500, 1000);
  cache.set('b', 'second', 500, 1000);
  // Access 'a' so 'b' becomes least-recently-used
  assert.equal(cache.get('a', 1100), 'first');

  cache.set('c', 'third', 500, 1100);
  assert.equal(cache.size, 2);
  assert.equal(cache.get('b', 1100), undefined);
  assert.equal(cache.get('a', 1100), 'first');
  assert.equal(cache.get('c', 1100), 'third');

  // Expire all entries
  assert.equal(cache.pruneExpired(2000), 2);
  assert.equal(cache.size, 0);
});

test('applyHttpConnectionOptimizations configures keep-alive timeouts and TCP socket flags', () => {
  const connectionHandlers: Array<(socket: {
    setNoDelay: (flag: boolean) => void;
    setKeepAlive: (enable: boolean, delay: number) => void;
  }) => void> = [];
  const mockServer: any = {
    keepAliveTimeout: 5000,
    headersTimeout: 60000,
    requestTimeout: 300000,
    maxRequestsPerSocket: 100,
    on(event: string, cb: (socket: any) => void) {
      if (event === 'connection') connectionHandlers.push(cb);
      return this;
    },
  };

  applyHttpConnectionOptimizations(mockServer);
  assert.equal(mockServer.keepAliveTimeout, 65_000);
  assert.equal(mockServer.headersTimeout, 66_000);
  assert.equal(mockServer.requestTimeout, 180_000);
  assert.ok(mockServer.requestTimeout > mockServer.headersTimeout);
  assert.equal(mockServer.maxRequestsPerSocket, 0);
  assert.equal(connectionHandlers.length, 1);

  let noDelaySet = false;
  let keepAliveArgs: [boolean, number] | null = null;
  connectionHandlers[0]({
    setNoDelay(flag: boolean) {
      noDelaySet = flag;
    },
    setKeepAlive(enable: boolean, delay: number) {
      keepAliveArgs = [enable, delay];
    },
  });

  assert.equal(noDelaySet, true);
  assert.deepEqual(keepAliveArgs, [true, 30_000]);
});

test('resolveStaticCacheHeaders enforces immutable 1-year caching for catalog media and no-store for SW scripts', () => {
  const swPolicy = resolveStaticCacheHeaders('/sw.js', { isProd: true });
  assert.equal(swPolicy?.cacheControl, 'no-cache, no-store, must-revalidate');
  assert.equal(swPolicy?.immutable, false);

  const htmlPolicy = resolveStaticCacheHeaders('/index.html', { isProd: true });
  assert.equal(htmlPolicy?.cacheControl, 'no-cache, must-revalidate');

  const catalogImgProd = resolveStaticCacheHeaders('/src/assets/images/volvo-480w.webp', { isProd: true });
  assert.equal(catalogImgProd?.cacheControl, 'public, max-age=31536000, immutable');
  assert.equal(catalogImgProd?.immutable, true);
  assert.equal(catalogImgProd?.crossOriginResourcePolicy, 'cross-origin');
  assert.equal(catalogImgProd?.timingAllowOrigin, '*');

  const catalogImgDev = resolveStaticCacheHeaders('/src/assets/images/volvo-480w.webp', { isProd: false });
  assert.equal(catalogImgDev?.cacheControl, 'public, max-age=86400, stale-while-revalidate=604800');

  const siteAssetProd = resolveStaticCacheHeaders('/api/site-assets/covers/123-abc.webp', { isProd: true });
  assert.equal(siteAssetProd?.cacheControl, 'public, max-age=31536000, immutable');

  const proxyPolicy = resolveStaticCacheHeaders('/api/media/image-proxy?url=abc', { isProd: true });
  assert.equal(proxyPolicy?.cacheControl, 'public, max-age=2592000, stale-while-revalidate=31536000');

  const apiJson = resolveStaticCacheHeaders('/api/listings', { isProd: true });
  assert.equal(apiJson, null);
});

test('applyStaticCacheHeaders and computeWeakEtag attach expected response headers', () => {
  const headers = new Map<string, string>();
  const res = {
    setHeader(name: string, value: string) {
      headers.set(name, value);
    },
  };

  applyStaticCacheHeaders(res, '/assets/truck-abc123.webp', { isProd: true });
  assert.equal(headers.get('Cache-Control'), 'public, max-age=31536000, immutable');
  assert.equal(headers.get('Cross-Origin-Resource-Policy'), 'cross-origin');
  assert.equal(headers.get('Timing-Allow-Origin'), '*');

  const tagA = computeWeakEtag(Buffer.from('truck-bytes'));
  const tagB = computeWeakEtag(Buffer.from('truck-bytes'));
  const tagC = computeWeakEtag(Buffer.from('other-bytes'));
  assert.match(tagA, /^W\/"\d+-[a-f0-9]{16}"$/);
  assert.equal(tagA, tagB);
  assert.notEqual(tagA, tagC);
});
