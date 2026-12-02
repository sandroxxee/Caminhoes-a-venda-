import type { VideoAiResolution, VideoAspectRatio, VideoDuration } from './videoAnimation';
import type {
  ColorGradeId,
  LocalEngineId,
  SoundtrackId,
} from './localVideoEngines';
import type { LocalVideoOverlayInfo, VideoResolution } from './videoFrameCompositor';
import type { PoolStrategy } from './videoAccountPool';

export const VIDEO_JOB_QUEUE_STORAGE_KEY = 'cv_video_job_queue_v1';
export const MAX_VIDEO_QUEUE_JOBS = 12;

export type VideoQueueJobStatus =
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface VideoQueueResultClipMeta {
  id: string;
  aspectRatio: VideoAspectRatio;
  resolutionLabel: string;
  duration: VideoDuration;
  extension: 'mp4' | 'webm';
  mimeType: string;
  sizeBytes?: number;
  accountLabel?: string;
  createdAt: string;
  /** Persistent URL (data:/http(s):) when available; temporary blob: URLs are omitted across reloads. */
  persistentUrl?: string;
}

export interface VideoQueueJob {
  id: string;
  traceId: string;
  userId?: string | null;
  status: VideoQueueJobStatus;
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  completedAt?: number;
  attempts: number;
  resumeCount: number;
  sessionInstanceId?: string | null;
  label: string;
  engineMode: 'local' | 'gemini';
  aiVideoModel: 'gemini-4-hydrogen' | 'gemini-omni-1.2-flash';
  formatMode: '16:9' | '9:16' | 'both';
  targetRatios: VideoAspectRatio[];
  completedRatios: VideoAspectRatio[];
  resolution: VideoResolution;
  aiResolution: VideoAiResolution;
  duration: VideoDuration;
  localEngineId: LocalEngineId;
  colorGrade: ColorGradeId;
  soundtrack: SoundtrackId;
  selectedPresetId: string;
  prompt: string;
  overlay: LocalVideoOverlayInfo;
  preferredAccountId: string;
  poolStrategy?: PoolStrategy;
  photoLabel: string;
  selectedListingUrl: string;
  /** Photo sources (data URLs or fetchable asset URLs) required to process or retry the job. */
  photos: string[];
  /** Lightweight source thumbnail or URL preview kept for history cards after pruning heavy payloads. */
  thumbnailPreview?: string;
  lastProgressNote?: string;
  errorMessage?: string;
  resultClipsMeta: VideoQueueResultClipMeta[];
}

export interface VideoJobQueueState {
  version: 1;
  paused: boolean;
  jobs: VideoQueueJob[];
}

