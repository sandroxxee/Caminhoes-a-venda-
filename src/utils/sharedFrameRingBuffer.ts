export const RING_HEADER_BYTES = 64; // 16 Int32 header words (cache-line aligned)
export const RING_SLOT_META_INT32S = 4; // frameNumber, progressFixed, slotState, byteLength
export const DEFAULT_MAX_RING_BYTES = 72 * 1024 * 1024; // 72 MiB cap (2x 4K slots ~63.3 MiB, 3x 1440p/1080p slots)

export const RING_SLOT_FREE = 0;
export const RING_SLOT_WRITING = 1;
export const RING_SLOT_READY = 2;
export const RING_SLOT_READING = 3;

const CTRL_WRITE_SEQ = 0;
const CTRL_READ_SEQ = 1;
const CTRL_SLOT_COUNT = 2;
const CTRL_FRAME_WIDTH = 3;
const CTRL_FRAME_HEIGHT = 4;
const CTRL_SLOT_STRIDE_BYTES = 5;
const CTRL_ACTIVE_FLAG = 6;
const CTRL_OVERFLOW_COUNT = 7;

export interface SharedFrameRingDescriptor {
  width: number;
  height: number;
  slotCount: number;
  slotByteStride: number;
  metaOffsetBytes: number;
  dataOffsetBytes: number;
  totalBytes: number;
}

export interface SharedFrameRingWirePayload {
  buffer: SharedArrayBuffer;
  width: number;
  height: number;
  slotCount: number;
}

export interface SharedFrameRingStats {
  writeSeq: number;
  readSeq: number;
  pendingSlots: number;
  slotCount: number;
  width: number;
  height: number;
  slotByteStride: number;
  totalBytes: number;
  active: boolean;
  overflowCount: number;
}

export interface SharedFrameRingSlotMeta {
  slotIndex: number;
  frameNumber: number;
  progress: number;
  byteLength: number;
  writeSeq: number;
}

export interface SharedFrameRingEndpoint {
  readonly descriptor: SharedFrameRingDescriptor;
  readonly buffer: SharedArrayBuffer;
  tryWriteFrame: (
    frameNumber: number,
    progress: number,
    writePixels: (target: Uint8ClampedArray) => void
  ) =>
    | { ok: true; slotIndex: number; writeSeq: number }
    | { ok: false; reason: 'closed' | 'ring-full' };
  consumeSlot: (
    slotIndex: number,
    readPixels: (source: Uint8ClampedArray, meta: SharedFrameRingSlotMeta) => void
  ) => SharedFrameRingSlotMeta | null;
  readNextAvailable: (
    readPixels: (source: Uint8ClampedArray, meta: SharedFrameRingSlotMeta) => void
  ) => SharedFrameRingSlotMeta | null;
  getStats: () => SharedFrameRingStats;
  close: () => void;
}

/**
 * Checks whether SharedArrayBuffer + Atomics are safely usable for zero-copy
 * ring-buffer transfers between Main Thread and Web Worker.
 * In browser environments, browsers require `crossOriginIsolated === true` (COOP/COEP).
 */
export function canUseSharedFrameRingBuffer(env: {
  SharedArrayBuffer?: unknown;
  Atomics?: unknown;
  crossOriginIsolated?: unknown;
  isBrowserContext?: boolean;
} = globalThis as unknown as {
  SharedArrayBuffer?: unknown;
  Atomics?: unknown;
  crossOriginIsolated?: unknown;
  isBrowserContext?: boolean;
}): boolean {
  if (typeof env.SharedArrayBuffer !== 'function') return false;
  if (!env.Atomics || typeof env.Atomics !== 'object') return false;

  const atomicObj = env.Atomics as Record<string, unknown>;
  if (
    typeof atomicObj.load !== 'function' ||
    typeof atomicObj.store !== 'function' ||
    typeof atomicObj.notify !== 'function'
  ) {
    return false;
  }

  const runningInBrowser =
    env.isBrowserContext !== undefined
      ? env.isBrowserContext
      : typeof window !== 'undefined' || typeof env.crossOriginIsolated === 'boolean';

  if (runningInBrowser) {
    return env.crossOriginIsolated === true;
  }

  return true;
}

/**
 * Selects an optimal circular slot count for the target resolution while
 * keeping SharedArrayBuffer memory strictly bounded (e.g., 2 slots at 4K ~63.3 MiB,
 * 3 slots at 1080p ~23.7 MiB).
 */
export function computeRecommendedRingSlots(
  width: number,
  height: number,
  maxBytes = DEFAULT_MAX_RING_BYTES
): number {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const stride = safeW * safeH * 4;
  const budget = Math.max(stride * 2, Math.round(maxBytes));
  const usableBudget = Math.max(stride * 2, budget - RING_HEADER_BYTES - 128);
  const rawSlots = Math.floor(usableBudget / stride);
  return Math.max(2, Math.min(3, rawSlots));
}

