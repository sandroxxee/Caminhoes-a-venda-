import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnhanceRenderKey,
  computeBlobFingerprint,
  computeStringFingerprint,
  getCachedPreprocessRecord,
  getCachedRenderRecord,
  pruneExcessEnhanceCache,
  selectExcessRecordsToEvict,
  selectKeysToEvict,
} from './enhanceCacheDb';

test('buildEnhanceRenderKey produces identical keys for identical parameters and diverges on grade or WB change', () => {
  const baseGrade = {
    exposure: 0.06,
    contrast: 0.2,
    saturation: 0.12,
    warmth: 0.04,
    clarity: 0.28,
    vignette: 0.14,
    skyTintHex: '#1E293B',
    skyTintStrength: 0.14,
  };

  const k1 = buildEnhanceRenderKey('sha:100:abcd', baseGrade, true);
  const k2 = buildEnhanceRenderKey(
    'sha:100:abcd',
    { ...baseGrade, skyTintHex: '#1e293b' },
    true
  );
  const k3 = buildEnhanceRenderKey('sha:100:abcd', baseGrade, false);
  const k4 = buildEnhanceRenderKey(
    'sha:100:abcd',
    { ...baseGrade, contrast: 0.22 },
    true
  );

  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, k4);
});

test('computeBlobFingerprint is deterministic for identical image bytes and distinct for modified bytes', async () => {
  const a1 = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])], { type: 'image/jpeg' });
  const a2 = new Blob([new Uint8Array([1, 2, 3, 4, 5, 6])], { type: 'image/jpeg' });
  const b1 = new Blob([new Uint8Array([1, 2, 3, 4, 5, 7])], { type: 'image/jpeg' });

  const fpA1 = await computeBlobFingerprint(a1);
  const fpA2 = await computeBlobFingerprint(a2);
  const fpB1 = await computeBlobFingerprint(b1);

  assert.equal(fpA1, fpA2);
  assert.notEqual(fpA1, fpB1);
  assert.equal(computeStringFingerprint('https://example.com/truck.jpg'), computeStringFingerprint('https://example.com/truck.jpg'));
});

test('selectKeysToEvict evicts only the oldest entries beyond the LRU cap', () => {
  const entries = [
    { key: 'k-mid', updatedAt: 200 },
    { key: 'k-old-1', updatedAt: 50 },
    { key: 'k-new', updatedAt: 400 },
    { key: 'k-old-2', updatedAt: 100 },
  ];

  const evicted = selectKeysToEvict(entries, 2);
  assert.deepEqual(evicted, ['k-old-1', 'k-old-2']);
  assert.deepEqual(selectKeysToEvict(entries, 4), []);
});

test('selectExcessRecordsToEvict enforces count, total byte budget, age expiration, and zero-cap purge', () => {
  const now = 100_000;
  const entries = [
    { key: 'newest', updatedAt: now - 1_000, byteSize: 600 },
    { key: 'recent', updatedAt: now - 2_000, byteSize: 600 },
    { key: 'smaller-older', updatedAt: now - 3_000, byteSize: 200 },
    { key: 'expired', updatedAt: now - 50_000, byteSize: 100 },
  ];

  // Byte budget 1000 keeps newest (600), skips recent (would be 1200), keeps smaller-older (800), evicts expired
  assert.deepEqual(
    selectExcessRecordsToEvict(entries, {
      maxEntries: 3,
      maxTotalBytes: 1000,
      maxAgeMs: 20_000,
      nowMs: now,
    }),
    ['recent', 'expired']
  );

  // Count cap 2 keeps only the 2 newest non-expired records
  assert.deepEqual(
    selectExcessRecordsToEvict(entries, {
      maxEntries: 2,
      maxTotalBytes: 10_000,
      maxAgeMs: 20_000,
      nowMs: now,
    }),
    ['smaller-older', 'expired']
  );

  // Zero-cap purges every temporary record
  assert.deepEqual(
    selectExcessRecordsToEvict(entries, { maxEntries: 0 }),
    ['newest', 'recent', 'smaller-older', 'expired']
  );
});

test('pruneExcessEnhanceCache removes temporary render blobs and trims excess preprocess records in IndexedDB', async () => {
  const now = 1_000_000;
  const preprocessMap = new Map<string, any>([
    ['p1', { imageKey: 'p1', updatedAt: now - 100, previewBlob: new Blob(['12345']) }],
    ['p2', { imageKey: 'p2', updatedAt: now - 200, previewBlob: new Blob(['12345']) }],
    ['p3', { imageKey: 'p3', updatedAt: now - 300, previewBlob: new Blob(['123456']) }],
  ]);
  const rendersMap = new Map<string, any>([
    ['r1', { renderKey: 'r1', updatedAt: now - 100, enhancedBlob: new Blob(['abcdef']) }],
    ['r2', { renderKey: 'r2', updatedAt: now - 200, enhancedBlob: new Blob(['ghijkl']) }],
  ]);

  let closed = false;
  const fakeIdbFactory = {
    open: () => {
      const req: any = { onsuccess: null, onerror: null, onblocked: null };
      const fakeDb: any = {
        objectStoreNames: {
          contains: (name: string) =>
            name === 'preprocess_records' || name === 'render_records',
        },
        close: () => {
          closed = true;
        },
        transaction: () => {
          const tx: any = { oncomplete: null, onerror: null, onabort: null };
          const makeStore = (map: Map<string, any>) => ({
            getAll: () => {
              const gReq: any = { result: Array.from(map.values()), onsuccess: null };
              queueMicrotask(() => gReq.onsuccess?.());
              return gReq;
            },
            delete: (k: string) => {
              map.delete(k);
            },
          });
          tx.objectStore = (name: string) =>
            name === 'preprocess_records' ? makeStore(preprocessMap) : makeStore(rendersMap);
          queueMicrotask(() => {
            queueMicrotask(() => tx.oncomplete?.());
          });
          return tx;
        },
      };
      req.result = fakeDb;
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  } as unknown as IDBFactory;

  const result = await pruneExcessEnhanceCache({
    maxPreprocess: 2,
    maxRenders: 0,
    maxPreprocessBytes: 1024,
    maxAgeMs: 10_000,
    nowMs: now,
    idbFactory: fakeIdbFactory,
  });

  assert.equal(closed, true);
  assert.equal(result.removedPreprocess, 1);
  assert.equal(result.removedRenders, 2);
  assert.equal(result.reclaimedBytes, 6 + 6 + 6);
  assert.deepEqual(Array.from(preprocessMap.keys()), ['p1', 'p2']);
  assert.equal(rendersMap.size, 0);
});

test('cache getters degrade gracefully to null when IndexedDB is unavailable in Node', async () => {
  const pre = await getCachedPreprocessRecord('sha:nonexistent');
  const ren = await getCachedRenderRecord('sha:nonexistent|wb=1');
  assert.equal(pre, null);
  assert.equal(ren, null);
});
