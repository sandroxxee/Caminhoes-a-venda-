import type { VideoAspectRatio, VideoDuration } from './videoAnimation';
import {
  LocalEngineId,
  ColorGradeId,
  SoundtrackId,
  buildSoundtrackSchedule,
} from './localVideoEngines';
import { patchWebmDurationBlob } from './videoContainerFixer';
import { getServerAuthHeaders } from '../services/authService';
import { releaseCanvasMemory } from './memoryOptimization';
import { shouldRenderVideoFrame } from './videoMemoryCache';
import {
  estimateImageDepthMap,
  type DepthMapData,
} from '../services/localDepthService';
import {
  createVideoTraceId,
  classifyVideoTransportError,
  estimateDataUrlDecodedBytes,
  logFrameMemoryTransition,
  logVideoStage,
  summarizeImageBuffers,
} from './videoDebugLogger';
import {
  createVideoFrameCompositor,
  getCanvasDimensions,
  getRecommendedBitrate,
  parseDurationSeconds,
  pickSupportedVideoMimeType,
  type VideoResolution,
  type EditorialOverlayStyle,
  type LocalVideoOverlayInfo,
  type CanvasDimensions,
  type KenBurnsFrame,
  type SlideTimelineState,
  type SelectedCodecInfo,
  type VideoFrameCompositor,
} from './videoFrameCompositor';
import {
  canUseDirectOffscreenCanvasTransfer,
  canUseVideoFrameWorker,
  createVideoFrameWorkerSession,
  shouldDispatchWorkerFrame,
  type VideoFrameWorkerSession,
} from './videoWorkerClient';

export {
  getCanvasDimensions,
  getRecommendedBitrate,
  parseDurationSeconds,
  formatBrWhatsappDisplay,
  easeInOutSine,
  easeOutCubic,
  easeOutElastic,
  computeOverlaySafeMargins,
  computeKenBurnsFrame,
  computeCoverDrawRect,
  computeSlideTimeline,
  pickSupportedVideoMimeType,
} from './videoFrameCompositor';

export type {
  VideoResolution,
  EditorialOverlayStyle,
  LocalVideoOverlayInfo,
  CanvasDimensions,
  KenBurnsFrame,
  SlideTimelineState,
  SelectedCodecInfo,
};

export interface RenderLocalVideoOptions {
  photos: string[];
  aspectRatio: VideoAspectRatio;
  resolution?: VideoResolution;
  duration: VideoDuration;
  presetId: string;
  engineId?: LocalEngineId;
  colorGrade?: ColorGradeId;
  soundtrack?: SoundtrackId;
  overlay: LocalVideoOverlayInfo;
  traceId?: string;
  signal?: AbortSignal;
  preferOffscreenCanvas?: boolean;
  acquireCaptureCanvas?: (width: number, height: number) => {
    canvas: HTMLCanvasElement;
    release: () => void;
  };
  onProgress?: (percent: number) => void;
  onStageChange?: (stageMessage: string) => void;
  onFrameProgress?: (info: { currentFrame: number; totalFrames: number; percent: number }) => void;
}

export interface RenderedLocalVideoResult {
  videoUrl: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  width: number;
  height: number;
  duration: VideoDuration;
  engineId: LocalEngineId;
  hasAudio: boolean;
  sizeBytes: number;
  renderElapsedMs: number;
  finalizeElapsedMs: number | null;
  effectiveFps: number;
  renderMode: 'web-worker' | 'main-thread';
  workerTransferMode:
    | 'offscreen-canvas'
    | 'shared-ring-buffer'
    | 'image-bitmap'
    | 'typed-array-pool'
    | 'main-thread';
  stageTimings?: {
    imagesLoadMs: number;
    depthMapMs: number;
    frameLoopMs: number;
    finalizeMs: number | null;
    totalFrames: number;
    avgFrameMs: number;
  };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem para renderização local.'));
    img.src = src;
  });
}

