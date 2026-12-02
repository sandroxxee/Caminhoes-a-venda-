import type { ColorGradeId, LocalEngineId } from '../utils/localVideoEngines';
import type { DepthMapData } from '../services/localDepthService';
import {
  createVideoFrameCompositor,
  type LocalVideoOverlayInfo,
  type VideoFrameCompositor,
} from '../utils/videoFrameCompositor';
import { releaseCanvasMemory } from '../utils/memoryOptimization';
import {
  getJsHeapSnapshotMb,
  summarizeImageBuffers,
  type ImageBufferDescriptor,
} from '../utils/videoDebugLogger';
import {
  attachSharedFrameRingEndpoint,
  type SharedFrameRingEndpoint,
  type SharedFrameRingWirePayload,
} from '../utils/sharedFrameRingBuffer';
import {
  isWorkerPacketArray,
  readWorkerPacket,
  unpackDepthMapsFromTypedArrays,
  WORKER_OP_FRAME_BITMAP_READY,
  WORKER_OP_FRAME_OFFSCREEN_COMMITTED,
  WORKER_OP_FRAME_RING_READY,
  WORKER_OP_FRAME_TYPED_PIXELS_READY,
  WORKER_OP_RENDER_FRAME,
  writeWorkerPacket,
} from '../utils/workerTypedProtocol';

export type WorkerTransferMode =
  | 'offscreen-canvas'
  | 'shared-ring-buffer'
  | 'image-bitmap'
  | 'typed-array-pool';

export type VideoFrameWorkerRequest =
  | Float64Array
  | [Float64Array, Uint8ClampedArray]
  | {
      type: 'init';
      jobId: number;
      traceId?: string;
      debugSampleEveryNFrames?: number;
      bitmaps: ImageBitmap[];
      width: number;
      height: number;
      engineId: LocalEngineId;
      presetId: string;
      colorGrade: ColorGradeId;
      overlay: LocalVideoOverlayInfo;
      isVertical: boolean;
      depthMeta?: Int32Array;
      depthValues?: Float32Array;
      depthMaps?: Array<DepthMapData | null>;
      sharedFrameRing?: SharedFrameRingWirePayload;
      offscreenCanvas?: OffscreenCanvas;
    }
  | {
      type: 'render-frame';
      jobId: number;
      frameNumber: number;
      progress: number;
    }
  | {
      type: 'dispose';
      jobId: number;
    };

export type VideoFrameWorkerResponse =
  | Float64Array
  | [Float64Array, ImageBitmap]
  | [Float64Array, Uint8ClampedArray]
  | {
      type: 'ready';
      jobId: number;
      stats: VideoFrameCompositor['stats'];
      transferMode: WorkerTransferMode;
    }
  | {
      type: 'debug-log';
      jobId: number;
      stage: string;
      meta: Record<string, unknown>;
    }
  | {
      type: 'error';
      jobId: number;
      message: string;
    };

interface WorkerGlobalScopeLike {
  onmessage: ((ev: MessageEvent<VideoFrameWorkerRequest>) => void) | null;
  postMessage: (msg: VideoFrameWorkerResponse, transfer?: Transferable[]) => void;
}

const workerScope = globalThis as unknown as WorkerGlobalScopeLike;

let activeJobId: number | null = null;
let activeTraceId: string | undefined;
let activeSampleEveryN = 15;
let compositor: VideoFrameCompositor | null = null;
let outputCanvas: OffscreenCanvas | null = null;
let outputCtx: OffscreenCanvasRenderingContext2D | null = null;
let ringEndpoint: SharedFrameRingEndpoint | null = null;
let recycledPixelBuffer: Uint8ClampedArray | null = null;
let isDirectOffscreenCanvas = false;

function emitWorkerDebug(jobId: number, stage: string, meta: Record<string, unknown>) {
  try {
    workerScope.postMessage({
      type: 'debug-log',
      jobId,
      stage,
      meta,
    });
  } catch {
    // ignore debug telemetry failure
  }
}