export function computeSharedRingLayout(
  width: number,
  height: number,
  slotCount?: number
): SharedFrameRingDescriptor {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const safeSlots = Math.max(
    2,
    Math.min(8, Math.round(slotCount ?? computeRecommendedRingSlots(safeW, safeH)))
  );
  const slotByteStride = safeW * safeH * 4;
  const metaOffsetBytes = RING_HEADER_BYTES;
  const metaByteLength = safeSlots * RING_SLOT_META_INT32S * Int32Array.BYTES_PER_ELEMENT;
  // Align pixel buffer region to 16-byte boundary for SIMD copies
  const dataOffsetBytes = Math.ceil((metaOffsetBytes + metaByteLength) / 16) * 16;
  const totalBytes = dataOffsetBytes + safeSlots * slotByteStride;

  return {
    width: safeW,
    height: safeH,
    slotCount: safeSlots,
    slotByteStride,
    metaOffsetBytes,
    dataOffsetBytes,
    totalBytes,
  };
}

/**
 * Allocates and initializes a circular SharedArrayBuffer frame ring on the Main Thread.
 */
export function createSharedFrameRingBuffer(params: {
  width: number;
  height: number;
  slotCount?: number;
}): {
  buffer: SharedArrayBuffer;
  descriptor: SharedFrameRingDescriptor;
} {
  if (typeof SharedArrayBuffer !== 'function') {
    throw new Error('SharedArrayBuffer indisponível neste ambiente.');
  }

  const descriptor = computeSharedRingLayout(params.width, params.height, params.slotCount);
  const buffer = new SharedArrayBuffer(descriptor.totalBytes);
  const control = new Int32Array(buffer, 0, RING_HEADER_BYTES / 4);
  const slotMeta = new Int32Array(
    buffer,
    descriptor.metaOffsetBytes,
    descriptor.slotCount * RING_SLOT_META_INT32S
  );

  Atomics.store(control, CTRL_WRITE_SEQ, 0);
  Atomics.store(control, CTRL_READ_SEQ, 0);
  Atomics.store(control, CTRL_SLOT_COUNT, descriptor.slotCount);
  Atomics.store(control, CTRL_FRAME_WIDTH, descriptor.width);
  Atomics.store(control, CTRL_FRAME_HEIGHT, descriptor.height);
  Atomics.store(control, CTRL_SLOT_STRIDE_BYTES, descriptor.slotByteStride);
  Atomics.store(control, CTRL_ACTIVE_FLAG, 1);
  Atomics.store(control, CTRL_OVERFLOW_COUNT, 0);

  for (let i = 0; i < descriptor.slotCount; i++) {
    const base = i * RING_SLOT_META_INT32S;
    Atomics.store(slotMeta, base + 0, 0);
    Atomics.store(slotMeta, base + 1, 0);
    Atomics.store(slotMeta, base + 2, RING_SLOT_FREE);
    Atomics.store(slotMeta, base + 3, descriptor.slotByteStride);
  }

  return { buffer, descriptor };
}

/**
 * Attaches a producer/consumer endpoint to an existing SharedArrayBuffer frame ring.
 * Safe to invoke on both Main Thread and Web Worker.
 */
