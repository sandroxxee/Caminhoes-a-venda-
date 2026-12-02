import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEnhanceRenderKey,
  computeBlobFingerprint,
  computeStringFingerprint,
  getCachedPreprocessRecord,
  getCachedRenderRecord,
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

test('cache getters degrade gracefully to null when IndexedDB is unavailable in Node', async () => {
  const pre = await getCachedPreprocessRecord('sha:nonexistent');
  const ren = await getCachedRenderRecord('sha:nonexistent|wb=1');
  assert.equal(pre, null);
  assert.equal(ren, null);
});
