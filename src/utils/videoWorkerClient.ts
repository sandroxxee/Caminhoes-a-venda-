import type { ColorGradeId, LocalEngineId } from './localVideoEngines';
import type { DepthMapData } from '../services/localDepthService';
import type { LocalVideoOverlayInfo, VideoFrameCompositor } from './videoFrameCompositor';
import type {
  VideoFrameWorkerRequest,
  VideoFrameWorkerResponse,
  WorkerTransferMode,
} from '../workers/videoFrameWorker';
import {
  createVideoTraceId,
  logFrameMemoryTransition,
  logVideoStage,
  summarizeImageBuffers,
} from './videoDebugLogger';
import {
  attachSharedFrameRingEndpoint,
  canUseSharedFrameRingBuffer,
  createSharedFrameRingBuffer,
  type SharedFrameRingDescriptor,
  type SharedFrameRingEndpoint,
  type SharedFrameRingStats,
} from './sharedFrameRingBuffer';
import {
  isWorkerPacketArray,
  packDepthMapsToTypedArrays,
  readWorkerPacket,
  WORKER_OP_FRAME_BITMAP_READY,
  WORKER_OP_FRAME_OFFSCREEN_COMMITTED,
  WORKER_OP_FRAME_RING_READY,
  WORKER_OP_FRAME_TYPED_PIXELS_READY,
  WORKER_OP_RENDER_FRAME,
  WORKER_PACKET_LENGTH,
  writeWorkerPacket,
} from './workerTypedProtocol';

export type { WorkerTransferMode };

export interface WorkerFrameRenderResult {
  transferMode: WorkerTransferMode;
  slotIndex?: number;
  ringStats?: SharedFrameRingStats;
}

export interface VideoFrameWorkerSession {
  stats: VideoFrameCompositor['stats'];
  transferMode: WorkerTransferMode;
  ringDescriptor: SharedFrameRingDescriptor | null;
  renderFrameToContext: (
    ctx: CanvasRenderingContext2D | null,
    width: number,
    height: number,
    frameNumber: number,
    progress: number
  ) => Promise<WorkerFrameRenderResult>;
  dispose: () => void;
}

let nextWorkerJobId = 1;

/**
 * Checks whether the current browser runtime supports dedicated Web Workers
 * with OffscreenCanvas + zero-copy ImageBitmap transfers.
 */
export function canUseVideoFrameWorker(env: {
  Worker?: unknown;
  OffscreenCanvas?: unknown;
  createImageBitmap?: unknown;
} = globalThis as unknown as {
  Worker?: unknown;
  OffscreenCanvas?: unknown;
  createImageBitmap?: unknown;
}): boolean {
  return (
    typeof env.Worker === 'function' &&
    typeof env.OffscreenCanvas === 'function' &&
    typeof env.createImageBitmap === 'function'
  );
}

/**
 * Checks whether the browser supports transferring an HTMLCanvasElement's rendering
 * control directly to an OffscreenCanvas in a Web Worker while capturing a MediaStream
 * straight from the GPU compositor (zero CPU readback / zero pixel copy in 4K).
 */
export function canUseDirectOffscreenCanvasTransfer(env: {
  Worker?: unknown;
  OffscreenCanvas?: unknown;
  HTMLCanvasElement?: unknown;
} = globalThis as unknown as {
  Worker?: unknown;
  OffscreenCanvas?: unknown;
  HTMLCanvasElement?: unknown;
}): boolean {
  const htmlCanvasProto = (
    env.HTMLCanvasElement as { prototype?: Record<string, unknown> } | undefined
  )?.prototype;
  return (
    typeof env.Worker === 'function' &&
    typeof env.OffscreenCanvas === 'function' &&
    typeof htmlCanvasProto?.transferControlToOffscreen === 'function' &&
    (typeof htmlCanvasProto?.captureStream === 'function' ||
      typeof htmlCanvasProto?.mozCaptureStream === 'function')
  );
}

/**
 * Clones DepthMapData buffers before transferring them to a Web Worker so
 * cached depth maps on the main thread are never neutered/detached.
 */