function cleanupActiveJob() {
  const closingJobId = activeJobId;
  const hadCompositor = Boolean(compositor);
  const canvasW = outputCanvas?.width || 0;
  const canvasH = outputCanvas?.height || 0;

  if (compositor) {
    try {
      compositor.dispose();
    } catch {
      // ignore cleanup errors
    }
    compositor = null;
  }
  if (ringEndpoint) {
    try {
      ringEndpoint.close();
    } catch {
      // ignore ring cleanup errors
    }
    ringEndpoint = null;
  }
  recycledPixelBuffer = null;
  isDirectOffscreenCanvas = false;
  releaseCanvasMemory(outputCanvas);
  outputCanvas = null;
  outputCtx = null;
  activeJobId = null;
  activeTraceId = undefined;

  if (closingJobId !== null && (hadCompositor || (canvasW > 0 && canvasH > 0))) {
    const before = summarizeImageBuffers('worker:before-cleanup', [
      {
        label: 'workerOutputOffscreenCanvasRGBA',
        width: canvasW,
        height: canvasH,
        bytesPerPixel: 4,
        format: 'RGBA8-offscreen',
      },
    ]);
    const after = summarizeImageBuffers('worker:after-cleanup', [
      {
        label: 'workerOutputOffscreenCanvasReleased',
        width: 0,
        height: 0,
        byteLength: 0,
        count: 0,
        format: 'released',
      },
    ]);
    const jsHeap = getJsHeapSnapshotMb();
    emitWorkerDebug(closingJobId, 'worker:cleanup', {
      memoryDeltaBytes: after.totalBytes - before.totalBytes,
      bufferBefore: before,
      bufferAfter: after,
      ...(jsHeap ? { jsHeap } : {}),
    });
  }
}

