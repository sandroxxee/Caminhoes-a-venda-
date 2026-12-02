import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  attachSharedFrameRingEndpoint,
  canUseSharedFrameRingBuffer,
  computeRecommendedRingSlots,
  computeSharedRingLayout,
  createSharedFrameRingBuffer,
  DEFAULT_MAX_RING_BYTES,
} from './sharedFrameRingBuffer';

describe('sharedFrameRingBuffer', () => {
  it('detects SharedArrayBuffer + Atomics + crossOriginIsolated safety requirements', () => {
    assert.equal(canUseSharedFrameRingBuffer({}), false);
    assert.equal(
      canUseSharedFrameRingBuffer({
        SharedArrayBuffer,
        Atomics,
        crossOriginIsolated: false,
        isBrowserContext: true,
      }),
      false
    );
    assert.equal(
      canUseSharedFrameRingBuffer({
        SharedArrayBuffer,
        Atomics,
        crossOriginIsolated: true,
        isBrowserContext: true,
      }),
      true
    );
    assert.equal(
      canUseSharedFrameRingBuffer({
        SharedArrayBuffer,
        Atomics,
        isBrowserContext: false,
      }),
      true
    );
  });

  it('bounds circular ring slots cleanly for 4K and 1080p within memory budget', () => {
    const slots4k = computeRecommendedRingSlots(3840, 2160, DEFAULT_MAX_RING_BYTES);
    const layout4k = computeSharedRingLayout(3840, 2160, slots4k);
    assert.equal(slots4k, 2);
    assert.ok(layout4k.totalBytes <= DEFAULT_MAX_RING_BYTES);
    assert.equal(layout4k.slotByteStride, 3840 * 2160 * 4);

    const slots1080 = computeRecommendedRingSlots(1920, 1080, DEFAULT_MAX_RING_BYTES);
    assert.equal(slots1080, 3);
  });

  it('wraps circularly across multiple frames on a single pre-allocated SharedArrayBuffer', () => {
    const { buffer, descriptor } = createSharedFrameRingBuffer({
      width: 4,
      height: 2,
      slotCount: 2,
    });
    const producer = attachSharedFrameRingEndpoint(buffer, descriptor);
    const consumer = attachSharedFrameRingEndpoint(buffer, descriptor);

    assert.equal(descriptor.slotCount, 2);
    assert.equal(descriptor.slotByteStride, 32);

    // Write and consume 7 sequential frames over a 2-slot circular buffer
    for (let frame = 1; frame <= 7; frame++) {
      const progress = frame / 7;
      const writeRes = producer.tryWriteFrame(frame, progress, (target) => {
        target.fill(frame * 17);
      });
      assert.equal(writeRes.ok, true);
      if (!writeRes.ok) return;

      const expectedSlot = (frame - 1) % 2;
      assert.equal(writeRes.slotIndex, expectedSlot);

      let copiedBytes = new Uint8ClampedArray(32);
      const consumed = consumer.consumeSlot(writeRes.slotIndex, (source, meta) => {
        copiedBytes = new Uint8ClampedArray(source);
        assert.equal(meta.frameNumber, frame);
        assert.ok(Math.abs(meta.progress - progress) < 0.0001);
        assert.equal(meta.byteLength, 32);
      });

      assert.ok(consumed);
      assert.equal(copiedBytes[0], frame * 17);
      assert.equal(copiedBytes[31], frame * 17);
    }

    const stats = consumer.getStats();
    assert.equal(stats.writeSeq, 7);
    assert.equal(stats.readSeq, 7);
    assert.equal(stats.pendingSlots, 0);
    assert.equal(stats.overflowCount, 0);
    assert.equal(stats.active, true);
  });

  it('enforces full-ring backpressure and resumes after consumer frees a slot', () => {
    const { buffer, descriptor } = createSharedFrameRingBuffer({
      width: 2,
      height: 2,
      slotCount: 2,
    });
    const producer = attachSharedFrameRingEndpoint(buffer, descriptor);
    const consumer = attachSharedFrameRingEndpoint(buffer, descriptor);

    const w1 = producer.tryWriteFrame(1, 0.25, (t) => t.fill(10));
    const w2 = producer.tryWriteFrame(2, 0.5, (t) => t.fill(20));
    const w3 = producer.tryWriteFrame(3, 0.75, (t) => t.fill(30));

    assert.equal(w1.ok, true);
    assert.equal(w2.ok, true);
    assert.equal(w3.ok, false);
    if (!w3.ok) {
      assert.equal(w3.reason, 'ring-full');
    }

    assert.equal(producer.getStats().overflowCount, 1);
    assert.equal(producer.getStats().pendingSlots, 2);

    // Consume oldest slot in FIFO order via readNextAvailable
    let seenVal = 0;
    const first = consumer.readNextAvailable((src, meta) => {
      seenVal = src[0];
      assert.equal(meta.frameNumber, 1);
    });
    assert.ok(first);
    assert.equal(seenVal, 10);

    // Producer can now reuse slot 0 for frame 3
    const w3Retry = producer.tryWriteFrame(3, 0.75, (t) => t.fill(30));
    assert.equal(w3Retry.ok, true);
    if (w3Retry.ok) {
      assert.equal(w3Retry.slotIndex, 0);
    }

    producer.close();
    const afterClose = producer.tryWriteFrame(4, 1, (t) => t.fill(40));
    assert.equal(afterClose.ok, false);
    if (!afterClose.ok) {
      assert.equal(afterClose.reason, 'closed');
    }
  });
});
