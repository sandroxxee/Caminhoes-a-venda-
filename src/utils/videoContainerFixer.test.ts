import test from 'node:test';
import assert from 'node:assert/strict';
import { clampFinalizeDurationSec, patchWebmDurationBytes } from './videoContainerFixer';

/**
 * Builds a minimal valid EBML/WebM binary buffer (Header + Segment + Info + dummy Cluster)
 * optionally including an existing TimestampScale and/or Duration element.
 */
function buildMockWebm(options?: {
  timestampScaleNs?: number;
  existingDurationTicks?: number;
  unknownSegmentSize?: boolean;
}): Uint8Array {
  // Minimal EBML header: 1A 45 DF A3, size 5 (0x85), DocType "webm" placeholder bytes
  const ebmlHeader = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x85, 0x42, 0x82, 0x82, 0x77, 0x65]);

  // Build Info payload
  const infoParts: number[] = [];
  if (options?.timestampScaleNs !== undefined) {
    const ts = options.timestampScaleNs;
    // Element 2A D7 B1, size 4 (0x84), uint32 big-endian
    infoParts.push(
      0x2a,
      0xd7,
      0xb1,
      0x84,
      (ts >>> 24) & 0xff,
      (ts >>> 16) & 0xff,
      (ts >>> 8) & 0xff,
      ts & 0xff
    );
  }
  if (options?.existingDurationTicks !== undefined) {
    const durBuf = new ArrayBuffer(8);
    new DataView(durBuf).setFloat64(0, options.existingDurationTicks, false);
    infoParts.push(0x44, 0x89, 0x88, ...new Uint8Array(durBuf));
  }
  // MuxingApp dummy element (4D 80, size 2, "js")
  infoParts.push(0x4d, 0x80, 0x82, 0x6a, 0x73);

  const infoHeader = new Uint8Array([0x15, 0x49, 0xa9, 0x66, 0x80 | infoParts.length]);
  const infoBlock = new Uint8Array(infoHeader.length + infoParts.length);
  infoBlock.set(infoHeader, 0);
  infoBlock.set(infoParts, infoHeader.length);

  // Dummy Cluster element (1F 43 B6 75, size 2, 0x00, 0x01)
  const cluster = new Uint8Array([0x1f, 0x43, 0xb6, 0x75, 0x82, 0x00, 0x01]);

  const segPayloadLen = infoBlock.length + cluster.length;
  const segHeader = options?.unknownSegmentSize
    ? new Uint8Array([0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff])
    : new Uint8Array([0x18, 0x53, 0x80, 0x67, 0x80 | segPayloadLen]);

  const out = new Uint8Array(ebmlHeader.length + segHeader.length + segPayloadLen);
  let off = 0;
  out.set(ebmlHeader, off);
  off += ebmlHeader.length;
  out.set(segHeader, off);
  off += segHeader.length;
  out.set(infoBlock, off);
  off += infoBlock.length;
  out.set(cluster, off);
  return out;
}

function extractDurationFloat64(webm: Uint8Array): number | null {
  for (let i = 0; i < webm.length - 10; i++) {
    if (webm[i] === 0x44 && webm[i + 1] === 0x89 && webm[i + 2] === 0x88) {
      return new DataView(webm.buffer, webm.byteOffset + i + 3, 8).getFloat64(0, false);
    }
  }
  return null;
}

test('patchWebmDurationBytes injects exact Float64 Duration into WebM missing duration metadata', () => {
  const raw = buildMockWebm({ timestampScaleNs: 1_000_000, unknownSegmentSize: true });
  assert.equal(extractDurationFloat64(raw), null);

  const patched = patchWebmDurationBytes(raw, 5000);
  assert.equal(patched.length, raw.length + 11);
  assert.equal(extractDurationFloat64(patched), 5000);

  // Verify Cluster bytes remain intact at the tail
  assert.deepEqual(Array.from(patched.slice(-7)), [0x1f, 0x43, 0xb6, 0x75, 0x82, 0x00, 0x01]);
});

test('patchWebmDurationBytes updates existing Duration element in-place without changing buffer size', () => {
  const raw = buildMockWebm({ timestampScaleNs: 1_000_000, existingDurationTicks: 0 });
  assert.equal(extractDurationFloat64(raw), 0);

  const patched = patchWebmDurationBytes(raw, 8000);
  assert.equal(patched.length, raw.length);
  assert.equal(extractDurationFloat64(patched), 8000);
});

test('patchWebmDurationBytes respects custom TimestampScale', () => {
  const raw = buildMockWebm({ timestampScaleNs: 500_000, unknownSegmentSize: false });
  const patched = patchWebmDurationBytes(raw, 5000);
  // 5000ms = 5_000_000_000 ns / 500_000 ns = 10_000 ticks
  assert.equal(extractDurationFloat64(patched), 10000);
});

test('patchWebmDurationBytes leaves non-WebM buffers untouched', () => {
  const mp4Mock = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);
  const res = patchWebmDurationBytes(mp4Mock, 5000);
  assert.deepEqual(res, mp4Mock);
});

test('clampFinalizeDurationSec bounds duration safely between 2s and 20s', () => {
  assert.equal(clampFinalizeDurationSec(5), 5);
  assert.equal(clampFinalizeDurationSec(10), 10);
  assert.equal(clampFinalizeDurationSec(0.1), 2);
  assert.equal(clampFinalizeDurationSec(999), 20);
  assert.equal(clampFinalizeDurationSec('invalid'), 10);
});
