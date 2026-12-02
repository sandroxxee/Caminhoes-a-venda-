import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKER_OP_FRAME_BITMAP_READY,
  WORKER_OP_FRAME_OFFSCREEN_COMMITTED,
  WORKER_OP_FRAME_RING_READY,
  WORKER_OP_FRAME_TYPED_PIXELS_READY,
  WORKER_OP_RENDER_FRAME,
  WORKER_PACKET_LENGTH,
  isWorkerPacketArray,
  packDepthMapsToTypedArrays,
  readWorkerPacket,
  unpackDepthMapsFromTypedArrays,
  writeWorkerPacket,
} from './workerTypedProtocol';
import type { DepthMapData } from '../services/localDepthService';

describe('workerTypedProtocol', () => {
  it('empacota múltiplos DepthMapData e entradas null em dois TypedArrays contíguos e reconstrói views zero-copy', () => {
    const mapA: DepthMapData = {
      width: 2,
      height: 2,
      values: new Float32Array([0.1, 0.25, 0.75, 1.0]),
      fromNeuralModel: true,
    };
    const mapB: DepthMapData = {
      width: 3,
      height: 1,
      values: new Float32Array([0.4, 0.5, 0.6]),
      fromNeuralModel: false,
    };

    const packed = packDepthMapsToTypedArrays([mapA, null, mapB]);

    assert.equal(packed.count, 3);
    assert.equal(packed.meta.length, 3 * 6);
    assert.equal(packed.values.length, 7);
    assert.equal(
      packed.totalDepthBytes,
      packed.meta.byteLength + packed.values.byteLength
    );

    const unpacked = unpackDepthMapsFromTypedArrays(packed.meta, packed.values);

    assert.equal(unpacked.length, 3);
    assert.ok(unpacked[0]);
    assert.equal(unpacked[1], null);
    assert.ok(unpacked[2]);

    assert.equal(unpacked[0]!.width, 2);
    assert.equal(unpacked[0]!.height, 2);
    assert.equal(unpacked[0]!.fromNeuralModel, true);
    assert.equal(unpacked[0]!.values.buffer, packed.values.buffer);
    assert.deepEqual(
      Array.from(unpacked[0]!.values).map((n) => Number(n.toFixed(4))),
      [0.1, 0.25, 0.75, 1.0]
    );

    assert.equal(unpacked[2]!.width, 3);
    assert.equal(unpacked[2]!.height, 1);
    assert.equal(unpacked[2]!.fromNeuralModel, false);
    assert.equal(unpacked[2]!.values.buffer, packed.values.buffer);
    assert.deepEqual(
      Array.from(unpacked[2]!.values).map((n) => Number(n.toFixed(4))),
      [0.4, 0.5, 0.6]
    );

    // Zero-copy check: mutating packed.values reflects immediately on unpacked subarray views
    packed.values[4] = 0.99;
    assert.ok(Math.abs(unpacked[2]!.values[0] - 0.99) < 1e-6);
  });

  it('lida com metadados vazios, nulos ou fora dos limites com segurança', () => {
    assert.deepEqual(unpackDepthMapsFromTypedArrays(null, null), []);
    assert.deepEqual(
      unpackDepthMapsFromTypedArrays(new Int32Array(0), new Float32Array(0)),
      []
    );

    // Out-of-bounds offset/length must return null instead of throwing
    const badMeta = new Int32Array([1, 2, 2, 1, 10, 4]);
    const smallValues = new Float32Array(4);
    assert.deepEqual(unpackDepthMapsFromTypedArrays(badMeta, smallValues), [null]);

    // Zero/negative dimensions must return null
    const zeroDimMeta = new Int32Array([1, 0, 2, 0, 0, 2]);
    assert.deepEqual(unpackDepthMapsFromTypedArrays(zeroDimMeta, smallValues), [null]);
  });

  it('reutiliza a mesma instância Float64Array in-place no protocolo ping-pong e aloca fallback quando null/detached', () => {
    const packet = new Float64Array(WORKER_PACKET_LENGTH);
    const first = writeWorkerPacket(packet, {
      op: WORKER_OP_RENDER_FRAME,
      jobId: 42,
      frameNumber: 120,
      progress: 0.5,
      slotOrWidth: 3840,
      seqOrHeight: 2160,
    });

    assert.equal(first, packet);
    assert.equal(isWorkerPacketArray(first), true);

    const decodedFirst = readWorkerPacket(first);
    assert.deepEqual(decodedFirst, {
      op: WORKER_OP_RENDER_FRAME,
      jobId: 42,
      frameNumber: 120,
      progress: 0.5,
      slotOrWidth: 3840,
      seqOrHeight: 2160,
    });

    // Reuse same buffer across all opcodes
    for (const op of [
      WORKER_OP_FRAME_OFFSCREEN_COMMITTED,
      WORKER_OP_FRAME_RING_READY,
      WORKER_OP_FRAME_BITMAP_READY,
      WORKER_OP_FRAME_TYPED_PIXELS_READY,
    ]) {
      const reused = writeWorkerPacket(first, {
        op,
        jobId: 43,
        frameNumber: 121,
        progress: 0.75,
        slotOrWidth: 1,
        seqOrHeight: 99,
      });
      assert.equal(reused, packet);
      const decoded = readWorkerPacket(reused);
      assert.equal(decoded.op, op);
      assert.equal(decoded.jobId, 43);
      assert.equal(decoded.frameNumber, 121);
      assert.equal(decoded.slotOrWidth, 1);
      assert.equal(decoded.seqOrHeight, 99);
    }

    // Fallback allocation when null or too short
    const fromNull = writeWorkerPacket(null, {
      op: WORKER_OP_FRAME_RING_READY,
      jobId: 7,
      frameNumber: 1,
      progress: 0,
    });
    assert.equal(fromNull.length, WORKER_PACKET_LENGTH);
    assert.equal(readWorkerPacket(fromNull).jobId, 7);

    assert.equal(isWorkerPacketArray(new Float64Array(2)), false);
    assert.equal(isWorkerPacketArray({ op: 1 }), false);
  });
});