function createProceduralAudioTrack(
  soundtrackId: SoundtrackId,
  durationSeconds: number
): { stream: MediaStream; cleanup: () => void } | null {
  if (soundtrackId === 'none') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const audioCtx = new AudioCtx();
    const dest = audioCtx.createMediaStreamDestination();
    const masterGain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    const fadeOutStart = Math.max(now + 0.15, now + durationSeconds - 0.38);
    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.85, now + 0.12);
    masterGain.gain.setValueAtTime(0.85, fadeOutStart);
    masterGain.gain.linearRampToValueAtTime(0.001, now + Math.max(0.25, durationSeconds));
    masterGain.connect(dest);

    const schedule = buildSoundtrackSchedule(soundtrackId, durationSeconds);
    const baseTime = audioCtx.currentTime + 0.04;

    for (const ev of schedule) {
      const start = baseTime + ev.timeSec;
      const end = start + ev.durationSec;

      if (ev.type === 'hat') {
        const bufferSize = Math.max(1, Math.floor(audioCtx.sampleRate * ev.durationSec));
        const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const channel = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          channel[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = noiseBuffer;
        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = ev.freqHz;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(ev.gain, start);
        noise.connect(hp);
        hp.connect(g);
        g.connect(masterGain);
        noise.start(start);
        noise.stop(end);
        continue;
      }

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      if (ev.type === 'kick') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(ev.freqHz * 2.1, start);
        osc.frequency.exponentialRampToValueAtTime(ev.freqHz * 0.55, end);
        gain.gain.setValueAtTime(ev.gain, start);
        gain.gain.exponentialRampToValueAtTime(0.001, end);
      } else if (ev.type === 'bass') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(ev.freqHz, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(ev.gain, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, end);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(ev.freqHz, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(ev.gain, start + 0.8);
        gain.gain.setValueAtTime(ev.gain, Math.max(start + 0.8, end - 0.8));
        gain.gain.linearRampToValueAtTime(0.001, end);
      }

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(end + 0.05);
    }

    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    return {
      stream: dest.stream,
      cleanup: () => {
        try {
          void audioCtx.close();
        } catch {
          // ignore cleanup errors
        }
      },
    };
  } catch {
    return null;
  }
}

/**
 * Renders a crisp Full HD / 2K / 4K / HD commercial video 100% locally in the browser
 * using a dedicated OffscreenCanvas Web Worker for non-blocking frame processing
 * (with automatic main-thread compositor fallback) + optional Web Audio soundtrack.
 */
