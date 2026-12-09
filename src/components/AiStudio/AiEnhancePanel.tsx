import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload,
  Sparkles,
  Download,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  SlidersHorizontal,
  X,
  Database,
  Trash2,
} from 'lucide-react';
import {
  AiPhotoDiagnosis,
  AiPhotoGrade,
  VehicleLabContextInput,
} from '../../creative/aiImageLabEngine';
import { analyzeVehicleImageWithAi } from '../../services/geminiService';
import { GeminiErrorDiagnosticPanel } from '../GeminiErrorDiagnosticPanel';
import type { GeminiBackendErrorDiagnostic } from '../../utils/videoDebugLogger';
import type { ColorBalanceProfile } from './colorBalanceAnalyzer';
import {
  BatchQueueProgress,
  DEFAULT_IMAGE_BATCH_SIZE,
  runInBatches,
} from '../../workers/batchQueue';
import type {
  ImageProcessorBatchItem,
  ImageProcessorBatchRequest,
  ImageProcessorEnhanceRequest,
  ImageProcessorEnhanceResponse,
  ImageProcessorItemResult,
  ImageProcessorWorkerResponse,
} from '../../workers/imageProcessor.worker';
import {
  buildEnhanceRenderKey,
  clearEnhanceCache,
  computeBlobFingerprint,
  computeStringFingerprint,
  getCachedPreprocessRecord,
  getCachedRenderRecord,
  saveCachedPreprocessRecord,
  saveCachedRenderRecord,
  updateCachedPhotoSessionState,
} from './enhanceCacheDb';
import { releaseCanvasMemory } from '../../utils/memoryOptimization';

interface QueuedPhotoEntry {
  id: string;
  name: string;
  imageKey: string | null;
  previewUrl: string;
  sourceBlob: Blob | null;
  width: number;
  height: number;
  status: 'queued' | 'processing' | 'done' | 'error';
  colorProfile: ColorBalanceProfile | null;
  diagnosis?: AiPhotoDiagnosis | null;
  restoredFromCache?: boolean;
  usedOffscreenCanvas?: boolean;
}

export interface AiEnhancePanelProps {
  /** Optional initial image URL or data URL (e.g., from an active listing) */
  initialImageUrl?: string;
  /** Optional listing context sent alongside the photo during Gemini analysis */
  vehicleContext?: VehicleLabContextInput;
  /** Optional callback when an enhanced PNG data URL is exported */
  onEnhancedExport?: (dataUrl: string) => void;
}

const NEUTRAL_GRADE: AiPhotoGrade = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  clarity: 0,
  vignette: 0,
  skyTintHex: '#0b1220',
  skyTintStrength: 0,
};

const QUICK_ENHANCE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  grade: AiPhotoGrade;
}> = [
  {
    id: 'showroom',
    label: 'Showroom',
    grade: {
      exposure: 0.06,
      contrast: 0.2,
      saturation: 0.12,
      warmth: 0.04,
      clarity: 0.28,
      vignette: 0.14,
      skyTintHex: '#1e293b',
      skyTintStrength: 0.14,
    },
  },
  {
    id: 'golden',
    label: 'Luz Dourada',
    grade: {
      exposure: 0.04,
      contrast: 0.22,
      saturation: 0.16,
      warmth: 0.26,
      clarity: 0.24,
      vignette: 0.2,
      skyTintHex: '#7c4a1d',
      skyTintStrength: 0.22,
    },
  },
  {
    id: 'crisp-steel',
    label: 'Aço Limpo',
    grade: {
      exposure: 0.08,
      contrast: 0.24,
      saturation: 0.06,
      warmth: -0.14,
      clarity: 0.34,
      vignette: 0.12,
      skyTintHex: '#0f172a',
      skyTintStrength: 0.16,
    },
  },
  {
    id: 'natural',
    label: 'Original',
    grade: NEUTRAL_GRADE,
  },
];

function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