export function cloneDepthMapsForWorkerTransfer(
  depthMaps: ReadonlyArray<DepthMapData | null>
): { cloned: Array<DepthMapData | null>; transferables: Transferable[] } {
  const transferables: Transferable[] = [];
  const cloned = depthMaps.map((dm) => {
    if (!dm) return null;
    const copy = new Float32Array(dm.values);
    transferables.push(copy.buffer);
    return {
      width: dm.width,
      height: dm.height,
      values: copy,
      fromNeuralModel: dm.fromNeuralModel,
    };
  });
  return { cloned, transferables };
}

/**
 * Prevents stacking overlapping worker frame requests while a heavy 4K frame
 * is still being composited off-thread.
 */
export function shouldDispatchWorkerFrame(
  inFlight: boolean,
  isCompleted: boolean
): boolean {
  return !inFlight && !isCompleted;
}

type PendingFramePayload =
  | { kind: 'offscreen-committed' }
  | { kind: 'bitmap'; bitmap: ImageBitmap }
  | { kind: 'shared-ring'; slotIndex: number; writeSeq: number }
  | { kind: 'typed-pixels'; pixels: Uint8ClampedArray; width: number; height: number };

/**
 * Spawns a dedicated module Web Worker for off-main-thread frame composition.
 * When `offscreenCanvas` (obtained via `canvas.transferControlToOffscreen()`) is provided,
 * the Worker renders directly onto the GPU-backed OffscreenCanvas with zero pixel transfers
 * back to the main thread. Otherwise falls back to SharedArrayBuffer ring buffer,
 * ImageBitmap transfers, or ping-pong Uint8ClampedArray buffers.
 */