export async function renderLocalVideoInBrowser(
  options: RenderLocalVideoOptions
): Promise<RenderedLocalVideoResult> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('A renderização local de vídeo só está disponível no navegador.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      'Seu navegador não suporta gravação local de vídeo (MediaRecorder). Atualize para Chrome, Edge ou Firefox.'
    );
  }
  if (!options.photos || options.photos.length === 0) {
    throw new Error('Selecione ao menos uma foto do veículo antes de gerar o vídeo local.');
  }

  const throwIfAborted = () => {
    if (options.signal?.aborted) {
      const abortErr = new Error('Renderização interrompida.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
  };
  throwIfAborted();

  const traceId = options.traceId || createVideoTraceId('local-vid');
  const renderStartedAt = performance.now();
  const resolution: VideoResolution = options.resolution || '1080p';
  const engineId: LocalEngineId = options.engineId || 'parallax-3d';
  const colorGrade: ColorGradeId = options.colorGrade || 'natural';
  const soundtrack: SoundtrackId = options.soundtrack || 'none';
  const { width, height } = getCanvasDimensions(options.aspectRatio, resolution);
  const isVertical = options.aspectRatio === '9:16';
  const durationSeconds = parseDurationSeconds(options.duration);
  const durationMs = durationSeconds * 1000;

  logVideoStage('local-render', traceId, 'render:start', {
    aspectRatio: options.aspectRatio,
    resolution,
    canvasDims: `${width}x${height}`,
    duration: options.duration,
    engineId,
    presetId: options.presetId,
    colorGrade,
    soundtrack,
    photosCount: options.photos.length,
    workerSupported: canUseVideoFrameWorker(),
  });

  const encodedInputsSnap = summarizeImageBuffers(
    'render:encoded-input-photos',
    options.photos.map((src, idx) => {
      const info = estimateDataUrlDecodedBytes(src);
      return {
        label: `inputPhotoPayload[${idx}]`,
        byteLength: info.approxPayloadBytes,
        format: info.mimeType || 'url/image',
      };
    })
  );

  options.onStageChange?.('Carregando fotos em alta resolução...');
  const loadedImages = await Promise.all(options.photos.map((src) => loadHtmlImage(src)));
  const imagesLoadElapsedMs = Math.max(0, Math.round(performance.now() - renderStartedAt));
  const decodedImagesSnap = summarizeImageBuffers(
    'render:decoded-html-images',
    loadedImages.map((img, idx) => ({
      label: `decodedHtmlImage[${idx}]`,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      bytesPerPixel: 4,
      format: 'RGBA8-dom-image',
    }))
  );
  logFrameMemoryTransition({
    scope: 'local-render',
    traceId,
    stage: 'render:images-decoded',
    before: encodedInputsSnap,
    after: decodedImagesSnap,
    extra: {
      count: loadedImages.length,
      dims: loadedImages.map((img) => `${img.naturalWidth}x${img.naturalHeight}`),
      elapsedMs: imagesLoadElapsedMs,
    },
  });
  logVideoStage('local-render', traceId, 'images:loaded', {
    count: loadedImages.length,
    dims: loadedImages.map((img) => `${img.naturalWidth}x${img.naturalHeight}`),
    elapsedMs: imagesLoadElapsedMs,
  });

  const useDepthParallax =
    engineId === 'parallax-3d' || options.presetId === 'depth-parallax-3d';
  const depthMaps: Array<DepthMapData | null> = [];
  let depthMapElapsedMs = 0;

  if (useDepthParallax) {
    const depthStart = performance.now();
    options.onStageChange?.('Calculando mapa de profundidade 3D (Parallax 2.5D)...');
    for (let i = 0; i < loadedImages.length; i++) {
      try {
        const depthMap = await estimateImageDepthMap(loadedImages[i], {
          smoothRadius: 2,
          traceId,
        });
        depthMaps.push(depthMap);
        if (depthMap && depthMap.values.length > 0) {
          logVideoStage('local-render', traceId, 'depth-map:ready', {
            photoIndex: i,
            depthSource: depthMap.fromNeuralModel ? 'neural' : 'heuristic',
            gridDims: `${depthMap.width}x${depthMap.height}`,
            elapsedMs: Math.round(performance.now() - depthStart),
          });
        } else {
          logVideoStage(
            'local-render',
            traceId,
            'depth-map:empty',
            { photoIndex: i },
            'warn'
          );
        }
      } catch (depthErr: any) {
        depthMaps.push(null);
        logVideoStage(
          'local-render',
          traceId,
          'depth-map:error-fallback',
          {
            photoIndex: i,
            errorName: depthErr?.name,
            errorMessage: depthErr?.message || String(depthErr),
          },
          'warn'
        );
      }
    }
    depthMapElapsedMs = Math.max(0, Math.round(performance.now() - depthStart));
  }

  options.onStageChange?.('Otimizando camada de efeitos, reflexos e cores...');
  let workerSession: VideoFrameWorkerSession | null = null;
  let fallbackCompositor: VideoFrameCompositor | null = null;
  let renderMode: 'web-worker' | 'main-thread' = 'main-thread';
  let workerTransferMode: RenderedLocalVideoResult['workerTransferMode'] = 'main-thread';
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let releaseCaptureCanvas: (() => void) | null = null;
  let isDirectOffscreen = false;

  const acquireMountedCanvas = (
    w: number,
    h: number
  ): { canvas: HTMLCanvasElement; release: () => void } => {
    if (options.acquireCaptureCanvas) {
      return options.acquireCaptureCanvas(w, h);
    }
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    el.style.top = '-9999px';
    el.style.width = '2px';
    el.style.height = '2px';
    el.style.opacity = '0.01';
    el.style.pointerEvents = 'none';
    document.body?.appendChild(el);
    return {
      canvas: el,
      release: () => {
        if (el.parentNode) {
          el.parentNode.removeChild(el);
        }
      },
    };
  };

  const preferOffscreen = options.preferOffscreenCanvas ?? true;
  if (preferOffscreen && canUseDirectOffscreenCanvasTransfer() && canUseVideoFrameWorker()) {
    let acquired: { canvas: HTMLCanvasElement; release: () => void } | null = null;
    try {
      acquired = acquireMountedCanvas(width, height);
      acquired.canvas.width = width;
      acquired.canvas.height = height;
      const offscreenCanvas = acquired.canvas.transferControlToOffscreen();
      workerSession = await createVideoFrameWorkerSession({
        images: loadedImages,
        width,
        height,
        engineId,
        presetId: options.presetId,
        colorGrade,
        overlay: options.overlay,
        isVertical,
        depthMaps,
        offscreenCanvas,
        traceId,
      });
      if (workerSession.transferMode !== 'offscreen-canvas') {
        throw new Error('Worker não confirmou modo direto OffscreenCanvas.');
      }
      canvas = acquired.canvas;
      releaseCaptureCanvas = acquired.release;
      isDirectOffscreen = true;
      renderMode = 'web-worker';
      workerTransferMode = 'offscreen-canvas';
      logVideoStage('local-render', traceId, 'worker:ready', {
        ...workerSession.stats,
        transferMode: workerTransferMode,
        gpuDirectOffscreen: true,
        ringSlots: 0,
        ringTotalMB: 0,
        canvasDims: `${width}x${height}`,
      });
    } catch (offscreenErr: any) {
      workerSession?.dispose();
      workerSession = null;
      try {
        acquired?.release();
      } catch {
        // ignore host cleanup errors
      }
      canvas = null;
      releaseCaptureCanvas = null;
      isDirectOffscreen = false;
      logVideoStage(
        'local-render',
        traceId,
        'worker:offscreen-canvas-fallback',
        {
          errorMessage: offscreenErr?.message || String(offscreenErr),
        },
        'warn'
      );
    }
  }

  if (!workerSession && canUseVideoFrameWorker()) {
    try {
      workerSession = await createVideoFrameWorkerSession({
        images: loadedImages,
        width,
        height,
        engineId,
        presetId: options.presetId,
        colorGrade,
        overlay: options.overlay,
        isVertical,
        depthMaps,
        traceId,
      });
      renderMode = 'web-worker';
      workerTransferMode = workerSession.transferMode;
      logVideoStage('local-render', traceId, 'worker:ready', {
        ...workerSession.stats,
        transferMode: workerTransferMode,
        ringSlots: workerSession.ringDescriptor?.slotCount ?? 0,
        ringTotalMB: workerSession.ringDescriptor
          ? Number((workerSession.ringDescriptor.totalBytes / (1024 * 1024)).toFixed(2))
          : 0,
        canvasDims: `${width}x${height}`,
      });
    } catch (workerErr: any) {
      logVideoStage(
        'local-render',
        traceId,
        'worker:fallback-to-main-thread',
        {
          errorMessage: workerErr?.message || String(workerErr),
        },
        'warn'
      );
      workerSession = null;
    }
  }

  if (!workerSession) {
    fallbackCompositor = createVideoFrameCompositor({
      sources: loadedImages,
      width,
      height,
      engineId,
      presetId: options.presetId,
      colorGrade,
      overlay: options.overlay,
      isVertical,
      depthMaps,
      traceId,
      createSurface: (w, h) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return c;
      },
    });
    logVideoStage('local-render', traceId, 'main-thread-compositor:ready', {
      ...fallbackCompositor.stats,
      canvasDims: `${width}x${height}`,
    });
  }

  if (!isDirectOffscreen || !canvas) {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      workerSession?.dispose();
      fallbackCompositor?.dispose();
      releaseCanvasMemory(canvas);
      releaseCaptureCanvas?.();
      logVideoStage('local-render', traceId, 'canvas:context-init-failed', { width, height }, 'error');
      throw new Error('Não foi possível inicializar o motor gráfico Canvas 2D.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }

  logFrameMemoryTransition({
    scope: 'local-render',
    traceId,
    stage: 'render:capture-canvas-allocated',
    before: summarizeImageBuffers('captureCanvas:unallocated', [
      { label: 'captureCanvasRGBA', width: 0, height: 0, byteLength: 0, count: 0, format: 'unallocated' },
    ]),
    after: summarizeImageBuffers('captureCanvas:allocated', [
      {
        label: isDirectOffscreen ? 'captureCanvasOffscreenGPU' : 'captureCanvasRGBA',
        width,
        height,
        bytesPerPixel: 4,
        format: isDirectOffscreen ? 'OffscreenCanvas-GPU-Direct' : 'RGBA8-capture',
      },
    ]),
    extra: { renderMode, workerTransferMode, isDirectOffscreen },
  });

  options.onStageChange?.('Otimizando camada de efeitos e inicializando gravador...');
  let canvasStream: MediaStream;
  let audioSetup: { stream: MediaStream; cleanup: () => void } | null = null;
  let combinedStream: MediaStream;
  let codec: SelectedCodecInfo;
  let recorder: MediaRecorder;
  try {
    const captureFn =
      canvas.captureStream ??
      (canvas as unknown as { mozCaptureStream?: (fps?: number) => MediaStream }).mozCaptureStream;
    if (typeof captureFn !== 'function') {
      throw new Error('captureStream indisponível neste navegador.');
    }
    canvasStream = captureFn.call(canvas, 30);
    audioSetup = createProceduralAudioTrack(soundtrack, durationSeconds);
    const hasAudioCheck = Boolean(audioSetup && audioSetup.stream.getAudioTracks().length > 0);
    combinedStream = hasAudioCheck
      ? new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...audioSetup!.stream.getAudioTracks(),
        ])
      : canvasStream;

    codec = pickSupportedVideoMimeType(
      (mime) => MediaRecorder.isTypeSupported(mime),
      hasAudioCheck
    );
    const videoBitsPerSecond = getRecommendedBitrate(resolution, isVertical);

    logVideoStage('local-render', traceId, 'media-recorder:init', {
      mimeType: codec.mimeType,
      extension: codec.extension,
      videoBitsPerSecond,
      hasAudio: hasAudioCheck,
      renderMode,
      workerTransferMode,
      canvasDims: `${width}x${height}`,
    });

    recorder = new MediaRecorder(combinedStream, {
      mimeType: codec.mimeType,
      videoBitsPerSecond,
    });
  } catch (setupErr) {
    audioSetup?.cleanup();
    workerSession?.dispose();
    fallbackCompositor?.dispose();
    if (!isDirectOffscreen && canvas) {
      releaseCanvasMemory(canvas);
    }
    releaseCaptureCanvas?.();
    throw setupErr;
  }
  const hasAudio = Boolean(audioSetup && audioSetup.stream.getAudioTracks().length > 0);
  const chunks: BlobPart[] = [];

  let accumulatedChunkBytes = 0;
  let chunksCount = 0;
  const finishedBlobPromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        const prevChunkBytes = accumulatedChunkBytes;
        chunks.push(ev.data);
        chunksCount += 1;
        accumulatedChunkBytes += ev.data.size;
        if (chunksCount === 1 || chunksCount % 10 === 0) {
          logFrameMemoryTransition({
            scope: 'local-render',
            traceId,
            stage: 'render:recorder-chunk-buffered',
            before: summarizeImageBuffers('recorder:before-chunk', [
              {
                label: 'encodedVideoChunks',
                byteLength: prevChunkBytes,
                count: chunksCount - 1,
                format: codec.mimeType,
              },
            ]),
            after: summarizeImageBuffers('recorder:after-chunk', [
              {
                label: 'encodedVideoChunks',
                byteLength: accumulatedChunkBytes,
                count: chunksCount,
                format: codec.mimeType,
              },
            ]),
            extra: { chunkIndex: chunksCount, latestChunkBytes: ev.data.size },
          });
        }
      }
    };
    recorder.onerror = (ev: Event) => {
      const mediaErr = (ev as any)?.error;
      logVideoStage(
        'local-render',
        traceId,
        'media-recorder:error',
        {
          errorName: mediaErr?.name || 'MediaRecorderError',
          errorMessage: mediaErr?.message || 'Erro durante a gravação local do vídeo.',
          recorderState: recorder.state,
          chunksCount,
          canvasDims: `${width}x${height}`,
        },
        'error'
      );
      reject(
        new Error(
          mediaErr?.message
            ? `Erro durante a gravação local do vídeo (${mediaErr.name || 'MediaRecorder'}): ${mediaErr.message}`
            : 'Erro durante a gravação local do vídeo.'
        )
      );
    };
    recorder.onstop = () => {
      const beforeAssembleSnap = summarizeImageBuffers('recorder:before-blob-assemble', [
        {
          label: 'encodedVideoChunks',
          byteLength: accumulatedChunkBytes,
          count: chunks.length,
          format: codec.mimeType,
        },
      ]);
      const assembled = new Blob(chunks, { type: codec.mimeType });
      chunks.length = 0;
      const afterAssembleSnap = summarizeImageBuffers('recorder:after-blob-assemble', [
        {
          label: 'assembledRawVideoBlob',
          byteLength: assembled.size,
          count: 1,
          format: codec.mimeType,
        },
      ]);
      logFrameMemoryTransition({
        scope: 'local-render',
        traceId,
        stage: 'render:recorder-blob-assembled',
        before: beforeAssembleSnap,
        after: afterAssembleSnap,
        extra: { chunksReleased: chunksCount },
      });
      resolve(assembled);
    };
  });

  const drawSingleFrame = async (frameNum: number, progress: number) => {
    if (workerSession) {
      await workerSession.renderFrameToContext(ctx, width, height, frameNum, progress);
      return;
    }
    if (ctx) {
      fallbackCompositor?.drawFrameAt(ctx, progress, frameNum);
    }
  };

  let rawBlob: Blob;
  let renderedFrameCount = 0;
  let effectiveFps = 30;
  let frameLoopElapsedMs = 0;
  const totalTargetFrames = Math.max(1, Math.round(durationSeconds * 30));
  const recordingStartTime = performance.now();
  const stageSuffix =
    renderMode === 'web-worker'
      ? workerTransferMode === 'offscreen-canvas'
        ? ' (OffscreenCanvas GPU)'
        : workerTransferMode === 'shared-ring-buffer'
          ? ' (Web Worker · Ring SAB)'
          : workerTransferMode === 'typed-array-pool'
            ? ' (Web Worker · TypedPool)'
            : ' (Web Worker)'
      : '';

  try {
    options.onStageChange?.(`Processando frame 1/${totalTargetFrames}${stageSuffix}...`);
    options.onFrameProgress?.({ currentFrame: 1, totalFrames: totalTargetFrames, percent: 0 });
    await drawSingleFrame(1, 0);
    renderedFrameCount = 1;
    recorder.start(250);

    const startTime = performance.now();
    await new Promise<void>((resolve, reject) => {
      let lastReportedPct = -1;
      let lastReportedFrame = 1;
      let lastDrawMs = startTime;
      let frameInFlight = false;
      let loopFinished = false;

      const finishFinalFrame = () => {
        if (loopFinished) return;
        loopFinished = true;
        const waitAndFinalize = async () => {
          await drawSingleFrame(totalTargetFrames, 1);
          renderedFrameCount += 1;
          options.onProgress?.(100);
          options.onFrameProgress?.({
            currentFrame: totalTargetFrames,
            totalFrames: totalTargetFrames,
            percent: 100,
          });
          options.onStageChange?.(
            `Processando frame ${totalTargetFrames}/${totalTargetFrames}${stageSuffix}...`
          );
          resolve();
        };
        void waitAndFinalize().catch(reject);
      };

      const tick = (nowMs: number) => {
        if (loopFinished) return;
        if (options.signal?.aborted) {
          loopFinished = true;
          const abortErr = new Error('Renderização interrompida.');
          abortErr.name = 'AbortError';
          reject(abortErr);
          return;
        }
        const elapsed = Math.max(0, nowMs - startTime);
        const progress = Math.min(1, elapsed / durationMs);

        if (elapsed >= durationMs) {
          if (frameInFlight) {
            window.requestAnimationFrame(tick);
            return;
          }
          finishFinalFrame();
          return;
        }

        if (
          shouldRenderVideoFrame(nowMs, lastDrawMs, 30) &&
          shouldDispatchWorkerFrame(frameInFlight, loopFinished)
        ) {
          lastDrawMs = nowMs;
          const pct = Math.round(progress * 100);
          const currentFrame = Math.min(
            totalTargetFrames,
            Math.max(1, Math.round(progress * totalTargetFrames))
          );

          if (workerSession) {
            frameInFlight = true;
            void drawSingleFrame(currentFrame, progress)
              .then(() => {
                renderedFrameCount += 1;
                if (pct !== lastReportedPct || currentFrame !== lastReportedFrame) {
                  lastReportedPct = pct;
                  lastReportedFrame = currentFrame;
                  options.onProgress?.(pct);
                  options.onFrameProgress?.({
                    currentFrame,
                    totalFrames: totalTargetFrames,
                    percent: pct,
                  });
                  options.onStageChange?.(
                    `Processando frame ${currentFrame}/${totalTargetFrames}${stageSuffix}...`
                  );
                }
              })
              .catch((err) => {
                loopFinished = true;
                reject(err);
              })
              .finally(() => {
                frameInFlight = false;
              });
          } else {
            if (ctx) {
              fallbackCompositor?.drawFrameAt(ctx, progress, currentFrame);
            }
            renderedFrameCount += 1;
            if (pct !== lastReportedPct || currentFrame !== lastReportedFrame) {
              lastReportedPct = pct;
              lastReportedFrame = currentFrame;
              options.onProgress?.(pct);
              options.onFrameProgress?.({
                currentFrame,
                totalFrames: totalTargetFrames,
                percent: pct,
              });
              options.onStageChange?.(
                `Processando frame ${currentFrame}/${totalTargetFrames}${stageSuffix}...`
              );
            }
          }
        }

        window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    rawBlob = await finishedBlobPromise;

    const recordElapsedMs = Math.round(performance.now() - recordingStartTime);
    frameLoopElapsedMs = Math.max(0, recordElapsedMs);
    effectiveFps = Number((renderedFrameCount / Math.max(0.1, recordElapsedMs / 1000)).toFixed(1));
    logVideoStage('local-render', traceId, 'media-recorder:complete', {
      elapsedMs: recordElapsedMs,
      renderedFrameCount,
      effectiveFps,
      renderMode,
      chunksCount,
      rawBlobBytes: rawBlob.size,
      rawBlobMB: Number((rawBlob.size / (1024 * 1024)).toFixed(2)),
      mimeType: codec.mimeType,
    });
  } finally {
    const beforeCleanupSnap = summarizeImageBuffers('render:before-canvas-dispose', [
      {
        label: isDirectOffscreen ? 'captureCanvasOffscreenGPU' : 'captureCanvasRGBA',
        width,
        height,
        bytesPerPixel: 4,
        format: isDirectOffscreen ? 'OffscreenCanvas-GPU-Direct' : 'RGBA8-capture',
      },
    ]);
    combinedStream.getTracks().forEach((track) => track.stop());
    audioSetup?.cleanup();
    workerSession?.dispose();
    fallbackCompositor?.dispose();
    // Never mutate .width/.height on a transferred <canvas> placeholder; worker disposes its OffscreenCanvas.
    if (!isDirectOffscreen && canvas) {
      releaseCanvasMemory(canvas);
    }
    releaseCaptureCanvas?.();
    logFrameMemoryTransition({
      scope: 'local-render',
      traceId,
      stage: 'render:capture-canvas-released',
      before: beforeCleanupSnap,
      after: summarizeImageBuffers('render:after-canvas-dispose', [
        { label: 'captureCanvasReleased', width: 0, height: 0, byteLength: 0, count: 0, format: 'released' },
      ]),
      extra: { renderMode, workerTransferMode, isDirectOffscreen },
    });
  }

  throwIfAborted();

  let finalBlob =
    codec.extension === 'webm'
      ? await patchWebmDurationBlob(rawBlob, durationMs)
      : rawBlob;
  if (codec.extension === 'webm') {
    logFrameMemoryTransition({
      scope: 'local-render',
      traceId,
      stage: 'render:webm-duration-patch',
      before: summarizeImageBuffers('webm:before-duration-patch', [
        { label: 'rawWebmBlob', byteLength: rawBlob.size, format: codec.mimeType },
      ]),
      after: summarizeImageBuffers('webm:after-duration-patch', [
        { label: 'patchedWebmBlob', byteLength: finalBlob.size, format: codec.mimeType },
      ]),
      extra: { durationMs },
    });
  }
  let finalMimeType = codec.mimeType;
  let finalExtension: 'mp4' | 'webm' = codec.extension;

  const finalizeTimeoutMs = resolution === '4k' ? 195_000 : 105_000;
  const finalizeController = new AbortController();
  const onExternalFinalizeAbort = () => finalizeController.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      finalizeController.abort();
    } else {
      options.signal.addEventListener('abort', onExternalFinalizeAbort, { once: true });
    }
  }
  const finalizeTimer = window.setTimeout(() => finalizeController.abort(), finalizeTimeoutMs);
  const finalizeStartedAt = performance.now();
  let finalizeDurationMs: number | null = null;

  try {
    options.onStageChange?.('Finalizando MP4 (Facebook · Instagram · WhatsApp)...');
    const finalizeUrl = `/api/video/finalize-mp4?duration=${encodeURIComponent(String(durationSeconds))}&resolution=${encodeURIComponent(resolution)}`;
    logVideoStage('local-render', traceId, 'finalize-mp4:upload-start', {
      finalizeUrl,
      bufferBytes: finalBlob.size,
      bufferMB: Number((finalBlob.size / (1024 * 1024)).toFixed(2)),
      sourceExtension: finalExtension,
      resolution,
      timeoutMs: finalizeTimeoutMs,
    });

    const resp = await fetch(finalizeUrl, {
      method: 'POST',
      headers: {
        ...getServerAuthHeaders(),
        'Content-Type': 'application/octet-stream',
        'X-Video-Trace-Id': traceId,
      },
      body: finalBlob,
      signal: finalizeController.signal,
    });

    const finalizeElapsedMs = Math.round(performance.now() - finalizeStartedAt);
    finalizeDurationMs = finalizeElapsedMs;
    if (resp.ok) {
      const mp4Blob = await resp.blob();
      logVideoStage('local-render', traceId, 'finalize-mp4:upload-ok', {
        httpStatus: resp.status,
        elapsedMs: finalizeElapsedMs,
        mp4Bytes: mp4Blob.size,
        mp4MB: Number((mp4Blob.size / (1024 * 1024)).toFixed(2)),
      });
      if (mp4Blob.size > 1024) {
        const prevFinalSize = finalBlob.size;
        const prevMime = finalMimeType;
        finalBlob = new Blob([mp4Blob], { type: 'video/mp4' });
        finalMimeType = 'video/mp4';
        finalExtension = 'mp4';
        logFrameMemoryTransition({
          scope: 'local-render',
          traceId,
          stage: 'render:finalize-mp4-blob-swap',
          before: summarizeImageBuffers('finalize:before-mp4-swap', [
            { label: 'sourceVideoBlob', byteLength: prevFinalSize, format: prevMime },
          ]),
          after: summarizeImageBuffers('finalize:after-mp4-swap', [
            { label: 'finalMp4Blob', byteLength: finalBlob.size, format: 'video/mp4' },
          ]),
          extra: { finalizeElapsedMs },
        });
      } else {
        logVideoStage(
          'local-render',
          traceId,
          'finalize-mp4:empty-output-fallback',
          { mp4Bytes: mp4Blob.size, fallbackExtension: finalExtension },
          'warn'
        );
      }
    } else {
      const errText = await resp.text().catch(() => '');
      let errJson: any = null;
      try {
        errJson = errText ? JSON.parse(errText) : null;
      } catch {
        errJson = null;
      }
      const classified = classifyVideoTransportError(
        { message: errJson?.error || errText.slice(0, 240) },
        resp.status
      );
      logVideoStage(
        'local-render',
        traceId,
        'finalize-mp4:server-error-fallback',
        {
          httpStatus: resp.status,
          elapsedMs: finalizeElapsedMs,
          category: classified.category,
          isTimeout: classified.isTimeout,
          isPermissionError: classified.isPermissionError,
          serverError: errJson?.error || errText.slice(0, 240),
          serverCode: errJson?.code,
          fallbackExtension: finalExtension,
        },
        'error'
      );
    }
  } catch (finalizeErr: any) {
    if (options.signal?.aborted) {
      const abortErr = new Error('Finalização MP4 interrompida.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const finalizeElapsedMs = Math.round(performance.now() - finalizeStartedAt);
    finalizeDurationMs = finalizeElapsedMs;
    const classified = classifyVideoTransportError(finalizeErr);
    logVideoStage(
      'local-render',
      traceId,
      'finalize-mp4:transport-error-fallback',
      {
        elapsedMs: finalizeElapsedMs,
        category: classified.category,
        isTimeout: classified.isTimeout,
        isPermissionError: classified.isPermissionError,
        code: classified.code,
        detail: classified.detail,
        fallbackExtension: finalExtension,
      },
      'error'
    );
  } finally {
    window.clearTimeout(finalizeTimer);
    options.signal?.removeEventListener('abort', onExternalFinalizeAbort);
  }

  const totalRenderElapsedMs = Math.round(performance.now() - renderStartedAt);
  const videoUrl = URL.createObjectURL(finalBlob);

  logVideoStage('local-render', traceId, 'render:complete', {
    totalElapsedMs: totalRenderElapsedMs,
    finalizeElapsedMs: finalizeDurationMs,
    effectiveFps,
    renderMode,
    workerTransferMode,
    finalExtension,
    finalMimeType,
    finalSizeBytes: finalBlob.size,
    dims: `${width}x${height}`,
    hasAudio,
  });

  const avgFrameMs =
    renderedFrameCount > 0
      ? Number((frameLoopElapsedMs / renderedFrameCount).toFixed(1))
      : 0;

  return {
    videoUrl,
    mimeType: finalMimeType,
    extension: finalExtension,
    aspectRatio: options.aspectRatio,
    resolution,
    width,
    height,
    duration: options.duration,
    engineId,
    hasAudio,
    sizeBytes: finalBlob.size,
    renderElapsedMs: totalRenderElapsedMs,
    finalizeElapsedMs: finalizeDurationMs,
    effectiveFps,
    renderMode,
    workerTransferMode,
    stageTimings: {
      imagesLoadMs: imagesLoadElapsedMs,
      depthMapMs: depthMapElapsedMs,
      frameLoopMs: frameLoopElapsedMs,
      finalizeMs: finalizeDurationMs,
      totalFrames: renderedFrameCount,
      avgFrameMs,
    },
  };
}
