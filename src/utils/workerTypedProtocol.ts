import type { DepthMapData } from '../services/localDepthService';

export const WORKER_PACKET_LENGTH = 6;

export const WORKER_OP_RENDER_FRAME = 1;
export const WORKER_OP_FRAME_RING_READY = 2;
export const WORKER_OP_FRAME_BITMAP_READY = 3;
export const WORKER_OP_FRAME_TYPED_PIXELS_READY = 4;
export const WORKER_OP_FRAME_OFFSCREEN_COMMITTED = 5;

const IDX_OP = 0;
const IDX_JOB_ID = 1;
const IDX_FRAME_NUMBER = 2;
const IDX_PROGRESS = 3;
const IDX_SLOT_OR_WIDTH = 4;
const IDX_SEQ_OR_HEIGHT = 5;

const DEPTH_META_STRIDE = 6; // [presentFlag, width, height, fromNeuralFlag, offsetFloats, lengthFloats]

export interface PackedDepthMapsPayload {
  meta: Int32Array;
  values: Float32Array;
  count: number;
  totalDepthBytes: number;
}

export interface DecodedWorkerPacket {
  op: number;
  jobId: number;
  frameNumber: number;
  progress: number;
  slotOrWidth: number;
  seqOrHeight: number;
}

/**
 * Packs an array of DepthMapData grids into two contiguous TypedArrays
 * (Int32Array metadata table + single Float32Array pixel-depth buffer) so
 * Worker initialization avoids cloning JS wrapper objects and multiple ArrayBuffers.
 */
export function packDepthMapsToTypedArrays(
  depthMaps: ReadonlyArray<DepthMapData | null>
): PackedDepthMapsPayload {
  const count = depthMaps.length;
  const meta = new Int32Array(count * DEPTH_META_STRIDE);

  let totalFloats = 0;
  for (let i = 0; i < count; i++) {
    const dm = depthMaps[i];
    if (dm && dm.values && dm.values.length > 0) {
      totalFloats += dm.values.length;
    }
  }

  const values = new Float32Array(totalFloats);
  let cursor = 0;

  for (let i = 0; i < count; i++) {
    const dm = depthMaps[i];
    const base = i * DEPTH_META_STRIDE;
    if (!dm || !dm.values || dm.values.length === 0) {
      meta[base + 0] = 0;
      meta[base + 1] = 0;
      meta[base + 2] = 0;
      meta[base + 3] = 0;
      meta[base + 4] = 0;
      meta[base + 5] = 0;
      continue;
    }

    const len = dm.values.length;
    values.set(dm.values, cursor);
    meta[base + 0] = 1;
    meta[base + 1] = Math.max(0, Math.round(dm.width));
    meta[base + 2] = Math.max(0, Math.round(dm.height));
    meta[base + 3] = dm.fromNeuralModel ? 1 : 0;
    meta[base + 4] = cursor;
    meta[base + 5] = len;
    cursor += len;
  }

  return {
    meta,
    values,
    count,
    totalDepthBytes: meta.byteLength + values.byteLength,
  };
}

/**
 * Reconstructs DepthMapData views in the Web Worker using zero-copy `.subarray()`
 * slices over the single transferred Float32Array buffer.
 */
export function unpackDepthMapsFromTypedArrays(
  meta: Int32Array | null | undefined,
  values: Float32Array | null | undefined
): Array<DepthMapData | null> {
  if (!meta || meta.length === 0 || !values) {
    return [];
  }

  const count = Math.floor(meta.length / DEPTH_META_STRIDE);
  const out: Array<DepthMapData | null> = new Array(count);

  for (let i = 0; i < count; i++) {
    const base = i * DEPTH_META_STRIDE;
    const present = meta[base + 0] === 1;
    if (!present) {
      out[i] = null;
      continue;
    }
    const width = meta[base + 1];
    const height = meta[base + 2];
    const fromNeuralModel = meta[base + 3] === 1;
    const offset = meta[base + 4];
    const len = meta[base + 5];

    if (
      width <= 0 ||
      height <= 0 ||
      offset < 0 ||
      len <= 0 ||
      offset + len > values.length
    ) {
      out[i] = null;
      continue;
    }

    out[i] = {
      width,
      height,
      values: values.subarray(offset, offset + len),
      fromNeuralModel,
    };
  }

  return out;
}

/**
 * Encodes a binary command or ack directly into a reusable Float64Array packet,
 * eliminating per-frame JS object allocation and structured-clone key serialization.
 */
export function writeWorkerPacket(
  target: Float64Array | null | undefined,
  params: {
    op: number;
    jobId: number;
    frameNumber: number;
    progress: number;
    slotOrWidth?: number;
    seqOrHeight?: number;
  }
): Float64Array {
  const packet =
    target && target.length >= WORKER_PACKET_LENGTH && target.byteLength > 0
      ? target
      : new Float64Array(WORKER_PACKET_LENGTH);
  packet[IDX_OP] = params.op;
  packet[IDX_JOB_ID] = params.jobId;
  packet[IDX_FRAME_NUMBER] = params.frameNumber;
  packet[IDX_PROGRESS] = params.progress;
  packet[IDX_SLOT_OR_WIDTH] = params.slotOrWidth ?? 0;
  packet[IDX_SEQ_OR_HEIGHT] = params.seqOrHeight ?? 0;
  return packet;
}

export function isWorkerPacketArray(value: unknown): value is Float64Array {
  return value instanceof Float64Array && value.length >= WORKER_PACKET_LENGTH;
}

export function readWorkerPacket(packet: Float64Array): DecodedWorkerPacket {
  return {
    op: packet[IDX_OP],
    jobId: packet[IDX_JOB_ID],
    frameNumber: packet[IDX_FRAME_NUMBER],
    progress: packet[IDX_PROGRESS],
    slotOrWidth: packet[IDX_SLOT_OR_WIDTH],
    seqOrHeight: packet[IDX_SEQ_OR_HEIGHT],
  };
}