function handleRenderFrame(
  jobId: number,
  frameNumber: number,
  progress: number,
  reusablePacket: Float64Array | null
) {
  if (activeJobId !== jobId || !compositor || !outputCanvas || !outputCtx) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: 'Sessão de renderização do Web Worker expirada ou não inicializada.',
    });
    return;
  }

  try {
    compositor.drawFrameAt(outputCtx, progress, frameNumber);
    const shouldLogTransfer =
      frameNumber === 1 || progress >= 0.999 || frameNumber % activeSampleEveryN === 0;

    if (isDirectOffscreenCanvas) {
      const ctxWithCommit = outputCtx as unknown as { commit?: () => void };
      if (typeof ctxWithCommit.commit === 'function') {
        try {
          ctxWithCommit.commit();
        } catch {
          // commit() is deprecated/optional in modern Chromium; task completion auto-commits
        }
      }

      if (shouldLogTransfer) {
        const gpuSnap = summarizeImageBuffers('worker:offscreen-gpu-surface', [
          {
            label: 'transferredOffscreenCanvasGPU',
            width: outputCanvas.width,
            height: outputCanvas.height,
            bytesPerPixel: 4,
            format: 'RGBA8-GPU-OffscreenCanvas',
          },
        ]);
        const jsHeap = getJsHeapSnapshotMb();
        emitWorkerDebug(jobId, 'worker:frame-offscreen-commit', {
          frameNumber,
          progress: Number(progress.toFixed(4)),
          typedPacketBytes: 48,
          memoryDeltaBytes: 0,
          gpuDirect: true,
          bufferBefore: gpuSnap,
          bufferAfter: gpuSnap,
          ...(jsHeap ? { jsHeap } : {}),
        });
      }

      const ack = writeWorkerPacket(reusablePacket, {
        op: WORKER_OP_FRAME_OFFSCREEN_COMMITTED,
        jobId,
        frameNumber,
        progress,
      });
      workerScope.postMessage(ack, [ack.buffer]);
      return;
    }

    if (ringEndpoint) {
      const frameImageData = outputCtx.getImageData(
        0,
        0,
        outputCanvas.width,
        outputCanvas.height
      );
      const writeRes = ringEndpoint.tryWriteFrame(
        frameNumber,
        progress,
        (targetSlotView) => {
          targetSlotView.set(frameImageData.data);
        }
      );

      if (writeRes.ok) {
        if (shouldLogTransfer) {
          const ringStats = ringEndpoint.getStats();
          const ringSnap = summarizeImageBuffers('worker:shared-ring-slot', [
            {
              label: `sharedRingSlot[${writeRes.slotIndex}/${ringStats.slotCount}]`,
              width: outputCanvas.width,
              height: outputCanvas.height,
              byteLength: ringStats.slotByteStride,
              format: 'RGBA8-SharedArrayBuffer-reused',
            },
          ]);
          const jsHeap = getJsHeapSnapshotMb();
          emitWorkerDebug(jobId, 'worker:frame-ring-write', {
            frameNumber,
            progress: Number(progress.toFixed(4)),
            slotIndex: writeRes.slotIndex,
            writeSeq: writeRes.writeSeq,
            pendingSlots: ringStats.pendingSlots,
            overflowCount: ringStats.overflowCount,
            typedPacketBytes: 48,
            memoryDeltaBytes: 0,
            bufferBefore: ringSnap,
            bufferAfter: ringSnap,
            ...(jsHeap ? { jsHeap } : {}),
          });
        }

        const ack = writeWorkerPacket(reusablePacket, {
          op: WORKER_OP_FRAME_RING_READY,
          jobId,
          frameNumber,
          progress,
          slotOrWidth: writeRes.slotIndex,
          seqOrHeight: writeRes.writeSeq,
        });
        workerScope.postMessage(ack, [ack.buffer]);
        return;
      }
    }

    if (typeof outputCanvas.transferToImageBitmap === 'function') {
      const beforeTransferSnap = shouldLogTransfer
        ? summarizeImageBuffers('worker:before-transfer-to-bitmap', [
            {
              label: 'workerOutputOffscreenCanvasRGBA',
              width: outputCanvas.width,
              height: outputCanvas.height,
              bytesPerPixel: 4,
              format: 'RGBA8-offscreen',
            },
          ])
        : null;

      const bitmap = outputCanvas.transferToImageBitmap();

      if (shouldLogTransfer && beforeTransferSnap) {
        const afterTransferSnap = summarizeImageBuffers('worker:after-transfer-to-bitmap', [
          {
            label: 'transferredOutputImageBitmap',
            width: bitmap.width,
            height: bitmap.height,
            bytesPerPixel: 4,
            format: 'RGBA8-ImageBitmap-transferred',
          },
        ]);
        const jsHeap = getJsHeapSnapshotMb();
        emitWorkerDebug(jobId, 'worker:frame-transfer', {
          frameNumber,
          progress: Number(progress.toFixed(4)),
          typedPacketBytes: 48,
          memoryDeltaBytes: afterTransferSnap.totalBytes - beforeTransferSnap.totalBytes,
          bufferBefore: beforeTransferSnap,
          bufferAfter: afterTransferSnap,
          ...(jsHeap ? { jsHeap } : {}),
        });
      }

      const ack = writeWorkerPacket(reusablePacket, {
        op: WORKER_OP_FRAME_BITMAP_READY,
        jobId,
        frameNumber,
        progress,
      });
      workerScope.postMessage([ack, bitmap], [ack.buffer, bitmap]);
      return;
    }

    // Zero-serialization TypedArray ping-pong fallback when transferToImageBitmap is unavailable
    const frameImageData = outputCtx.getImageData(
      0,
      0,
      outputCanvas.width,
      outputCanvas.height
    );
    const expectedBytes = frameImageData.data.byteLength;
    let outBytes =
      recycledPixelBuffer &&
      recycledPixelBuffer.byteLength === expectedBytes &&
      recycledPixelBuffer.buffer.byteLength === expectedBytes
        ? recycledPixelBuffer
        : new Uint8ClampedArray(expectedBytes);
    recycledPixelBuffer = null;
    outBytes.set(frameImageData.data);

    const ack = writeWorkerPacket(reusablePacket, {
      op: WORKER_OP_FRAME_TYPED_PIXELS_READY,
      jobId,
      frameNumber,
      progress,
      slotOrWidth: outputCanvas.width,
      seqOrHeight: outputCanvas.height,
    });
    workerScope.postMessage([ack, outBytes], [ack.buffer, outBytes.buffer]);
  } catch (err: any) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: err?.message || 'Erro ao processar frame no Web Worker.',
    });
  }
}