export async function createVideoFrameWorkerSession(params: {
  images: HTMLImageElement[];
  width: number;
  height: number;
  engineId: LocalEngineId;
  presetId: string;
  colorGrade: ColorGradeId;
  overlay: LocalVideoOverlayInfo;
  isVertical: boolean;
  depthMaps: Array<DepthMapData | null>;
  offscreenCanvas?: OffscreenCanvas;
  traceId?: string;
  debugSampleEveryNFrames?: number;
  initTimeoutMs?: number;
  frameTimeoutMs?: number;
}): Promise<VideoFrameWorkerSession> {
  if (!canUseVideoFrameWorker()) {
    throw new Error('Web Worker / OffscreenCanvas indisponível neste navegador.');
  }

  const jobId = nextWorkerJobId++;
  const traceId = params.traceId || createVideoTraceId('worker');
  const sampleEveryN = Math.max(1, Math.round(params.debugSampleEveryNFrames ?? 15));
  const initTimeoutMs = params.initTimeoutMs ?? 20_000;
  const frameTimeoutMs = params.frameTimeoutMs ?? 10_000;

  const beforeBitmapsSnap = summarizeImageBuffers(
    'worker-client:before-create-bitmaps',
    params.images.map((img, idx) => ({
      label: `htmlImage[${idx}]`,
      width: img.naturalWidth || img.width || params.width,
      height: img.naturalHeight || img.height || params.height,
      bytesPerPixel: 4,
      format: 'RGBA8-dom-image',
    }))
  );

  const bitmaps = await Promise.all(params.images.map((img) => createImageBitmap(img)));

  const afterBitmapsSnap = summarizeImageBuffers('worker-client:after-create-bitmaps', [
    ...beforeBitmapsSnap.items,
    ...bitmaps.map((bmp, idx) => ({
      label: `imageBitmap[${idx}]`,
      width: bmp.width,
      height: bmp.height,
      bytesPerPixel: 4,
      format: 'RGBA8-ImageBitmap',
    })),
  ]);
  logFrameMemoryTransition({
    scope: 'local-render',
    traceId,
    stage: 'worker-client:create-bitmaps',
    before: beforeBitmapsSnap,
    after: afterBitmapsSnap,
    extra: { bitmapsCount: bitmaps.length },
  });

  const beforePackSnap = summarizeImageBuffers(
    'worker-client:before-pack-depth',
    params.depthMaps
      .filter((dm): dm is DepthMapData => Boolean(dm && dm.values))
      .map((dm, idx) => ({
        label: `cachedDepthFloat32[${idx}]`,
        width: dm.width,
        height: dm.height,
        byteLength: dm.values.byteLength,
        format: 'Float32-cached',
      }))
  );

  const packedDepth = packDepthMapsToTypedArrays(params.depthMaps);
  const depthTransferables: Transferable[] =
    packedDepth.totalDepthBytes > 0
      ? [packedDepth.meta.buffer, packedDepth.values.buffer]
      : [];

  if (packedDepth.totalDepthBytes > 0) {
    const afterPackSnap = summarizeImageBuffers('worker-client:after-pack-depth', [
      ...beforePackSnap.items,
      {
        label: 'packedDepthMetaInt32',
        byteLength: packedDepth.meta.byteLength,
        count: packedDepth.count,
        format: 'Int32Array-contiguous',
      },
      {
        label: 'packedDepthValuesFloat32',
        byteLength: packedDepth.values.byteLength,
        count: packedDepth.count,
        format: 'Float32Array-contiguous',
      },
    ]);
    logFrameMemoryTransition({
      scope: 'local-render',
      traceId,
      stage: 'worker-client:pack-depth-typed-arrays',
      before: beforePackSnap,
      after: afterPackSnap,
      extra: {
        transferableTypedBuffers: depthTransferables.length,
        packedDepthBytes: packedDepth.totalDepthBytes,
      },
    });
  }

  const useDirectOffscreen = Boolean(params.offscreenCanvas);
  let ringConsumer: SharedFrameRingEndpoint | null = null;
  let sharedRingPayload:
    | { buffer: SharedArrayBuffer; width: number; height: number; slotCount: number }
    | undefined;

  if (useDirectOffscreen) {
    logVideoStage(
      'local-render',
      traceId,
      'worker-client:direct-offscreen-canvas-enabled',
      {
        dims: `${params.width}x${params.height}`,
        zeroCopyGpuDirect: true,
      },
      'debug'
    );
  } else if (canUseSharedFrameRingBuffer()) {
    try {
      const created = createSharedFrameRingBuffer({
        width: params.width,
        height: params.height,
      });
      ringConsumer = attachSharedFrameRingEndpoint(created.buffer, created.descriptor);
      sharedRingPayload = {
        buffer: created.buffer,
        width: created.descriptor.width,
        height: created.descriptor.height,
        slotCount: created.descriptor.slotCount,
      };
      logVideoStage(
        'local-render',
        traceId,
        'worker-client:ring-buffer-allocated',
        {
          slotCount: created.descriptor.slotCount,
          slotByteStride: created.descriptor.slotByteStride,
          totalRingBytes: created.descriptor.totalBytes,
          totalRingMB: Number((created.descriptor.totalBytes / (1024 * 1024)).toFixed(2)),
          dims: `${params.width}x${params.height}`,
        },
        'debug'
      );
    } catch (ringInitErr: any) {
      logVideoStage(
        'local-render',
        traceId,
        'worker-client:ring-buffer-unavailable-fallback',
        { errorMessage: ringInitErr?.message || String(ringInitErr) },
        'debug'
      );
      ringConsumer = null;
      sharedRingPayload = undefined;
    }
  } else {
    logVideoStage(
      'local-render',
      traceId,
      'worker-client:ring-buffer-skipped',
      {
        hasSharedArrayBuffer: typeof SharedArrayBuffer === 'function',
        crossOriginIsolated:
          typeof crossOriginIsolated === 'boolean' ? crossOriginIsolated : false,
        fallbackMode: 'image-bitmap-typed-packet',
      },
      'debug'
    );
  }

  const worker = new Worker(new URL('../workers/videoFrameWorker.ts', import.meta.url), {
    type: 'module',
  });

  let disposed = false;
  let activeTransferMode: WorkerTransferMode = useDirectOffscreen
    ? 'offscreen-canvas'
    : sharedRingPayload
      ? 'shared-ring-buffer'
      : 'image-bitmap';
  let scratchImageData: ImageData | null = null;
  let reusableCmdPacket: Float64Array | null = new Float64Array(WORKER_PACKET_LENGTH);
  let pendingReturnPixelBuffer: Uint8ClampedArray | null = null;

  let pendingInit: {
    resolve: (result: {
      stats: VideoFrameCompositor['stats'];
      transferMode: WorkerTransferMode;
    }) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  let pendingFrame: {
    frameNumber: number;
    progress: number;
    resolve: (payload: PendingFramePayload) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  const failPending = (err: Error) => {
    if (pendingInit) {
      clearTimeout(pendingInit.timer);
      const p = pendingInit;
      pendingInit = null;
      p.reject(err);
    }
    if (pendingFrame) {
      clearTimeout(pendingFrame.timer);
      const f = pendingFrame;
      pendingFrame = null;
      f.reject(err);
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    logVideoStage(
      'local-render',
      traceId,
      'worker-client:dispose',
      {
        jobId,
        transferMode: activeTransferMode,
        ringStats: ringConsumer ? ringConsumer.getStats() : null,
      },
      'debug'
    );
    failPending(new Error('Web Worker encerrado.'));
    if (ringConsumer) {
      try {
        ringConsumer.close();
      } catch {
        // ignore
      }
      ringConsumer = null;
    }
    scratchImageData = null;
    reusableCmdPacket = null;
    pendingReturnPixelBuffer = null;
    try {
      const disposeMsg: VideoFrameWorkerRequest = { type: 'dispose', jobId };
      worker.postMessage(disposeMsg);
    } catch {
      // ignore
    }
    worker.terminate();
  };

  worker.onerror = (ev) => {
    const err = new Error(ev.message || 'Erro interno no Web Worker de renderização.');
    failPending(err);
    dispose();
  };

  worker.onmessageerror = () => {
    const err = new Error('Falha ao desserializar mensagem do Web Worker de vídeo.');
    failPending(err);
    dispose();
  };

  const resolveTypedFrameAck = (
    packet: Float64Array,
    attachment?: ImageBitmap | Uint8ClampedArray
  ) => {
    reusableCmdPacket = packet;
    if (!pendingFrame) {
      if (attachment && 'close' in attachment && typeof attachment.close === 'function') {
        attachment.close();
      }
      return;
    }

    const decoded = readWorkerPacket(packet);
    if (decoded.jobId !== jobId) return;

    clearTimeout(pendingFrame.timer);
    const f = pendingFrame;
    pendingFrame = null;

    if (decoded.op === WORKER_OP_FRAME_OFFSCREEN_COMMITTED) {
      f.resolve({ kind: 'offscreen-committed' });
      return;
    }

    if (decoded.op === WORKER_OP_FRAME_RING_READY) {
      f.resolve({
        kind: 'shared-ring',
        slotIndex: decoded.slotOrWidth,
        writeSeq: decoded.seqOrHeight,
      });
      return;
    }

    if (decoded.op === WORKER_OP_FRAME_BITMAP_READY && attachment && 'close' in attachment) {
      if (
        f.frameNumber === 1 ||
        f.progress >= 0.999 ||
        f.frameNumber % sampleEveryN === 0
      ) {
        const receivedSnap = summarizeImageBuffers('worker-client:frame-received', [
          {
            label: 'receivedFrameImageBitmap',
            width: attachment.width,
            height: attachment.height,
            bytesPerPixel: 4,
            format: 'RGBA8-ImageBitmap-typed-ack',
          },
        ]);
        logVideoStage(
          'local-render',
          traceId,
          'worker-client:frame-received',
          {
            frameNumber: f.frameNumber,
            progress: Number(f.progress.toFixed(4)),
            typedPacketBytes: packet.byteLength,
            bufferAfter: receivedSnap,
          },
          'debug'
        );
      }
      f.resolve({ kind: 'bitmap', bitmap: attachment });
      return;
    }

    if (
      decoded.op === WORKER_OP_FRAME_TYPED_PIXELS_READY &&
      attachment instanceof Uint8ClampedArray
    ) {
      f.resolve({
        kind: 'typed-pixels',
        pixels: attachment,
        width: decoded.slotOrWidth,
        height: decoded.seqOrHeight,
      });
    }
  };

  worker.onmessage = (ev: MessageEvent<VideoFrameWorkerResponse>) => {
    const data = ev.data;

    // Hot-loop fast path 1: direct Float64Array ack (SharedArrayBuffer mode)
    if (isWorkerPacketArray(data)) {
      resolveTypedFrameAck(data);
      return;
    }

    // Hot-loop fast path 2: tuple [Float64Array ack, ImageBitmap | Uint8ClampedArray]
    if (Array.isArray(data) && isWorkerPacketArray(data[0])) {
      resolveTypedFrameAck(data[0], data[1]);
      return;
    }

    if (!data || typeof data !== 'object' || !('type' in data) || data.jobId !== jobId) {
      return;
    }

    if (data.type === 'debug-log') {
      logVideoStage('local-render', traceId, data.stage, data.meta, 'debug');
      return;
    }

    if (data.type === 'error') {
      failPending(new Error(data.message || 'Erro no Web Worker de vídeo.'));
      return;
    }

    if (data.type === 'ready' && pendingInit) {
      clearTimeout(pendingInit.timer);
      const p = pendingInit;
      pendingInit = null;
      p.resolve({ stats: data.stats, transferMode: data.transferMode });
    }
  };

  const beforeTransferInitSnap = summarizeImageBuffers('worker-client:before-init-transfer', [
    ...bitmaps.map((bmp, idx) => ({
      label: `imageBitmap[${idx}]`,
      width: bmp.width,
      height: bmp.height,
      bytesPerPixel: 4,
      format: 'RGBA8-ImageBitmap',
    })),
    ...(packedDepth.totalDepthBytes > 0
      ? [
          {
            label: 'packedDepthMetaInt32',
            byteLength: packedDepth.meta.byteLength,
            count: packedDepth.count,
            format: 'Int32Array',
          },
          {
            label: 'packedDepthValuesFloat32',
            byteLength: packedDepth.values.byteLength,
            count: packedDepth.count,
            format: 'Float32Array',
          },
        ]
      : []),
  ]);

  const initResult = await new Promise<{
    stats: VideoFrameCompositor['stats'];
    transferMode: WorkerTransferMode;
  }>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingInit = null;
      reject(new Error('Tempo limite ao inicializar Web Worker de frames.'));
    }, initTimeoutMs);

    pendingInit = { resolve, reject, timer };

    const buildInitMsg = (includeSharedRing: boolean): VideoFrameWorkerRequest => ({
      type: 'init',
      jobId,
      traceId,
      debugSampleEveryNFrames: sampleEveryN,
      bitmaps,
      width: params.width,
      height: params.height,
      engineId: params.engineId,
      presetId: params.presetId,
      colorGrade: params.colorGrade,
      overlay: params.overlay,
      isVertical: params.isVertical,
      depthMeta: packedDepth.meta,
      depthValues: packedDepth.values,
      ...(params.offscreenCanvas ? { offscreenCanvas: params.offscreenCanvas } : {}),
      ...(includeSharedRing && sharedRingPayload
        ? { sharedFrameRing: sharedRingPayload }
        : {}),
    });

    try {
      const transferList: Transferable[] = [
        ...bitmaps,
        ...depthTransferables,
        ...(params.offscreenCanvas ? [params.offscreenCanvas] : []),
      ];
      try {
        worker.postMessage(buildInitMsg(!useDirectOffscreen), transferList);
      } catch (postErr) {
        if (sharedRingPayload && !useDirectOffscreen) {
          logVideoStage(
            'local-render',
            traceId,
            'worker-client:ring-postmessage-fallback',
            {
              errorMessage: postErr instanceof Error ? postErr.message : String(postErr),
            },
            'warn'
          );
          ringConsumer?.close();
          ringConsumer = null;
          sharedRingPayload = undefined;
          worker.postMessage(buildInitMsg(false), transferList);
        } else {
          throw postErr;
        }
      }

      const afterTransferInitSnap = summarizeImageBuffers('worker-client:after-init-transfer', [
        {
          label: 'mainThreadTransferredBuffersDetached',
          width: 0,
          height: 0,
          byteLength: 0,
          count: 0,
          format: 'neutered-on-main',
        },
      ]);
      logFrameMemoryTransition({
        scope: 'local-render',
        traceId,
        stage: 'worker-client:init-transferred',
        before: beforeTransferInitSnap,
        after: afterTransferInitSnap,
        extra: {
          transferredBitmaps: bitmaps.length,
          transferredDepthTypedBuffers: depthTransferables.length,
          packedDepthBytes: packedDepth.totalDepthBytes,
          typedProtocolEnabled: true,
          offscreenCanvasTransferred: useDirectOffscreen,
          sharedRingEnabled: Boolean(sharedRingPayload),
          sharedRingTotalBytes: ringConsumer?.descriptor.totalBytes ?? 0,
        },
      });
    } catch (err: any) {
      clearTimeout(timer);
      pendingInit = null;
      for (const bmp of bitmaps) {
        try {
          bmp.close();
        } catch {
          // ignore
        }
      }
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  }).catch((err) => {
    dispose();
    throw err;
  });

  activeTransferMode = initResult.transferMode;
  if (activeTransferMode !== 'shared-ring-buffer' && ringConsumer) {
    ringConsumer.close();
    ringConsumer = null;
  }

  const requestWorkerFrame = (
    frameNumber: number,
    progress: number
  ): Promise<PendingFramePayload> => {
    if (disposed) {
      return Promise.reject(new Error('Web Worker já foi encerrado.'));
    }
    if (pendingFrame) {
      return Promise.reject(new Error('Já existe um frame em processamento no Web Worker.'));
    }
    return new Promise<PendingFramePayload>((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingFrame = null;
        reject(new Error(`Timeout ao renderizar frame #${frameNumber} no Web Worker.`));
      }, frameTimeoutMs);

      pendingFrame = { frameNumber, progress, resolve, reject, timer };

      const packet = writeWorkerPacket(reusableCmdPacket, {
        op: WORKER_OP_RENDER_FRAME,
        jobId,
        frameNumber,
        progress,
      });
      reusableCmdPacket = null;

      if (pendingReturnPixelBuffer && pendingReturnPixelBuffer.byteLength > 0) {
        const returned = pendingReturnPixelBuffer;
        pendingReturnPixelBuffer = null;
        worker.postMessage([packet, returned], [packet.buffer, returned.buffer]);
        return;
      }

      worker.postMessage(packet, [packet.buffer]);
    });
  };

  const renderFrameToContext = async (
    ctx: CanvasRenderingContext2D | null,
    width: number,
    height: number,
    frameNumber: number,
    progress: number
  ): Promise<WorkerFrameRenderResult> => {
    const payload = await requestWorkerFrame(frameNumber, progress);
    const shouldDebugBlit =
      frameNumber === 1 || progress >= 0.999 || frameNumber % sampleEveryN === 0;

    if (payload.kind === 'offscreen-committed') {
      if (shouldDebugBlit) {
        logVideoStage(
          'local-render',
          traceId,
          'worker-client:frame-offscreen-gpu-committed',
          {
            frameNumber,
            progress: Number(progress.toFixed(4)),
            dims: `${width}x${height}`,
            typedPacketBytes: WORKER_PACKET_LENGTH * 8,
            zeroMainThreadBlit: true,
          },
          'debug'
        );
      }
      return { transferMode: 'offscreen-canvas' };
    }

    if (!ctx) {
      throw new Error('Contexto Canvas 2D do thread principal indisponível para fallback.');
    }

    if (payload.kind === 'shared-ring') {
      if (!ringConsumer) {
        throw new Error(
          'Consumidor do buffer circular SharedArrayBuffer não inicializado no thread principal.'
        );
      }
      if (
        !scratchImageData ||
        scratchImageData.width !== width ||
        scratchImageData.height !== height
      ) {
        scratchImageData = ctx.createImageData(width, height);
      }
      const scratch = scratchImageData;
      const consumed = ringConsumer.consumeSlot(payload.slotIndex, (sourceBytes) => {
        scratch.data.set(sourceBytes);
        ctx.putImageData(scratch, 0, 0);
      });

      if (!consumed) {
        throw new Error(
          `Slot #${payload.slotIndex} do buffer circular SharedArrayBuffer não está pronto para leitura.`
        );
      }

      const ringStats = ringConsumer.getStats();
      if (shouldDebugBlit) {
        const ringSnap = summarizeImageBuffers('worker-client:ring-slot-blit', [
          {
            label: `sharedRingSlot[${payload.slotIndex}/${ringStats.slotCount}]`,
            width,
            height,
            byteLength: ringStats.slotByteStride,
            format: 'RGBA8-SharedArrayBuffer-reused',
          },
          {
            label: 'reusableScratchImageData',
            width,
            height,
            byteLength: scratch.data.byteLength,
            format: 'RGBA8-reused-scratch',
          },
        ]);
        logFrameMemoryTransition({
          scope: 'local-render',
          traceId,
          stage: 'worker-client:frame-ring-blit',
          before: ringSnap,
          after: ringSnap,
          extra: {
            frameNumber,
            progress: Number(progress.toFixed(4)),
            slotIndex: payload.slotIndex,
            writeSeq: ringStats.writeSeq,
            readSeq: ringStats.readSeq,
            overflowCount: ringStats.overflowCount,
            typedPacketBytes: WORKER_PACKET_LENGTH * 8,
          },
        });
      }

      return {
        transferMode: 'shared-ring-buffer',
        slotIndex: payload.slotIndex,
        ringStats,
      };
    }

    if (payload.kind === 'typed-pixels') {
      if (
        !scratchImageData ||
        scratchImageData.width !== payload.width ||
        scratchImageData.height !== payload.height
      ) {
        scratchImageData = ctx.createImageData(payload.width, payload.height);
      }
      scratchImageData.data.set(payload.pixels);
      ctx.putImageData(scratchImageData, 0, 0);
      // Queue pixel buffer to be transferred back to Worker on next frame (zero GC churn)
      pendingReturnPixelBuffer = payload.pixels;

      if (shouldDebugBlit) {
        const typedSnap = summarizeImageBuffers('worker-client:typed-pixels-blit', [
          {
            label: 'pingPongUint8ClampedArray',
            width: payload.width,
            height: payload.height,
            byteLength: payload.pixels.byteLength,
            format: 'RGBA8-Uint8ClampedArray-recycled',
          },
        ]);
        logFrameMemoryTransition({
          scope: 'local-render',
          traceId,
          stage: 'worker-client:frame-typed-pixels-blit',
          before: typedSnap,
          after: typedSnap,
          extra: {
            frameNumber,
            progress: Number(progress.toFixed(4)),
            typedPacketBytes: WORKER_PACKET_LENGTH * 8,
          },
        });
      }

      return { transferMode: 'typed-array-pool' };
    }

    const beforeBlitSnap = shouldDebugBlit
      ? summarizeImageBuffers('render:before-bitmap-blit', [
          {
            label: 'workerFrameBitmapRGBA',
            width: payload.bitmap.width,
            height: payload.bitmap.height,
            bytesPerPixel: 4,
            format: 'RGBA8-ImageBitmap',
          },
          {
            label: 'captureCanvasRGBA',
            width,
            height,
            bytesPerPixel: 4,
            format: 'RGBA8-capture',
          },
        ])
      : null;

    try {
      ctx.drawImage(payload.bitmap, 0, 0, width, height);
    } finally {
      payload.bitmap.close();
    }

    if (shouldDebugBlit && beforeBlitSnap) {
      logFrameMemoryTransition({
        scope: 'local-render',
        traceId,
        stage: 'render:frame-blit-and-bitmap-release',
        before: beforeBlitSnap,
        after: summarizeImageBuffers('render:after-bitmap-closed', [
          {
            label: 'workerFrameBitmapClosed',
            width: 0,
            height: 0,
            byteLength: 0,
            count: 0,
            format: 'closed',
          },
          {
            label: 'captureCanvasRGBA',
            width,
            height,
            bytesPerPixel: 4,
            format: 'RGBA8-capture',
          },
        ]),
        extra: { frameNumber, progress: Number(progress.toFixed(4)) },
      });
    }

    return { transferMode: 'image-bitmap' };
  };

  return {
    stats: initResult.stats,
    transferMode: activeTransferMode,
    ringDescriptor: ringConsumer?.descriptor ?? null,
    renderFrameToContext,
    dispose,
  };
}
