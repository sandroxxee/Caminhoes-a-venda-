import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCompressedSize,
  pruneBoundedList,
  safeStorageRead,
  safeStorageWrite,
  StorageLike,
} from './memoryOptimization';

test('computeCompressedSize preserves aspect ratio and avoids upscaling', () => {
  assert.deepEqual(computeCompressedSize(4000, 3000, 1200), { width: 1200, height: 900 });
  assert.deepEqual(computeCompressedSize(1800, 2400, 1200), { width: 900, height: 1200 });
  assert.deepEqual(computeCompressedSize(800, 600, 1200), { width: 800, height: 600 });
});

test('pruneBoundedList caps long lists without mutating original array', () => {
  const input = [1, 2, 3, 4, 5];
  const capped = pruneBoundedList(input, 3);
  assert.deepEqual(capped, [1, 2, 3]);
  assert.equal(input.length, 5);
  assert.deepEqual(pruneBoundedList(input, 10), [1, 2, 3, 4, 5]);
  assert.deepEqual(pruneBoundedList(input, 0), []);
});

test('safeStorageRead returns fallback on missing or corrupt JSON', () => {
  const map = new Map<string, string>([
    ['ok', JSON.stringify({ count: 7 })],
    ['bad', '{corrupt json'],
  ]);
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
  };

  assert.deepEqual(safeStorageRead(storage, 'ok', { count: 0 }), { count: 7 });
  assert.deepEqual(safeStorageRead(storage, 'bad', { count: 0 }), { count: 0 });
  assert.deepEqual(safeStorageRead(storage, 'missing', [1, 2]), [1, 2]);
});

test('safeStorageWrite recovers from QuotaExceededError by evicting low-priority keys', () => {
  const map = new Map<string, string>([['cv_audit_logs', 'big-old-logs']]);
  let failedOnce = false;

  const mockStorage: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      if (!failedOnce && map.has('cv_audit_logs')) {
        failedOnce = true;
        throw new Error('QuotaExceededError');
      }
      map.set(k, v);
    },
  };

  const ok = safeStorageWrite(mockStorage, 'cv_trucks_v2', [{ id: 't1' }]);
  assert.equal(ok, true);
  assert.equal(map.has('cv_audit_logs'), false);
  assert.equal(map.get('cv_trucks_v2'), JSON.stringify([{ id: 't1' }]));
});
