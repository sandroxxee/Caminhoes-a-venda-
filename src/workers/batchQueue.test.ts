import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkIntoBatches,
  DEFAULT_IMAGE_BATCH_SIZE,
  runInBatches,
} from './batchQueue';

test('chunkIntoBatches splits photo lists strictly into groups of 3 by default', () => {
  assert.equal(DEFAULT_IMAGE_BATCH_SIZE, 3);
  const batches = chunkIntoBatches(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
  assert.deepEqual(batches, [
    ['p1', 'p2', 'p3'],
    ['p4', 'p5', 'p6'],
    ['p7'],
  ]);
});

test('runInBatches processes groups of 3 sequentially and reports incremental progress', async () => {
  const seenBatchSizes: number[] = [];
  const progressLog: Array<{ completed: number; total: number; batchIndex: number }> = [];

  const results = await runInBatches(
    [1, 2, 3, 4, 5, 6, 7],
    async (batch) => {
      seenBatchSizes.push(batch.length);
      return batch.map((n) => n * 10);
    },
    {
      batchSize: 3,
      onBatchComplete: (_res, progress) => {
        progressLog.push({
          completed: progress.completed,
          total: progress.total,
          batchIndex: progress.batchIndex,
        });
      },
    }
  );

  assert.deepEqual(seenBatchSizes, [3, 3, 1]);
  assert.deepEqual(results, [10, 20, 30, 40, 50, 60, 70]);
  assert.deepEqual(progressLog, [
    { completed: 3, total: 7, batchIndex: 1 },
    { completed: 6, total: 7, batchIndex: 2 },
    { completed: 7, total: 7, batchIndex: 3 },
  ]);
});

test('runInBatches stops cleanly when aborted mid-queue', async () => {
  const controller = new AbortController();
  let calls = 0;

  const results = await runInBatches(
    [1, 2, 3, 4, 5, 6],
    async (batch) => {
      calls++;
      if (calls === 1) controller.abort();
      return batch;
    },
    { batchSize: 3, signal: controller.signal }
  );

  assert.equal(calls, 1);
  assert.deepEqual(results, []);
});