export function attachSharedFrameRingEndpoint(
  buffer: SharedArrayBuffer,
  expected?: { width?: number; height?: number; slotCount?: number }
): SharedFrameRingEndpoint {
  const control = new Int32Array(buffer, 0, RING_HEADER_BYTES / 4);
  const width = Atomics.load(control, CTRL_FRAME_WIDTH);
  const height = Atomics.load(control, CTRL_FRAME_HEIGHT);
  const slotCount = Atomics.load(control, CTRL_SLOT_COUNT);
  const slotByteStride = Atomics.load(control, CTRL_SLOT_STRIDE_BYTES);

  if (width <= 0 || height <= 0 || slotCount < 2 || slotByteStride !== width * height * 4) {
    throw new Error('Cabeçalho inválido no buffer circular SharedArrayBuffer.');
  }
  if (expected?.width && expected.width !== width) {
    throw new Error('Largura incompatível no buffer circular SharedArrayBuffer.');
  }
  if (expected?.height && expected.height !== height) {
    throw new Error('Altura incompatível no buffer circular SharedArrayBuffer.');
  }
  if (expected?.slotCount && expected.slotCount !== slotCount) {
    throw new Error('Quantidade de slots incompatível no buffer circular SharedArrayBuffer.');
  }

  const descriptor = computeSharedRingLayout(width, height, slotCount);
  if (buffer.byteLength < descriptor.totalBytes) {
    throw new Error('SharedArrayBuffer menor que o layout esperado para o ring buffer.');
  }

  const slotMeta = new Int32Array(
    buffer,
    descriptor.metaOffsetBytes,
    descriptor.slotCount * RING_SLOT_META_INT32S
  );

  const slotViews: Uint8ClampedArray[] = [];
  for (let i = 0; i < descriptor.slotCount; i++) {
    slotViews.push(
      new Uint8ClampedArray(
        buffer,
        descriptor.dataOffsetBytes + i * descriptor.slotByteStride,
        descriptor.slotByteStride
      )
    );
  }

  const tryWriteFrame = (
    frameNumber: number,
    progress: number,
    writePixels: (target: Uint8ClampedArray) => void
  ): { ok: true; slotIndex: number; writeSeq: number } | { ok: false; reason: 'closed' | 'ring-full' } => {
    if (Atomics.load(control, CTRL_ACTIVE_FLAG) !== 1) {
      return { ok: false, reason: 'closed' };
    }

    const writeSeq = Atomics.load(control, CTRL_WRITE_SEQ);
    const readSeq = Atomics.load(control, CTRL_READ_SEQ);
    if (writeSeq - readSeq >= descriptor.slotCount) {
      Atomics.add(control, CTRL_OVERFLOW_COUNT, 1);
      return { ok: false, reason: 'ring-full' };
    }

    const slotIndex = writeSeq % descriptor.slotCount;
    const base = slotIndex * RING_SLOT_META_INT32S;
    const prevState = Atomics.compareExchange(
      slotMeta,
      base + 2,
      RING_SLOT_FREE,
      RING_SLOT_WRITING
    );
    if (prevState !== RING_SLOT_FREE) {
      Atomics.add(control, CTRL_OVERFLOW_COUNT, 1);
      return { ok: false, reason: 'ring-full' };
    }

    try {
      writePixels(slotViews[slotIndex]);
      const clampedProgress = Math.max(0, Math.min(1, progress));
      Atomics.store(slotMeta, base + 0, Math.max(0, Math.round(frameNumber)));
      Atomics.store(slotMeta, base + 1, Math.round(clampedProgress * 1_000_000));
      Atomics.store(slotMeta, base + 3, descriptor.slotByteStride);
      Atomics.store(slotMeta, base + 2, RING_SLOT_READY);

      const nextWriteSeq = writeSeq + 1;
      Atomics.store(control, CTRL_WRITE_SEQ, nextWriteSeq);
      Atomics.notify(control, CTRL_WRITE_SEQ, 1);
      return { ok: true, slotIndex, writeSeq: nextWriteSeq };
    } catch (err) {
      Atomics.store(slotMeta, base + 2, RING_SLOT_FREE);
      throw err;
    }
  };

  const consumeSlot = (
    slotIndex: number,
    readPixels: (source: Uint8ClampedArray, meta: SharedFrameRingSlotMeta) => void
  ): SharedFrameRingSlotMeta | null => {
    if (slotIndex < 0 || slotIndex >= descriptor.slotCount) {
      return null;
    }
    const base = slotIndex * RING_SLOT_META_INT32S;
    const prevState = Atomics.compareExchange(
      slotMeta,
      base + 2,
      RING_SLOT_READY,
      RING_SLOT_READING
    );
    if (prevState !== RING_SLOT_READY) {
      return null;
    }

    try {
      const frameNumber = Atomics.load(slotMeta, base + 0);
      const progress = Atomics.load(slotMeta, base + 1) / 1_000_000;
      const byteLength = Atomics.load(slotMeta, base + 3);
      const writeSeq = Atomics.load(control, CTRL_WRITE_SEQ);
      const meta: SharedFrameRingSlotMeta = {
        slotIndex,
        frameNumber,
        progress,
        byteLength,
        writeSeq,
      };
      readPixels(slotViews[slotIndex], meta);
      return meta;
    } finally {
      Atomics.store(slotMeta, base + 2, RING_SLOT_FREE);
      Atomics.add(control, CTRL_READ_SEQ, 1);
      Atomics.notify(control, CTRL_READ_SEQ, 1);
    }
  };

  const readNextAvailable = (
    readPixels: (source: Uint8ClampedArray, meta: SharedFrameRingSlotMeta) => void
  ): SharedFrameRingSlotMeta | null => {
    const readSeq = Atomics.load(control, CTRL_READ_SEQ);
    const writeSeq = Atomics.load(control, CTRL_WRITE_SEQ);
    if (writeSeq <= readSeq) {
      return null;
    }
    const slotIndex = readSeq % descriptor.slotCount;
    return consumeSlot(slotIndex, readPixels);
  };

  const getStats = (): SharedFrameRingStats => {
    const writeSeq = Atomics.load(control, CTRL_WRITE_SEQ);
    const readSeq = Atomics.load(control, CTRL_READ_SEQ);
    return {
      writeSeq,
      readSeq,
      pendingSlots: Math.max(0, writeSeq - readSeq),
      slotCount: descriptor.slotCount,
      width: descriptor.width,
      height: descriptor.height,
      slotByteStride: descriptor.slotByteStride,
      totalBytes: descriptor.totalBytes,
      active: Atomics.load(control, CTRL_ACTIVE_FLAG) === 1,
      overflowCount: Atomics.load(control, CTRL_OVERFLOW_COUNT),
    };
  };

  const close = () => {
    Atomics.store(control, CTRL_ACTIVE_FLAG, 0);
    Atomics.notify(control, CTRL_WRITE_SEQ);
    Atomics.notify(control, CTRL_READ_SEQ);
  };

  return {
    descriptor,
    buffer,
    tryWriteFrame,
    consumeSlot,
    readNextAvailable,
    getStats,
    close,
  };
}