export interface EnqueueVideoJobInput {
  traceId: string;
  userId?: string | null;
  label: string;
  engineMode: 'local' | 'gemini';
  aiVideoModel: 'gemini-4-hydrogen' | 'gemini-omni-1.2-flash';
  formatMode: '16:9' | '9:16' | 'both';
  targetRatios: VideoAspectRatio[];
  resolution: VideoResolution;
  aiResolution: VideoAiResolution;
  duration: VideoDuration;
  localEngineId: LocalEngineId;
  colorGrade: ColorGradeId;
  soundtrack: SoundtrackId;
  selectedPresetId: string;
  prompt: string;
  overlay: LocalVideoOverlayInfo;
  preferredAccountId: string;
  poolStrategy?: PoolStrategy;
  photoLabel: string;
  selectedListingUrl: string;
  photos: string[];
  thumbnailPreview?: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function createEmptyVideoJobQueueState(): VideoJobQueueState {
  return {
    version: 1,
    paused: false,
    jobs: [],
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

let sessionInstanceIdCache: string | null = null;
export function getQueueSessionInstanceId(): string {
  if (!sessionInstanceIdCache) {
    sessionInstanceIdCache = `vqs-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  }
  return sessionInstanceIdCache;
}

function isValidJobStatus(val: unknown): val is VideoQueueJobStatus {
  return (
    val === 'queued' ||
    val === 'processing' ||
    val === 'completed' ||
    val === 'failed' ||
    val === 'cancelled'
  );
}

function sanitizeLoadedJob(raw: any): VideoQueueJob | null {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
  if (!isValidJobStatus(raw.status)) return null;

  const targetRatios: VideoAspectRatio[] = Array.isArray(raw.targetRatios)
    ? raw.targetRatios.filter((r: unknown): r is VideoAspectRatio => r === '16:9' || r === '9:16')
    : ['9:16'];
  if (targetRatios.length === 0) {
    targetRatios.push('9:16');
  }

  const completedRatios: VideoAspectRatio[] = Array.isArray(raw.completedRatios)
    ? raw.completedRatios.filter(
        (r: unknown): r is VideoAspectRatio => r === '16:9' || r === '9:16'
      )
    : [];

  const photos = Array.isArray(raw.photos)
    ? raw.photos.filter((p: unknown): p is string => typeof p === 'string' && p.length > 0)
    : [];

  return {
    id: raw.id,
    traceId: typeof raw.traceId === 'string' ? raw.traceId : `job-${raw.id}`,
    userId: typeof raw.userId === 'string' ? raw.userId : null,
    status: raw.status,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    startedAt: typeof raw.startedAt === 'number' ? raw.startedAt : undefined,
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : undefined,
    attempts: typeof raw.attempts === 'number' && raw.attempts >= 0 ? raw.attempts : 0,
    resumeCount: typeof raw.resumeCount === 'number' && raw.resumeCount >= 0 ? raw.resumeCount : 0,
    sessionInstanceId:
      typeof raw.sessionInstanceId === 'string' ? raw.sessionInstanceId : null,
    label: typeof raw.label === 'string' ? raw.label : 'Vídeo do Estúdio',
    engineMode: raw.engineMode === 'gemini' ? 'gemini' : 'local',
    aiVideoModel:
      raw.aiVideoModel === 'gemini-omni-1.2-flash'
        ? 'gemini-omni-1.2-flash'
        : 'gemini-4-hydrogen',
    formatMode:
      raw.formatMode === '16:9' || raw.formatMode === '9:16' || raw.formatMode === 'both'
        ? raw.formatMode
        : '9:16',
    targetRatios,
    completedRatios,
    resolution:
      raw.resolution === '720p' ||
      raw.resolution === '1080p' ||
      raw.resolution === '1440p' ||
      raw.resolution === '4k'
        ? raw.resolution
        : '1080p',
    aiResolution:
      raw.aiResolution === '720p' ||
      raw.aiResolution === '1080p' ||
      raw.aiResolution === '4k'
        ? raw.aiResolution
        : '4k',
    duration:
      raw.duration === '5s' || raw.duration === '8s' || raw.duration === '10s'
        ? raw.duration
        : '5s',
    localEngineId:
      raw.localEngineId === 'parallax-3d' ||
      raw.localEngineId === 'showroom-led' ||
      raw.localEngineId === 'highway-speed' ||
      raw.localEngineId === 'editorial-clean'
        ? raw.localEngineId
        : 'parallax-3d',
    colorGrade:
      raw.colorGrade === 'natural' ||
      raw.colorGrade === 'showroom' ||
      raw.colorGrade === 'golden-hour' ||
      raw.colorGrade === 'night-pro'
        ? raw.colorGrade
        : 'showroom',
    soundtrack:
      raw.soundtrack === 'none' ||
      raw.soundtrack === 'commercial-beat' ||
      raw.soundtrack === 'cinema-epic'
        ? raw.soundtrack
        : 'commercial-beat',
    selectedPresetId:
      typeof raw.selectedPresetId === 'string' ? raw.selectedPresetId : 'reels-dynamic',
    prompt: typeof raw.prompt === 'string' ? raw.prompt : '',
    overlay:
      raw.overlay && typeof raw.overlay === 'object'
        ? {
            enabled: Boolean(raw.overlay.enabled),
            style:
              raw.overlay.style === 'strip' || raw.overlay.style === 'minimal'
                ? raw.overlay.style
                : 'cinema',
            badge: String(raw.overlay.badge || ''),
            title: String(raw.overlay.title || ''),
            priceText: String(raw.overlay.priceText || ''),
            subtitle: String(raw.overlay.subtitle || ''),
            whatsapp: String(raw.overlay.whatsapp || ''),
          }
        : {
            enabled: true,
            style: 'cinema',
            badge: '',
            title: '',
            priceText: '',
            subtitle: '',
            whatsapp: '',
          },
    preferredAccountId:
      typeof raw.preferredAccountId === 'string' ? raw.preferredAccountId : 'auto',
    poolStrategy:
      raw.poolStrategy === 'failover' || raw.poolStrategy === 'round-robin'
        ? raw.poolStrategy
        : undefined,
    photoLabel: typeof raw.photoLabel === 'string' ? raw.photoLabel : 'Foto carregada',
    selectedListingUrl:
      typeof raw.selectedListingUrl === 'string' ? raw.selectedListingUrl : '',
    photos,
    thumbnailPreview:
      typeof raw.thumbnailPreview === 'string' ? raw.thumbnailPreview : undefined,
    lastProgressNote:
      typeof raw.lastProgressNote === 'string' ? raw.lastProgressNote : undefined,
    errorMessage: typeof raw.errorMessage === 'string' ? raw.errorMessage : undefined,
    resultClipsMeta: Array.isArray(raw.resultClipsMeta) ? raw.resultClipsMeta : [],
  };
}

export function trimQueueJobsForBounds(
  jobs: VideoQueueJob[],
  maxJobs = MAX_VIDEO_QUEUE_JOBS
): VideoQueueJob[] {
  if (jobs.length <= maxJobs) return jobs;
  const active = jobs.filter((j) => j.status === 'queued' || j.status === 'processing');
  const finished = jobs
    .filter((j) => j.status !== 'queued' && j.status !== 'processing')
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const remainingSlots = Math.max(0, maxJobs - active.length);
  const kept = [...active, ...finished.slice(0, remainingSlots)];
  return kept.sort((a, b) => a.createdAt - b.createdAt);
}

function stripHeavyFinishedPayloads(jobs: VideoQueueJob[]): VideoQueueJob[] {
  return jobs.map((job) => {
    if (job.status === 'completed' || job.status === 'cancelled') {
      const compactThumb =
        job.thumbnailPreview ||
        (job.photos[0] && !job.photos[0].startsWith('data:')
          ? job.photos[0]
          : undefined);
      return {
        ...job,
        photos: job.photos.filter((p) => !p.startsWith('data:')),
        thumbnailPreview: compactThumb,
      };
    }
    return job;
  });
}

export function loadVideoJobQueue(storage: StorageLike | null = getDefaultStorage()): VideoJobQueueState {
  if (!storage) return createEmptyVideoJobQueueState();
  try {
    const raw = storage.getItem(VIDEO_JOB_QUEUE_STORAGE_KEY);
    if (!raw) return createEmptyVideoJobQueueState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.jobs)) {
      return createEmptyVideoJobQueueState();
    }
    const jobs = parsed.jobs
      .map(sanitizeLoadedJob)
      .filter((job: VideoQueueJob | null): job is VideoQueueJob => job !== null);
    return {
      version: 1,
      paused: Boolean(parsed.paused),
      jobs: trimQueueJobsForBounds(jobs),
    };
  } catch {
    return createEmptyVideoJobQueueState();
  }
}

export interface SaveVideoJobQueueResult {
  ok: boolean;
  compacted: boolean;
  error?: string;
}

export function saveVideoJobQueue(
  state: VideoJobQueueState,
  storage: StorageLike | null = getDefaultStorage()
): SaveVideoJobQueueResult {
  if (!storage) {
    return { ok: false, compacted: false, error: 'localStorage indisponível neste ambiente.' };
  }

  const normalized: VideoJobQueueState = {
    version: 1,
    paused: state.paused,
    jobs: trimQueueJobsForBounds(state.jobs),
  };

  try {
    storage.setItem(VIDEO_JOB_QUEUE_STORAGE_KEY, JSON.stringify(normalized));
    return { ok: true, compacted: false };
  } catch {
    // QuotaExceededError fallback 1: strip heavy data: URLs from completed/cancelled jobs
    const stripped: VideoJobQueueState = {
      ...normalized,
      jobs: stripHeavyFinishedPayloads(normalized.jobs),
    };
    try {
      storage.setItem(VIDEO_JOB_QUEUE_STORAGE_KEY, JSON.stringify(stripped));
      return { ok: true, compacted: true };
    } catch {
      // QuotaExceededError fallback 2: drop finished jobs oldest-first until queued/processing jobs fit
      const activeOnly = stripped.jobs.filter(
        (j) => j.status === 'queued' || j.status === 'processing' || j.status === 'failed'
      );
      const finished = stripped.jobs
        .filter((j) => j.status === 'completed' || j.status === 'cancelled')
        .sort((a, b) => b.updatedAt - a.updatedAt);

      while (finished.length > 0) {
        finished.pop();
        try {
          storage.setItem(
            VIDEO_JOB_QUEUE_STORAGE_KEY,
            JSON.stringify({
              ...stripped,
              jobs: [...activeOnly, ...finished].sort((a, b) => a.createdAt - b.createdAt),
            })
          );
          return { ok: true, compacted: true };
        } catch {
          // continue trimming finished jobs
        }
      }

      try {
        storage.setItem(
          VIDEO_JOB_QUEUE_STORAGE_KEY,
          JSON.stringify({ ...stripped, jobs: activeOnly })
        );
        return { ok: true, compacted: true };
      } catch (err: any) {
        return {
          ok: false,
          compacted: true,
          error:
            err?.message ||
            'Armazenamento local (localStorage) cheio para salvar novos itens da fila de vídeo.',
        };
      }
    }
  }
}

/**
 * Recovers any job left in `processing` from a previous page load / unmount
 * (detected when `sessionInstanceId !== currentSessionId`) back to `queued`
 * so the queue resumes automatically when the user reloads or returns.
 */
export function recoverInterruptedVideoJobs(
  state: VideoJobQueueState,
  currentSessionId: string = getQueueSessionInstanceId(),
  now: number = Date.now()
): { state: VideoJobQueueState; recoveredCount: number } {
  let recoveredCount = 0;
  const nextJobs = state.jobs.map((job) => {
    if (job.status === 'processing' && job.sessionInstanceId !== currentSessionId) {
      recoveredCount += 1;
      const doneCount = job.completedRatios.length;
      const totalCount = job.targetRatios.length;
      const progressHint =
        doneCount > 0 && doneCount < totalCount
          ? `Retomado automaticamente (${doneCount}/${totalCount} formato(s) já concluído(s))`
          : 'Retomado automaticamente após recarregar ou retornar ao estúdio';
      return {
        ...job,
        status: 'queued' as const,
        sessionInstanceId: null,
        updatedAt: now,
        resumeCount: (job.resumeCount || 0) + 1,
        lastProgressNote: progressHint,
      };
    }
    return job;
  });

  if (recoveredCount === 0) {
    return { state, recoveredCount: 0 };
  }
  return {
    state: { ...state, jobs: nextJobs },
    recoveredCount,
  };
}

export function enqueueVideoJob(
  state: VideoJobQueueState,
  input: EnqueueVideoJobInput,
  now: number = Date.now()
): { state: VideoJobQueueState; job: VideoQueueJob } {
  const id = `vjob-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const job: VideoQueueJob = {
    id,
    traceId: input.traceId,
    userId: input.userId ?? null,
    status: 'queued',
    createdAt: now,
    updatedAt: now,
    attempts: 0,
    resumeCount: 0,
    sessionInstanceId: null,
    label: input.label,
    engineMode: input.engineMode,
    aiVideoModel: input.aiVideoModel,
    formatMode: input.formatMode,
    targetRatios: [...input.targetRatios],
    completedRatios: [],
    resolution: input.resolution,
    aiResolution: input.aiResolution,
    duration: input.duration,
    localEngineId: input.localEngineId,
    colorGrade: input.colorGrade,
    soundtrack: input.soundtrack,
    selectedPresetId: input.selectedPresetId,
    prompt: input.prompt,
    overlay: { ...input.overlay },
    preferredAccountId: input.preferredAccountId,
    poolStrategy: input.poolStrategy,
    photoLabel: input.photoLabel,
    selectedListingUrl: input.selectedListingUrl,
    photos: [...input.photos],
    thumbnailPreview: input.thumbnailPreview || input.photos[0],
    lastProgressNote: 'Aguardando processamento na fila...',
    resultClipsMeta: [],
  };

  return {
    state: {
      ...state,
      jobs: trimQueueJobsForBounds([...state.jobs, job]),
    },
    job,
  };
}

export function pickNextQueuedVideoJob(
  state: VideoJobQueueState,
  userId?: string | null
): VideoQueueJob | null {
  if (state.paused) return null;
  const hasProcessing = state.jobs.some((j) => j.status === 'processing');
  if (hasProcessing) return null;

  const candidates = state.jobs
    .filter((j) => {
      if (j.status !== 'queued') return false;
      if (userId && j.userId && j.userId !== userId) return false;
      return true;
    })
    .sort((a, b) => a.createdAt - b.createdAt);

  return candidates[0] ?? null;
}

export function markVideoJobProcessing(
  state: VideoJobQueueState,
  jobId: string,
  sessionInstanceId: string = getQueueSessionInstanceId(),
  now: number = Date.now()
): VideoJobQueueState {
  return {
    ...state,
    jobs: state.jobs.map((job) =>
      job.id === jobId
        ? {
            ...job,
            status: 'processing',
            sessionInstanceId,
            startedAt: job.startedAt ?? now,
            updatedAt: now,
            attempts: job.attempts + 1,
            errorMessage: undefined,
            lastProgressNote:
              job.resumeCount > 0
                ? `Retomando processamento (retomada #${job.resumeCount})...`
                : 'Processando solicitação...',
          }
        : job
    ),
  };
}

export function markVideoJobRatioCompleted(
  state: VideoJobQueueState,
  jobId: string,
  ratio: VideoAspectRatio,
  clipMeta: VideoQueueResultClipMeta,
  now: number = Date.now()
): VideoJobQueueState {
  return {
    ...state,
    jobs: state.jobs.map((job) => {
      if (job.id !== jobId) return job;
      const completedRatios = job.completedRatios.includes(ratio)
        ? job.completedRatios
        : [...job.completedRatios, ratio];
      return {
        ...job,
        updatedAt: now,
        completedRatios,
        resultClipsMeta: [...job.resultClipsMeta, clipMeta],
        lastProgressNote: `${completedRatios.length}/${job.targetRatios.length} formato(s) pronto(s)`,
      };
    }),
  };
}

export function markVideoJobCompleted(
  state: VideoJobQueueState,
  jobId: string,
  now: number = Date.now()
): VideoJobQueueState {
  return {
    ...state,
    jobs: stripHeavyFinishedPayloads(
      state.jobs.map((job) =>
        job.id === jobId
          ? {
              ...job,
              status: 'completed',
              sessionInstanceId: null,
              updatedAt: now,
              completedAt: now,
              errorMessage: undefined,
              lastProgressNote: 'Concluído com sucesso',
            }
          : job
      )
    ),
  };
}

export function markVideoJobInterrupted(
  state: VideoJobQueueState,
  jobId: string,
  note = 'Interrompido ao sair da página — pronto para retomar ao retornar',
  now: number = Date.now()
): VideoJobQueueState {
  return {
    ...state,
    jobs: state.jobs.map((job) =>
      job.id === jobId && job.status === 'processing'
        ? {
            ...job,
            status: 'queued',
            sessionInstanceId: null,
            updatedAt: now,
            resumeCount: (job.resumeCount || 0) + 1,
            lastProgressNote: note,
          }
        : job
    ),
  };
}

export function markVideoJobFailed(
  state: VideoJobQueueState,
  jobId: string,
  errorMessage: string,
  now: number = Date.now()
): VideoJobQueueState {
  return {
    ...state,
    jobs: state.jobs.map((job) =>
      job.id === jobId
        ? {
            ...job,
            status: 'failed',
            sessionInstanceId: null,
            updatedAt: now,
            errorMessage,
            lastProgressNote: 'Falha no processamento',
          }
        : job
    ),
  };
}

export function cancelVideoJob(
  state: VideoJobQueueState,
  jobId: string,
  now: number = Date.now()
): VideoJobQueueState {
  return {
    ...state,
    jobs: stripHeavyFinishedPayloads(
      state.jobs.map((job) =>
        job.id === jobId && (job.status === 'queued' || job.status === 'processing')
          ? {
              ...job,
              status: 'cancelled',
              sessionInstanceId: null,
              updatedAt: now,
              lastProgressNote: 'Cancelado pelo usuário',
            }
          : job
      )
    ),
  };
}

export function retryVideoJob(
  state: VideoJobQueueState,
  jobId: string,
  now: number = Date.now()
): VideoJobQueueState {
  return {
    ...state,
    paused: false,
    jobs: state.jobs.map((job) =>
      job.id === jobId && (job.status === 'failed' || job.status === 'cancelled')
        ? {
            ...job,
            status: 'queued',
            sessionInstanceId: null,
            updatedAt: now,
            errorMessage: undefined,
            lastProgressNote: 'Recolocado na fila para nova tentativa...',
          }
        : job
    ),
  };
}

export function removeVideoJob(state: VideoJobQueueState, jobId: string): VideoJobQueueState {
  return {
    ...state,
    jobs: state.jobs.filter((job) => job.id !== jobId),
  };
}

export function clearFinishedVideoJobs(state: VideoJobQueueState): VideoJobQueueState {
  return {
    ...state,
    jobs: state.jobs.filter(
      (job) => job.status === 'queued' || job.status === 'processing'
    ),
  };
}

export function setVideoQueuePaused(
  state: VideoJobQueueState,
  paused: boolean
): VideoJobQueueState {
  return {
    ...state,
    paused,
  };
}

export function getVideoQueueCounts(jobs: VideoQueueJob[]) {
  let queued = 0;
  let processing = 0;
  let completed = 0;
  let failed = 0;
  let cancelled = 0;

  for (const job of jobs) {
    if (job.status === 'queued') queued += 1;
    else if (job.status === 'processing') processing += 1;
    else if (job.status === 'completed') completed += 1;
    else if (job.status === 'failed') failed += 1;
    else if (job.status === 'cancelled') cancelled += 1;
  }

  return {
    total: jobs.length,
    queued,
    processing,
    completed,
    failed,
    cancelled,
    pending: queued + processing,
  };
}