async function blitBlobToCanvas(canvas: HTMLCanvasElement, blob: Blob): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob);
      if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0);
      return;
    } finally {
      bitmap?.close();
    }
  }

  // Fallback for browsers without createImageBitmap
  const objectUrl = URL.createObjectURL(blob);
  try {
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width || 1280;
        const h = img.naturalHeight || img.height || 853;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve();
      };
      img.onerror = () => reject(new Error('Falha ao desenhar imagem processada.'));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const AiEnhancePanel: React.FC<AiEnhancePanelProps> = ({
  initialImageUrl,
  vehicleContext,
  onEnhancedExport,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string>(initialImageUrl || '');
  const [activeImageKey, setActiveImageKey] = useState<string | null>(null);
  const [activeSourceBlob, setActiveSourceBlob] = useState<Blob | null>(null);
  const [enhancedBlob, setEnhancedBlob] = useState<Blob | null>(null);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);

  const [grade, setGrade] = useState<AiPhotoGrade>(QUICK_ENHANCE_PRESETS[0].grade);
  const [activePresetId, setActivePresetId] = useState<string>('showroom');
  const [showFineTune, setShowFineTune] = useState(false);

  const [diagnosis, setDiagnosis] = useState<AiPhotoDiagnosis | null>(null);
  const [colorProfile, setColorProfile] = useState<ColorBalanceProfile | null>(null);
  const [isPreAnalyzingColors, setIsPreAnalyzingColors] = useState(false);
  const [isRenderingWorker, setIsRenderingWorker] = useState(false);
  const [preserveWhiteBalance, setPreserveWhiteBalance] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDiagnostic, setErrorDiagnostic] = useState<GeminiBackendErrorDiagnostic | null>(null);

  // Batch Queue state (processes uploaded photos in groups of 3 via OffscreenCanvas worker)
  const [photoQueue, setPhotoQueue] = useState<QueuedPhotoEntry[]>([]);
  const [activeQueueId, setActiveQueueId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchQueueProgress | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const enhancedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageWorkerRef = useRef<Worker | null>(null);
  const pendingBatchesRef = useRef<
    Map<number, (results: ImageProcessorItemResult[]) => void>
  >(new Map());
  const pendingRendersRef = useRef<
    Map<number, (result: ImageProcessorEnhanceResponse) => void>
  >(new Map());
  const nextMessageIdRef = useRef(0);
  const latestRenderIdRef = useRef(0);
  const batchAbortRef = useRef<AbortController | null>(null);
  const activeQueueIdRef = useRef<string | null>(null);
  const managedObjectUrlsRef = useRef<Set<string>>(new Set());

  const registerObjectUrl = useCallback((blob: Blob): string => {
    const url = URL.createObjectURL(blob);
    managedObjectUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeManagedUrls = useCallback(() => {
    for (const url of managedObjectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    managedObjectUrlsRef.current.clear();
  }, []);

  useEffect(() => {
    activeQueueIdRef.current = activeQueueId;
  }, [activeQueueId]);

  // Always revoke managed blob: URLs and release canvas GPU buffer on unmount
  useEffect(() => {
    return () => {
      batchAbortRef.current?.abort();
      revokeManagedUrls();
      releaseCanvasMemory(enhancedCanvasRef.current);
    };
  }, [revokeManagedUrls]);

  // Lifecycle of dedicated OffscreenCanvas imageProcessor Web Worker
  useEffect(() => {
    if (typeof Worker === 'undefined') return;
    try {
      const worker = new Worker(
        new URL('../../workers/imageProcessor.worker.ts', import.meta.url),
        { type: 'module' }
      );
      worker.onmessage = (event: MessageEvent<ImageProcessorWorkerResponse>) => {
        const msg = event.data;
        if (msg.type === 'enhance_render_result') {
          const resolveRender = pendingRendersRef.current.get(msg.requestId);
          if (resolveRender) {
            pendingRendersRef.current.delete(msg.requestId);
            resolveRender(msg);
          }
          return;
        }
        const resolveBatch = pendingBatchesRef.current.get(msg.batchId);
        if (resolveBatch) {
          pendingBatchesRef.current.delete(msg.batchId);
          resolveBatch(msg.results);
        }
      };
      worker.onerror = () => {
        for (const [, resolve] of pendingBatchesRef.current.entries()) {
          resolve([]);
        }
        pendingBatchesRef.current.clear();
        for (const [reqId, resolve] of pendingRendersRef.current.entries()) {
          resolve({
            type: 'enhance_render_result',
            requestId: reqId,
            enhancedBlob: null,
            width: 0,
            height: 0,
            usedOffscreenCanvas: false,
            error: 'Worker de imagem interrompido.',
          });
        }
        pendingRendersRef.current.clear();
        setIsPreAnalyzingColors(false);
        setIsRenderingWorker(false);
      };
      imageWorkerRef.current = worker;
      return () => {
        worker.terminate();
        imageWorkerRef.current = null;
        pendingBatchesRef.current.clear();
        pendingRendersRef.current.clear();
      };
    } catch {
      imageWorkerRef.current = null;
    }
  }, []);

  const dispatchPreprocessBatch = useCallback(
    (items: ImageProcessorBatchItem[]): Promise<ImageProcessorItemResult[]> => {
      const worker = imageWorkerRef.current;
      if (!worker) {
        return Promise.resolve(
          items.map((item) => ({
            id: item.id,
            imageKey: item.imageUrl ? `url:${computeStringFingerprint(item.imageUrl)}` : null,
            width: 0,
            height: 0,
            previewBlob: item.blob ?? null,
            profile: null,
            usedOffscreenCanvas: false,
            error: 'Web Worker indisponível neste navegador.',
          }))
        );
      }
      const batchId = ++nextMessageIdRef.current;
      return new Promise((resolve) => {
        pendingBatchesRef.current.set(batchId, resolve);
        const payload: ImageProcessorBatchRequest = {
          type: 'preprocess_batch',
          batchId,
          items,
        };
        worker.postMessage(payload);
      });
    },
    []
  );

  const dispatchEnhanceRender = useCallback(
    (
      sourceBlob: Blob,
      targetGrade: AiPhotoGrade,
      profile: ColorBalanceProfile | null,
      preserveWb: boolean
    ): Promise<ImageProcessorEnhanceResponse> => {
      const worker = imageWorkerRef.current;
      const requestId = ++nextMessageIdRef.current;
      if (!worker) {
        return Promise.resolve({
          type: 'enhance_render_result',
          requestId,
          enhancedBlob: sourceBlob,
          width: 0,
          height: 0,
          usedOffscreenCanvas: false,
        });
      }
      return new Promise((resolve) => {
        pendingRendersRef.current.set(requestId, resolve);
        const payload: ImageProcessorEnhanceRequest = {
          type: 'enhance_render',
          requestId,
          sourceBlob,
          grade: targetGrade,
          colorProfile: profile,
          preserveWhiteBalance: preserveWb,
          maxDim: 1440,
        };
        worker.postMessage(payload);
      });
    },
    []
  );

  // External listing initialImageUrl: check IndexedDB first, else pre-process entirely inside Web Worker
  useEffect(() => {
    if (!initialImageUrl || photoQueue.length > 0) return;

    let cancelled = false;
    const urlKey = `url:${computeStringFingerprint(initialImageUrl)}`;
    setSourceUrl(initialImageUrl);
    setErrorMsg(null);
    setCacheNotice(null);

    const loadExternalPhoto = async () => {
      setIsPreAnalyzingColors(true);
      const cached = await getCachedPreprocessRecord(urlKey);
      if (cancelled) return;

      if (cached && cached.previewBlob) {
        setActiveImageKey(cached.imageKey);
        setActiveSourceBlob(cached.previewBlob);
        setDimensions({ w: cached.width, h: cached.height });
        setColorProfile(cached.colorProfile);
        if (cached.lastGrade) setGrade(cached.lastGrade);
        if (cached.lastPresetId) setActivePresetId(cached.lastPresetId);
        if (typeof cached.lastPreserveWhiteBalance === 'boolean') {
          setPreserveWhiteBalance(cached.lastPreserveWhiteBalance);
        }
        if (cached.lastDiagnosis) setDiagnosis(cached.lastDiagnosis);
        setCacheNotice('Restaurado instantaneamente do cache IndexedDB');
        setIsPreAnalyzingColors(false);
        return;
      }

      // Off-thread fetch + OffscreenCanvas resize + 256px chromatic analysis in Web Worker
      const results = await dispatchPreprocessBatch([
        {
          id: 'external-listing-photo',
          imageUrl: initialImageUrl,
          maxPreviewDim: 1440,
          maxSampleDim: 256,
        },
      ]);
      if (cancelled) return;

      const res = results[0];
      if (res && res.previewBlob) {
        const resolvedKey = urlKey;
        setActiveImageKey(resolvedKey);
        setActiveSourceBlob(res.previewBlob);
        if (res.width > 0 && res.height > 0) {
          setDimensions({ w: res.width, h: res.height });
        }
        setColorProfile(res.profile);

        // Save in IndexedDB under both URL key and content SHA key for instant future edits
        void saveCachedPreprocessRecord({
          imageKey: resolvedKey,
          width: res.width,
          height: res.height,
          previewBlob: res.previewBlob,
          colorProfile: res.profile,
          updatedAt: Date.now(),
        });
        if (res.imageKey && res.imageKey !== resolvedKey) {
          void saveCachedPreprocessRecord({
            imageKey: res.imageKey,
            width: res.width,
            height: res.height,
            previewBlob: res.previewBlob,
            colorProfile: res.profile,
            updatedAt: Date.now(),
          });
        }
      } else {
        setColorProfile(null);
      }
      setIsPreAnalyzingColors(false);
    };

    void loadExternalPhoto();

    return () => {
      cancelled = true;
    };
  }, [initialImageUrl, photoQueue.length, dispatchPreprocessBatch]);

  // Off-thread enhancement + IndexedDB render cache lookup whenever source, grade, or WB profile changes
  useEffect(() => {
    if (!activeSourceBlob || !enhancedCanvasRef.current) return;

    const myRenderToken = ++latestRenderIdRef.current;
    let cancelled = false;

    const runRender = async () => {
      const renderKey = activeImageKey
        ? buildEnhanceRenderKey(activeImageKey, grade, preserveWhiteBalance)
        : null;

      // 1. Instant IndexedDB cache hit check
      if (renderKey) {
        const cachedRender = await getCachedRenderRecord(renderKey);
        if (cancelled || myRenderToken !== latestRenderIdRef.current) return;
        if (cachedRender?.enhancedBlob && enhancedCanvasRef.current) {
          await blitBlobToCanvas(enhancedCanvasRef.current, cachedRender.enhancedBlob);
          if (cancelled || myRenderToken !== latestRenderIdRef.current) return;
          setEnhancedBlob(cachedRender.enhancedBlob);
          setIsRenderingWorker(false);
          setCacheNotice('Resultado carregado instantaneamente do cache');
          if (activeImageKey) {
            void updateCachedPhotoSessionState(activeImageKey, {
              lastGrade: grade,
              lastPresetId: activePresetId,
              lastPreserveWhiteBalance: preserveWhiteBalance,
            });
          }
          return;
        }
      }

      // 2. Cache miss: execute entire LUT + WB + sky + vignette pipeline inside OffscreenCanvas Worker
      setIsRenderingWorker(true);
      const result = await dispatchEnhanceRender(
        activeSourceBlob,
        grade,
        colorProfile,
        preserveWhiteBalance
      );

      if (cancelled || myRenderToken !== latestRenderIdRef.current) return;
      setIsRenderingWorker(false);

      const outputBlob = result.enhancedBlob || activeSourceBlob;
      if (enhancedCanvasRef.current && outputBlob) {
        await blitBlobToCanvas(enhancedCanvasRef.current, outputBlob);
      }
      if (cancelled || myRenderToken !== latestRenderIdRef.current) return;

      setEnhancedBlob(outputBlob);
      setCacheNotice(null);

      // 3. Persist rendered output + last edit state in IndexedDB
      if (renderKey && activeImageKey && result.enhancedBlob) {
        void saveCachedRenderRecord({
          renderKey,
          imageKey: activeImageKey,
          width: result.width,
          height: result.height,
          enhancedBlob: result.enhancedBlob,
          updatedAt: Date.now(),
        });
        void updateCachedPhotoSessionState(activeImageKey, {
          lastGrade: grade,
          lastPresetId: activePresetId,
          lastPreserveWhiteBalance: preserveWhiteBalance,
        });
      }
    };

    void runRender();

    return () => {
      cancelled = true;
    };
  }, [
    activeSourceBlob,
    activeImageKey,
    grade,
    activePresetId,
    colorProfile,
    preserveWhiteBalance,
    dispatchEnhanceRender,
  ]);

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const validFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (validFiles.length === 0) {
        setErrorMsg('Arquivo inválido. Selecione fotos JPG, PNG ou WebP.');
        return;
      }

      setErrorMsg(null);
      setCacheNotice(null);
      batchAbortRef.current?.abort();
      const abortController = new AbortController();
      batchAbortRef.current = abortController;
      revokeManagedUrls();

      // Step 1: Compute SHA-256 content fingerprints & check IndexedDB persistent cache
      // without touching the main-thread canvas!
      const prepared: QueuedPhotoEntry[] = [];
      const uncachedEntries: Array<{ entry: QueuedPhotoEntry; rawFile: File }> = [];
      let restoredFirstState: {
        grade?: AiPhotoGrade;
        presetId?: string;
        preserveWb?: boolean;
        diagnosis?: AiPhotoDiagnosis | null;
      } | null = null;

      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        const imageKey = await computeBlobFingerprint(file);
        if (abortController.signal.aborted) return;

        const cached = await getCachedPreprocessRecord(imageKey);
        if (abortController.signal.aborted) return;

        if (cached && cached.previewBlob) {
          const previewUrl = registerObjectUrl(cached.previewBlob);
          const entry: QueuedPhotoEntry = {
            id: `q-${Date.now()}-${i}`,
            name: file.name || `Foto ${i + 1}`,
            imageKey,
            previewUrl,
            sourceBlob: cached.previewBlob,
            width: cached.width,
            height: cached.height,
            status: 'done',
            colorProfile: cached.colorProfile,
            diagnosis: cached.lastDiagnosis ?? null,
            restoredFromCache: true,
            usedOffscreenCanvas: true,
          };
          prepared.push(entry);
          if (i === 0) {
            restoredFirstState = {
              grade: cached.lastGrade,
              presetId: cached.lastPresetId,
              preserveWb: cached.lastPreserveWhiteBalance,
              diagnosis: cached.lastDiagnosis,
            };
          }
        } else {
          // Immediate lightweight blob URL preview while the Worker pre-processes in groups of 3
          const previewUrl = registerObjectUrl(file);
          const entry: QueuedPhotoEntry = {
            id: `q-${Date.now()}-${i}`,
            name: file.name || `Foto ${i + 1}`,
            imageKey,
            previewUrl,
            sourceBlob: file,
            width: 0,
            height: 0,
            status: 'queued',
            colorProfile: null,
            restoredFromCache: false,
          };
          prepared.push(entry);
          uncachedEntries.push({ entry, rawFile: file });
        }
      }

      if (prepared.length === 0 || abortController.signal.aborted) {
        setErrorMsg('Não foi possível processar os arquivos selecionados.');
        return;
      }

      setPhotoQueue(prepared);
      const first = prepared[0];
      setActiveQueueId(first.id);
      setActiveImageKey(first.imageKey);
      setSourceUrl(first.previewUrl);
      setActiveSourceBlob(first.sourceBlob);
      setDimensions(first.width > 0 ? { w: first.width, h: first.height } : null);
      setColorProfile(first.colorProfile);
      setDiagnosis(restoredFirstState?.diagnosis ?? null);
      setGrade(restoredFirstState?.grade ?? QUICK_ENHANCE_PRESETS[0].grade);
      setActivePresetId(restoredFirstState?.presetId ?? 'showroom');
      if (typeof restoredFirstState?.preserveWb === 'boolean') {
        setPreserveWhiteBalance(restoredFirstState.preserveWb);
      }

      if (first.restoredFromCache) {
        setCacheNotice('Imagem reconhecida no cache IndexedDB · carregamento instantâneo');
        setIsPreAnalyzingColors(false);
      } else {
        setIsPreAnalyzingColors(true);
      }

      if (uncachedEntries.length === 0) {
        setBatchProgress(null);
        return;
      }

      // Step 2: Process only uncached photos strictly in groups of 3 via OffscreenCanvas Web Worker
      await runInBatches(
        uncachedEntries,
        async (batch) => {
          const batchIds = new Set(batch.map((b) => b.entry.id));
          setPhotoQueue((prev) =>
            prev.map((item) =>
              batchIds.has(item.id) ? { ...item, status: 'processing' } : item
            )
          );

          const workerItems: ImageProcessorBatchItem[] = batch.map(({ entry, rawFile }) => ({
            id: entry.id,
            blob: rawFile,
            maxPreviewDim: 1440,
            maxSampleDim: 256,
          }));

          return dispatchPreprocessBatch(workerItems);
        },
        {
          batchSize: DEFAULT_IMAGE_BATCH_SIZE,
          signal: abortController.signal,
          onBatchComplete: (batchResults, progress) => {
            setBatchProgress(progress);
            const resultById = new Map(batchResults.map((r) => [r.id, r]));

            // Persist each freshly processed photo into IndexedDB immediately
            for (const res of batchResults) {
              if (res.imageKey && res.previewBlob) {
                void saveCachedPreprocessRecord({
                  imageKey: res.imageKey,
                  width: res.width,
                  height: res.height,
                  previewBlob: res.previewBlob,
                  colorProfile: res.profile,
                  updatedAt: Date.now(),
                });
              }
            }

            setPhotoQueue((prev) =>
              prev.map((entry) => {
                const res = resultById.get(entry.id);
                if (!res) return entry;
                const nextBlob = res.previewBlob || entry.sourceBlob;
                return {
                  ...entry,
                  imageKey: res.imageKey || entry.imageKey,
                  sourceBlob: nextBlob,
                  width: res.width || entry.width,
                  height: res.height || entry.height,
                  status: res.profile ? 'done' : 'error',
                  colorProfile: res.profile,
                  usedOffscreenCanvas: res.usedOffscreenCanvas,
                };
              })
            );

            // Apply the currently active photo's pre-processed blob & white-balance profile
            const currentId = activeQueueIdRef.current || first.id;
            const activeResult = resultById.get(currentId);
            if (activeResult) {
              if (activeResult.previewBlob) {
                setActiveSourceBlob(activeResult.previewBlob);
              }
              if (activeResult.width > 0 && activeResult.height > 0) {
                setDimensions({ w: activeResult.width, h: activeResult.height });
              }
              if (activeResult.imageKey) {
                setActiveImageKey(activeResult.imageKey);
              }
              if (activeResult.profile) {
                setColorProfile(activeResult.profile);
              }
              setIsPreAnalyzingColors(false);
            }
          },
        }
      );

      if (!abortController.signal.aborted) {
        setIsPreAnalyzingColors(false);
        setBatchProgress(null);
      }
    },
    [dispatchPreprocessBatch, registerObjectUrl, revokeManagedUrls]
  );

  const handleSelectQueuedPhoto = async (entry: QueuedPhotoEntry) => {
    setActiveQueueId(entry.id);
    setActiveImageKey(entry.imageKey);
    setSourceUrl(entry.previewUrl);
    setActiveSourceBlob(entry.sourceBlob);
    setDimensions(entry.width > 0 ? { w: entry.width, h: entry.height } : null);
    setColorProfile(entry.colorProfile);
    setIsPreAnalyzingColors(entry.status === 'queued' || entry.status === 'processing');
    setDiagnosis(entry.diagnosis ?? null);

    if (entry.imageKey) {
      const cached = await getCachedPreprocessRecord(entry.imageKey);
      if (cached) {
        if (cached.lastGrade) setGrade(cached.lastGrade);
        if (cached.lastPresetId) setActivePresetId(cached.lastPresetId);
        if (typeof cached.lastPreserveWhiteBalance === 'boolean') {
          setPreserveWhiteBalance(cached.lastPreserveWhiteBalance);
        }
        if (cached.lastDiagnosis) setDiagnosis(cached.lastDiagnosis);
        if (entry.restoredFromCache) {
          setCacheNotice('Restaurado instantaneamente do cache IndexedDB');
        }
      }
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      void handleFiles(files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleAnalyzeAndEnhance = async () => {
    if (!activeSourceBlob) {
      setErrorMsg('Envie uma foto pelo seletor de upload para executar a análise automática por IA.');
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);
    setErrorDiagnostic(null);
    const dataUrl = await blobToDataUrl(activeSourceBlob);
    if (!dataUrl) {
      setIsAnalyzing(false);
      setErrorMsg('Não foi possível preparar a foto para análise.');
      return;
    }

    const res = await analyzeVehicleImageWithAi({
      imageDataUrl: dataUrl,
      vehicle: vehicleContext || { titulo: 'Caminhão Pesado' },
    });
    setIsAnalyzing(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      setErrorDiagnostic(res.diagnostic || null);
      return;
    }

    setDiagnosis(res.diagnosis);
    const recommendedGrade = res.proposals[0]?.grade;
    if (recommendedGrade) {
      setGrade(recommendedGrade);
      setActivePresetId('ai');
    }

    // Persist Gemini diagnosis & recommended grade into IndexedDB for instant reload later
    if (activeImageKey) {
      void updateCachedPhotoSessionState(activeImageKey, {
        lastDiagnosis: res.diagnosis,
        lastGrade: recommendedGrade || grade,
        lastPresetId: recommendedGrade ? 'ai' : activePresetId,
        lastPreserveWhiteBalance: preserveWhiteBalance,
      });
    }
  };

  const handleSelectPreset = (presetId: string, presetGrade: AiPhotoGrade) => {
    setActivePresetId(presetId);
    setGrade(presetGrade);
  };

  const handleClearCache = async () => {
    await clearEnhanceCache();
    setCacheNotice('Cache local limpo com sucesso');
  };

  const handleDownloadEnhanced = async () => {
    if (!enhancedBlob) return;
    if (onEnhancedExport) {
      const dataUrl = await blobToDataUrl(enhancedBlob);
      if (dataUrl) onEnhancedExport(dataUrl);
    }
    const url = URL.createObjectURL(enhancedBlob);
    const link = document.createElement('a');
    link.download = `foto-realcada-${Date.now()}.png`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section
      data-testid="ai-enhance-panel"
      className="bg-white dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10 rounded-2xl p-5 sm:p-6 space-y-6"
    >
      {/* Top Minimalist Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/10">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Análise Fotográfica · Web Worker OffscreenCanvas · Cache IndexedDB
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Realce Visual com IA
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.03] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{sourceUrl ? 'Enviar Fotos (Lote)' : 'Enviar Fotos'}</span>
          </button>

          <button
            type="button"
            data-testid="ai-enhance-btn-analyze"
            onClick={() => void handleAnalyzeAndEnhance()}
            disabled={!activeSourceBlob || isAnalyzing}
            className="px-4 py-2 rounded-lg bg-slate-950 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 disabled:opacity-45 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isAnalyzing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Analisando...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Analisar e Realçar com IA</span>
              </>
            )}
          </button>

          {enhancedBlob && (
            <button
              type="button"
              data-testid="ai-enhance-btn-download"
              onClick={() => void handleDownloadEnhanced()}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/[0.06] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar PNG</span>
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileInput}
          className="hidden"
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setErrorDiagnostic(null);
              }}
              aria-label="Fechar aviso"
              className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {errorDiagnostic && <GeminiErrorDiagnosticPanel diagnostic={errorDiagnostic} />}
        </div>
      )}

      {/* Empty Upload Dropzone OR Pure CSS Grid Side-by-Side Before/After Comparator */}
      {!sourceUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`rounded-2xl border border-dashed py-16 px-6 text-center transition-colors cursor-pointer space-y-3 ${
            isDraggingFile
              ? 'border-slate-950 dark:border-white bg-slate-100/80 dark:bg-white/[0.06]'
              : 'border-slate-300 dark:border-white/20 bg-slate-50/60 dark:bg-white/[0.02] hover:border-slate-400 dark:hover:border-white/35'
          }`}
        >
          <div className="w-11 h-11 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0f141e] mx-auto flex items-center justify-center text-slate-700 dark:text-slate-200">
            <Upload className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Arraste uma ou várias fotos do caminhão ou clique para selecionar
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              JPG, PNG ou WebP · Processamento 100% fora da thread principal + cache persistente IndexedDB
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Batch Queue Filmstrip when multiple photos are uploaded */}
          {photoQueue.length > 1 && (
            <div
              data-testid="ai-enhance-batch-queue"
              className="space-y-2 pb-4 border-b border-slate-200 dark:border-white/10"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Fila em Lote · {photoQueue.length} fotos (grupos de 3)
                </span>
                <span className="tabular-nums">
                  {batchProgress
                    ? `Lote ${batchProgress.batchIndex}/${batchProgress.totalBatches} · ${batchProgress.completed} de ${batchProgress.total} processadas`
                    : `${photoQueue.filter((p) => p.status === 'done').length} de ${photoQueue.length} prontas`}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {photoQueue.map((entry, idx) => {
                  const isCurrent = entry.id === activeQueueId;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => void handleSelectQueuedPhoto(entry)}
                      className={`group text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-slate-950 dark:border-white ring-2 ring-slate-950/20 dark:ring-white/25'
                          : 'border-slate-200 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/25'
                      }`}
                    >
                      <div className="aspect-[4/3] bg-slate-100 dark:bg-[#06080c] overflow-hidden">
                        <img
                          src={entry.previewUrl}
                          alt={entry.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="px-2 py-1 flex items-center justify-between gap-1 text-[11px] bg-white dark:bg-[#0B0E14]">
                        <span className="truncate text-slate-700 dark:text-slate-300 tabular-nums">
                          #{idx + 1}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                          {entry.restoredFromCache
                            ? 'Cache'
                            : entry.status === 'done'
                              ? 'Pronta'
                              : entry.status === 'processing'
                                ? 'Worker'
                                : entry.status === 'error'
                                  ? 'Erro'
                                  : 'Na fila'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Enhance Presets + Fine Tune Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Perfis de realce"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/[0.04]"
            >
              {QUICK_ENHANCE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset.id, preset.grade)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activePresetId === preset.id
                      ? 'bg-white dark:bg-white/15 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              {activePresetId === 'ai' && (
                <span className="px-3 py-1.5 rounded-md bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold whitespace-nowrap">
                  Calibrado por IA
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={preserveWhiteBalance}
                  onChange={(e) => setPreserveWhiteBalance(e.target.checked)}
                  className="rounded accent-slate-900 dark:accent-white"
                />
                <span>Preservar balanço de branco</span>
              </label>

              <button
                type="button"
                onClick={() => setShowFineTune((v) => !v)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showFineTune ? 'Ocultar Ajustes' : 'Ajuste Fino'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectPreset('natural', NEUTRAL_GRADE)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                title="Restaurar original"
                aria-label="Restaurar foto original"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void handleClearCache()}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors cursor-pointer"
                title="Limpar cache IndexedDB"
                aria-label="Limpar cache local de processamento"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Minimalist Worker Color Pre-Analysis, White Balance & IndexedDB Cache Strip */}
          {(colorProfile || isPreAnalyzingColors || cacheNotice) && (
            <div
              data-testid="ai-enhance-color-profile"
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 border-y border-slate-200/80 dark:border-white/10 text-xs text-slate-600 dark:text-slate-400"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Cores dominantes
                </span>
                {isPreAnalyzingColors ? (
                  <span>Pré-processando no Web Worker...</span>
                ) : (
                  colorProfile && (
                    <div className="flex items-center gap-2">
                      {colorProfile.dominantColors.map((swatch) => (
                        <span
                          key={swatch.hex}
                          className="inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums"
                          title={`Cor dominante ${swatch.hex} (${Math.round(swatch.ratio * 100)}%)`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-black/15 dark:border-white/20 shrink-0"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <span>{swatch.hex}</span>
                        </span>
                      ))}
                    </div>
                  )
                )}
              </div>

              <div className="flex items-center gap-2.5 text-[11px] tabular-nums flex-wrap">
                {cacheNotice && (
                  <span
                    data-testid="ai-enhance-cache-notice"
                    className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium"
                  >
                    <Database className="w-3 h-3" />
                    <span>{cacheNotice}</span>
                  </span>
                )}
                {colorProfile && (
                  <>
                    <span>
                      {colorProfile.hasNeutralCabHighlights
                        ? 'Cabine clara protegida'
                        : 'Referência neutra travada'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Branco ref. RGB({colorProfile.whiteReference.r}, {colorProfile.whiteReference.g},{' '}
                      {colorProfile.whiteReference.b})
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Pure CSS Grid Side-by-Side Before / After Comparator */}
          <div
            data-testid="ai-enhance-grid-compare"
            className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch"
          >
            {/* BEFORE */}
            <figure className="flex flex-col space-y-2">
              <figcaption className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">Antes · Original</span>
                {dimensions && (
                  <span className="tabular-nums font-mono">
                    {dimensions.w} × {dimensions.h} px
                  </span>
                )}
              </figcaption>
              <div className="flex-1 rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#06080c] aspect-[4/3] flex items-center justify-center">
                <img
                  src={sourceUrl}
                  alt="Foto original do caminhão"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
            </figure>

            {/* AFTER */}
            <figure className="flex flex-col space-y-2">
              <figcaption className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Depois · Realce Automático
                </span>
                <span className="tabular-nums">
                  {isRenderingWorker
                    ? 'Processando no Worker...'
                    : `Contraste ${Math.round(grade.contrast * 100)}% · Nitidez ${Math.round(grade.clarity * 100)}%`}
                </span>
              </figcaption>
              <div className="flex-1 rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#06080c] aspect-[4/3] flex items-center justify-center">
                <canvas
                  ref={enhancedCanvasRef}
                  data-testid="ai-enhance-canvas-after"
                  className="w-full h-full object-contain block"
                />
              </div>
            </figure>
          </div>

          {/* Optional Minimalist Fine-Tune Strip */}
          {showFineTune && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-white/10 text-xs">
              {(
                [
                  { key: 'exposure', label: 'Exposição', min: -0.35, max: 0.35 },
                  { key: 'contrast', label: 'Contraste', min: -0.25, max: 0.55 },
                  { key: 'clarity', label: 'Nitidez Tonal', min: 0, max: 0.55 },
                  { key: 'warmth', label: 'Temperatura', min: -0.45, max: 0.45 },
                ] as const
              ).map((item) => (
                <label key={item.key} className="space-y-1.5 block">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>{item.label}</span>
                    <span className="tabular-nums font-mono">
                      {Math.round(grade[item.key] * 100)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={item.min}
                    max={item.max}
                    step={0.02}
                    value={grade[item.key]}
                    onChange={(e) => {
                      setActivePresetId('custom');
                      setGrade((prev) => ({ ...prev, [item.key]: Number(e.target.value) }));
                    }}
                    className="w-full accent-slate-900 dark:accent-white"
                  />
                </label>
              ))}
            </div>
          )}

          {/* Concise AI Visual Diagnosis Output */}
          {diagnosis && (
            <div className="pt-5 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-950 dark:text-white">Leitura da Foto</h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {diagnosis.summary}
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Pontos Fortes
                </h3>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {diagnosis.visualStrengths.length > 0 ? (
                    diagnosis.visualStrengths.map((s, idx) => <li key={`s-${idx}`}>{s}</li>)
                  ) : (
                    <li>Enquadramento adequado para destaque no catálogo.</li>
                  )}
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-semibold text-amber-700 dark:text-amber-400">
                  Pontos de Atenção
                </h3>
                <ul className="space-y-1 text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {diagnosis.detectedIssues.length > 0 ? (
                    diagnosis.detectedIssues.map((issue, idx) => <li key={`i-${idx}`}>{issue}</li>)
                  ) : (
                    <li>Nenhum defeito crítico detectado na iluminação ou bordas.</li>
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