workerScope.onmessage = (event: MessageEvent<VideoFrameWorkerRequest>) => {
  const msg = event.data;

  // Hot-loop fast path: direct binary Float64Array packet (zero JS object serialization)
  if (isWorkerPacketArray(msg)) {
    const decoded = readWorkerPacket(msg);
    if (decoded.op === WORKER_OP_RENDER_FRAME) {
      handleRenderFrame(decoded.jobId, decoded.frameNumber, decoded.progress, msg);
    }
    return;
  }

  // Hot-loop ping-pong pixel return tuple: [Float64Array command, recycled Uint8ClampedArray]
  if (Array.isArray(msg) && isWorkerPacketArray(msg[0])) {
    const packet = msg[0];
    const returnedPixels = msg[1];
    if (returnedPixels instanceof Uint8ClampedArray && returnedPixels.byteLength > 0) {
      recycledPixelBuffer = returnedPixels;
    }
    const decoded = readWorkerPacket(packet);
    if (decoded.op === WORKER_OP_RENDER_FRAME) {
      handleRenderFrame(decoded.jobId, decoded.frameNumber, decoded.progress, packet);
    }
    return;
  }

  if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

  if (msg.type === 'dispose') {
    if (activeJobId === null || activeJobId === msg.jobId) {
      cleanupActiveJob();
    }
    return;
  }

  if (msg.type === 'init') {
    cleanupActiveJob();
    try {
      if (typeof OffscreenCanvas === 'undefined') {
        throw new Error('OffscreenCanvas indisponível neste Web Worker.');
      }

      activeTraceId = msg.traceId;
      activeSampleEveryN = Math.max(1, Math.round(msg.debugSampleEveryNFrames ?? 15));

      const resolvedDepthMaps =
        msg.depthMeta && msg.depthValues
          ? unpackDepthMapsFromTypedArrays(msg.depthMeta, msg.depthValues)
          : msg.depthMaps || [];

      const bitmapDescriptors: ImageBufferDescriptor[] = msg.bitmaps.map((bmp, idx) => ({
        label: `transferredBitmap[${idx}]`,
        width: bmp.width,
        height: bmp.height,
        bytesPerPixel: 4,
        format: 'RGBA8-bitmap',
      }));
      const depthDescriptors: ImageBufferDescriptor[] = resolvedDepthMaps
        .filter((dm): dm is DepthMapData => Boolean(dm && dm.values))
        .map((dm, idx) => ({
          label: `transferredDepthFloat32[${idx}]`,
          width: dm.width,
          height: dm.height,
          byteLength: dm.values.byteLength,
          format: dm.fromNeuralModel ? 'Float32-neural-packed' : 'Float32-heuristic-packed',
        }));

      const beforeInitSnap = summarizeImageBuffers('worker:init-received', [
        ...bitmapDescriptors,
        ...depthDescriptors,
      ]);

      const transferredCanvas =
        msg.offscreenCanvas &&
        typeof (msg.offscreenCanvas as unknown as { getContext?: unknown }).getContext === 'function'
          ? msg.offscreenCanvas
          : null;

      const canvas = transferredCanvas ?? new OffscreenCanvas(msg.width, msg.height);
      if (transferredCanvas) {
        if (canvas.width !== msg.width) canvas.width = msg.width;
        if (canvas.height !== msg.height) canvas.height = msg.height;
      }

      let ctx: OffscreenCanvasRenderingContext2D | null = null;
      if (transferredCanvas) {
        try {
          ctx = canvas.getContext('2d', {
            alpha: false,
            desynchronized: true,
          } as unknown as CanvasRenderingContext2DSettings) as OffscreenCanvasRenderingContext2D | null;
        } catch {
          ctx = null;
        }
        if (!ctx) {
          ctx = canvas.getContext('2d', { alpha: false });
        }
      } else {
        ctx = canvas.getContext('2d', {
          alpha: false,
          willReadFrequently: Boolean(msg.sharedFrameRing),
        });
      }
      if (!ctx) {
        releaseCanvasMemory(canvas);
        throw new Error('Não foi possível inicializar contexto 2D OffscreenCanvas no Web Worker.');
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const instance = createVideoFrameCompositor({
        sources: msg.bitmaps,
        width: msg.width,
        height: msg.height,
        engineId: msg.engineId,
        presetId: msg.presetId,
        colorGrade: msg.colorGrade,
        overlay: msg.overlay,
        isVertical: msg.isVertical,
        depthMaps: resolvedDepthMaps,
        traceId: msg.traceId,
        debugSampleEveryNFrames: activeSampleEveryN,
        onDebug: (stage, meta) => emitWorkerDebug(msg.jobId, stage, meta),
        createSurface: (w, h) => new OffscreenCanvas(w, h),
      });

      // Release references to unpacked Float32Array depth views immediately after baking slices
      resolvedDepthMaps.length = 0;

      const afterBakeWithBitmaps = summarizeImageBuffers('worker:before-bitmap-close', [
        ...bitmapDescriptors,
        {
          label: 'workerOutputOffscreenCanvasRGBA',
          width: msg.width,
          height: msg.height,
          bytesPerPixel: 4,
          format: 'RGBA8-offscreen',
        },
      ]);

      for (const bmp of msg.bitmaps) {
        try {
          bmp.close();
        } catch {
          // ignore
        }
      }

      const afterBitmapsClosed = summarizeImageBuffers('worker:after-bitmap-close', [
        {
          label: 'transferredBitmapsReleased',
          width: 0,
          height: 0,
          byteLength: 0,
          count: 0,
          format: 'closed',
        },
        {
          label: 'workerOutputOffscreenCanvasRGBA',
          width: msg.width,
          height: msg.height,
          bytesPerPixel: 4,
          format: 'RGBA8-offscreen',
        },
      ]);

      const jsHeap = getJsHeapSnapshotMb();
      emitWorkerDebug(msg.jobId, 'worker:input-bitmaps-closed', {
        memoryDeltaBytes: afterBitmapsClosed.totalBytes - afterBakeWithBitmaps.totalBytes,
        initReceivedBytes: beforeInitSnap.totalBytes,
        bufferBefore: afterBakeWithBitmaps,
        bufferAfter: afterBitmapsClosed,
        compositorStats: instance.stats,
        ...(jsHeap ? { jsHeap } : {}),
      });

      let attachedRing: SharedFrameRingEndpoint | null = null;
      if (transferredCanvas) {
        emitWorkerDebug(msg.jobId, 'worker:offscreen-canvas-attached', {
          width: msg.width,
          height: msg.height,
          gpuDirect: true,
        });
      } else if (
        msg.sharedFrameRing &&
        typeof SharedArrayBuffer === 'function' &&
        typeof Atomics === 'object' &&
        msg.sharedFrameRing.buffer instanceof SharedArrayBuffer
      ) {
        try {
          attachedRing = attachSharedFrameRingEndpoint(msg.sharedFrameRing.buffer, {
            width: msg.width,
            height: msg.height,
            slotCount: msg.sharedFrameRing.slotCount,
          });
          emitWorkerDebug(msg.jobId, 'worker:ring-buffer-attached', {
            slotCount: attachedRing.descriptor.slotCount,
            slotByteStride: attachedRing.descriptor.slotByteStride,
            totalRingBytes: attachedRing.descriptor.totalBytes,
            totalRingMB: Number((attachedRing.descriptor.totalBytes / (1024 * 1024)).toFixed(2)),
          });
        } catch (ringErr: any) {
          emitWorkerDebug(msg.jobId, 'worker:ring-buffer-attach-fallback', {
            errorMessage: ringErr?.message || String(ringErr),
          });
          attachedRing = null;
        }
      }

      const transferMode: WorkerTransferMode = transferredCanvas
        ? 'offscreen-canvas'
        : attachedRing
          ? 'shared-ring-buffer'
          : typeof canvas.transferToImageBitmap === 'function'
            ? 'image-bitmap'
            : 'typed-array-pool';

      activeJobId = msg.jobId;
      isDirectOffscreenCanvas = Boolean(transferredCanvas);
      outputCanvas = canvas;
      outputCtx = ctx;
      compositor = instance;
      ringEndpoint = attachedRing;

      workerScope.postMessage({
        type: 'ready',
        jobId: msg.jobId,
        stats: instance.stats,
        transferMode,
      });
    } catch (err: any) {
      for (const bmp of msg.bitmaps || []) {
        try {
          bmp.close();
        } catch {
          // ignore
        }
      }
      cleanupActiveJob();
      workerScope.postMessage({
        type: 'error',
        jobId: msg.jobId,
        message: err?.message || 'Falha ao inicializar Web Worker de renderização.',
      });
    }
    return;
  }

  if (msg.type === 'render-frame') {
    handleRenderFrame(msg.jobId, msg.frameNumber, msg.progress, null);
  }
};
