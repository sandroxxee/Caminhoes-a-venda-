import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canUseDirectOffscreenCanvasTransfer,
  canUseVideoFrameWorker,
  cloneDepthMapsForWorkerTransfer,
  shouldDispatchWorkerFrame,
} from './videoWorkerClient';
import type { DepthMapData } from '../services/localDepthService';

describe('videoWorkerClient', () => {
  it('detects Web Worker + OffscreenCanvas + createImageBitmap capability safely', () => {
    assert.equal(canUseVideoFrameWorker({}), false);
    assert.equal(
      canUseVideoFrameWorker({
        Worker: function MockWorker() {},
        OffscreenCanvas: undefined,
        createImageBitmap: () => {},
      }),
      false
    );
    assert.equal(
      canUseVideoFrameWorker({
        Worker: function MockWorker() {},
        OffscreenCanvas: function MockOffscreen() {},
        createImageBitmap: () => {},
      }),
      true
    );
  });

  it('detects direct transferControlToOffscreen + captureStream capability safely', () => {
    assert.equal(canUseDirectOffscreenCanvasTransfer({}), false);
    assert.equal(
      canUseDirectOffscreenCanvasTransfer({
        Worker: function MockWorker() {},
        OffscreenCanvas: function MockOffscreen() {},
        HTMLCanvasElement: { prototype: { transferControlToOffscreen: () => {} } },
      }),
      false
    );
    assert.equal(
      canUseDirectOffscreenCanvasTransfer({
        Worker: function MockWorker() {},
        OffscreenCanvas: function MockOffscreen() {},
        HTMLCanvasElement: { prototype: { captureStream: () => {} } },
      }),
      false
    );
    assert.equal(
      canUseDirectOffscreenCanvasTransfer({
        Worker: function MockWorker() {},
        OffscreenCanvas: function MockOffscreen() {},
        HTMLCanvasElement: {
          prototype: {
            transferControlToOffscreen: () => {},
            captureStream: () => {},
          },
        },
      }),
      true
    );
    assert.equal(
      canUseDirectOffscreenCanvasTransfer({
        Worker: function MockWorker() {},
        OffscreenCanvas: function MockOffscreen() {},
        HTMLCanvasElement: {
          prototype: {
            transferControlToOffscreen: () => {},
            mozCaptureStream: () => {},
          },
        },
      }),
      true
    );
  });

  it('clones DepthMapData Float32Array buffers without detaching the original cached arrays', () => {
    const originalValues = new Float32Array([0.1, 0.5, 0.9, 0.3]);
    const sourceMap: DepthMapData = {
      width: 2,
      height: 2,
      values: originalValues,
      fromNeuralModel: true,
    };

    const { cloned, transferables } = cloneDepthMapsForWorkerTransfer([sourceMap, null]);

    assert.equal(cloned.length, 2);
    assert.equal(cloned[1], null);
    assert.equal(transferables.length, 1);
    assert.ok(cloned[0]);
    assert.notEqual(cloned[0]!.values.buffer, originalValues.buffer);
    assert.deepEqual(Array.from(cloned[0]!.values), Array.from(originalValues));
    assert.equal(transferables[0], cloned[0]!.values.buffer);
  });

  it('gates overlapping worker frame dispatches cleanly', () => {
    assert.equal(shouldDispatchWorkerFrame(false, false), true);
    assert.equal(shouldDispatchWorkerFrame(true, false), false);
    assert.equal(shouldDispatchWorkerFrame(false, true), false);
    assert.equal(shouldDispatchWorkerFrame(true, true), false);
  });
});
