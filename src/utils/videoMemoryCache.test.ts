import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BoundedLruCache,
  BlobUrlRegistry,
  computeOptimalUploadMaxEdge,
  computeWorkingSourceSize,
  shouldRenderVideoFrame,
} from './videoMemoryCache';

test('BoundedLruCache evicts least-recently-used entry when maxEntries is exceeded', () => {
  const cache = new BoundedLruCache<string, string>(3);
  cache.set('a', 'data:a');
  cache.set('b', 'data:b');
  cache.set('c', 'data:c');

  // Touch 'a' so 'b' becomes the oldest entry
  assert.equal(cache.get('a'), 'data:a');
  cache.set('d', 'data:d');

  assert.equal(cache.size, 3);
  assert.equal(cache.has('b'), false);
  assert.equal(cache.get('a'), 'data:a');
  assert.equal(cache.get('c'), 'data:c');
  assert.equal(cache.get('d'), 'data:d');

  cache.clear();
  assert.equal(cache.size, 0);
});

test('BlobUrlRegistry ignores non-blob URLs and revokes only evicted blob URLs', () => {
  const revoked: string[] = [];
  const registry = new BlobUrlRegistry((u) => revoked.push(u));

  registry.register('https://example.com/not-a-blob.mp4');
  registry.register('data:video/mp4;base64,AAAA');
  assert.equal(registry.size, 0);

  registry.register('blob:http://localhost/clip-1');
  registry.register('blob:http://localhost/clip-2');
  registry.register('blob:http://localhost/clip-3');
  assert.equal(registry.size, 3);

  const count = registry.retainOnly(['blob:http://localhost/clip-2', 'blob:http://localhost/clip-3']);
  assert.equal(count, 1);
  assert.deepEqual(revoked, ['blob:http://localhost/clip-1']);
  assert.equal(registry.size, 2);

  const allCount = registry.revokeAll();
  assert.equal(allCount, 2);
  assert.equal(registry.size, 0);
  assert.equal(revoked.length, 3);
});

test('computeOptimalUploadMaxEdge scales upload budget to target resolution', () => {
  assert.equal(computeOptimalUploadMaxEdge('720p'), 1440);
  assert.equal(computeOptimalUploadMaxEdge('1080p'), 2048);
  assert.equal(computeOptimalUploadMaxEdge('1440p'), 2560);
});

test('computeWorkingSourceSize downscales huge 4K photos for 1080p without upscaling small photos', () => {
  // Huge 4000x3000 photo for 1920x1080 target -> scaled to cover + 1.24x headroom
  const down = computeWorkingSourceSize(4000, 3000, 1920, 1080, 1.24);
  assert.ok(down.width < 4000 && down.width >= 1920);
  assert.ok(down.height < 3000 && down.height >= 1080);

  // Small 1000x700 photo -> never upscaled
  const same = computeWorkingSourceSize(1000, 700, 1920, 1080, 1.24);
  assert.deepEqual(same, { width: 1000, height: 700 });
});

test('shouldRenderVideoFrame gates high-refresh rAF loops to target 30fps', () => {
  // First frame always renders
  assert.equal(shouldRenderVideoFrame(0, -1, 30), true);
  // 16.6ms later (60Hz mid-frame) -> skip!
  assert.equal(shouldRenderVideoFrame(16.6, 0, 30), false);
  // 32ms later (within 2ms tolerance of 33.33ms) -> render!
  assert.equal(shouldRenderVideoFrame(32, 0, 30), true);
  // 8ms later (120Hz monitor) -> skip!
  assert.equal(shouldRenderVideoFrame(40, 32, 30), false);
  // 66ms later -> render!
  assert.equal(shouldRenderVideoFrame(66, 32, 30), true);
});
