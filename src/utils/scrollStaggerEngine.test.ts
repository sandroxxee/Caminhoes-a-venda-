import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBatchStaggerDelay,
  resetBatchStaggerState,
  observeScrollStagger,
} from './scrollStaggerEngine';

test('calculateBatchStaggerDelay assigns sequential delays to cards entering in the same batch', () => {
  resetBatchStaggerState();

  const baseTime = 1000;
  // First card in a row
  const delay0 = calculateBatchStaggerDelay(baseTime);
  assert.equal(delay0, 0);

  // Second card intersecting 10ms later
  const delay1 = calculateBatchStaggerDelay(baseTime + 10);
  assert.equal(delay1, 45);

  // Third card intersecting 20ms later
  const delay2 = calculateBatchStaggerDelay(baseTime + 20);
  assert.equal(delay2, 90);

  // Fourth card intersecting 30ms later
  const delay3 = calculateBatchStaggerDelay(baseTime + 30);
  assert.equal(delay3, 135);

  // Fifth card intersecting 40ms later (capped at max 180ms)
  const delay4 = calculateBatchStaggerDelay(baseTime + 40);
  assert.equal(delay4, 180);

  // Sixth card intersecting 50ms later (should not exceed 180ms)
  const delay5 = calculateBatchStaggerDelay(baseTime + 50);
  assert.equal(delay5, 180);
});

test('calculateBatchStaggerDelay resets back to 0 when next batch arrives after threshold', () => {
  resetBatchStaggerState();

  const baseTime = 2000;
  const d0 = calculateBatchStaggerDelay(baseTime);
  assert.equal(d0, 0);

  const d1 = calculateBatchStaggerDelay(baseTime + 15);
  assert.equal(d1, 45);

  // User pauses scrolling, next row enters 200ms later (> 75ms threshold)
  const d2 = calculateBatchStaggerDelay(baseTime + 215);
  assert.equal(d2, 0);

  const d3 = calculateBatchStaggerDelay(baseTime + 225);
  assert.equal(d3, 45);
});

test('observeScrollStagger executes immediately with 0 delay in SSR/Node test environment', () => {
  let called = false;
  let receivedDelay = -1;

  const fakeEl = {} as unknown as Element;
  const cleanup = observeScrollStagger(fakeEl, (delayMs) => {
    called = true;
    receivedDelay = delayMs;
  });

  assert.equal(called, true);
  assert.equal(receivedDelay, 0);
  assert.equal(typeof cleanup, 'function');
  cleanup();
});

test('observeScrollStagger returns no-op when null element passed', () => {
  let called = false;
  const cleanup = observeScrollStagger(null, () => {
    called = true;
  });
  assert.equal(called, false);
  assert.equal(typeof cleanup, 'function');
  cleanup();
});
