import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIDEO_JOB_QUEUE_STORAGE_KEY,
  createEmptyVideoJobQueueState,
  enqueueVideoJob,
  loadVideoJobQueue,
  saveVideoJobQueue,
  recoverInterruptedVideoJobs,
  pickNextQueuedVideoJob,
  markVideoJobProcessing,
  markVideoJobRatioCompleted,
  markVideoJobCompleted,
  markVideoJobInterrupted,
  markVideoJobFailed,
  cancelVideoJob,
  retryVideoJob,
  removeVideoJob,
  clearFinishedVideoJobs,
  setVideoQueuePaused,
  getVideoQueueCounts,
  type StorageLike,
  type EnqueueVideoJobInput,
} from './videoJobQueue';

function createMemoryStorage(options?: { maxBytes?: number }): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (options?.maxBytes && value.length > options.maxBytes) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

function makeSampleInput(overrides: Partial<EnqueueVideoJobInput> = {}): EnqueueVideoJobInput {
  return {
    traceId: 'trace-1',
    userId: 'user-1',
    label: 'Mercedes-Benz Actros 2651 · 9:16 · 5s',
    engineMode: 'local',
    aiVideoModel: 'gemini-4-hydrogen',
    formatMode: '9:16',
    targetRatios: ['9:16'],
    resolution: '1080p',
    aiResolution: '4k',
    duration: '5s',
    localEngineId: 'parallax-3d',
    colorGrade: 'showroom',
    soundtrack: 'commercial-beat',
    selectedPresetId: 'reels-dynamic',
    prompt: 'Caminhão em movimento cinematográfico',
    overlay: {
      enabled: true,
      style: 'cinema',
      badge: 'DESTAQUE',
      title: 'Mercedes-Benz Actros 2651',
      priceText: 'R$ 680.000',
      subtitle: '2023 · 85.000 km · São Paulo - SP',
      whatsapp: '(11) 4002-8922',
    },
    preferredAccountId: 'auto',
    photoLabel: 'actros.jpg',
    selectedListingUrl: 'https://caminhoesavenda.com/caminhoes/1',
    photos: ['data:image/jpeg;base64,/9j/4AAQSkZJRg=='],
    ...overrides,
  };
}

test('videoJobQueue persists jobs to localStorage and reloads them safely', () => {
  const storage = createMemoryStorage();
  let state = createEmptyVideoJobQueueState();

  const enqueued = enqueueVideoJob(state, makeSampleInput(), 1000);
  state = enqueued.state;
  const saveResult = saveVideoJobQueue(state, storage);
  assert.equal(saveResult.ok, true);

  const reloaded = loadVideoJobQueue(storage);
  assert.equal(reloaded.jobs.length, 1);
  assert.equal(reloaded.jobs[0].id, enqueued.job.id);
  assert.equal(reloaded.jobs[0].status, 'queued');
  assert.equal(reloaded.jobs[0].label, 'Mercedes-Benz Actros 2651 · 9:16 · 5s');
  assert.equal(reloaded.jobs[0].photos.length, 1);
});

test('recoverInterruptedVideoJobs restores processing jobs from previous page load back to queued preserving completedRatios', () => {
  const storage = createMemoryStorage();
  let state = createEmptyVideoJobQueueState();

  const added = enqueueVideoJob(
    state,
    makeSampleInput({
      formatMode: 'both',
      targetRatios: ['9:16', '16:9'],
    }),
    2000
  );
  state = markVideoJobProcessing(added.state, added.job.id, 'old-tab-session', 2100);
  state = markVideoJobRatioCompleted(
    state,
    added.job.id,
    '9:16',
    {
      id: 'clip-9x16',
      aspectRatio: '9:16',
      resolutionLabel: '1080×1920',
      duration: '5s',
      extension: 'mp4',
      mimeType: 'video/mp4',
      createdAt: '10:00',
    },
    2200
  );
  saveVideoJobQueue(state, storage);

  const loadedAfterReload = loadVideoJobQueue(storage);
  const { state: recovered, recoveredCount } = recoverInterruptedVideoJobs(
    loadedAfterReload,
    'new-tab-session',
    3000
  );

  assert.equal(recoveredCount, 1);
  assert.equal(recovered.jobs[0].status, 'queued');
  assert.equal(recovered.jobs[0].resumeCount, 1);
  assert.deepEqual(recovered.jobs[0].completedRatios, ['9:16']);
  assert.equal(recovered.jobs[0].resultClipsMeta.length, 1);

  const nextJob = pickNextQueuedVideoJob(recovered, 'user-1');
  assert.ok(nextJob);
  assert.equal(nextJob.id, added.job.id);
});

test('queue pauses, cancels, retries, marks interrupted on navigation away, and computes counts accurately', () => {
  let state = createEmptyVideoJobQueueState();
  const j1 = enqueueVideoJob(state, makeSampleInput({ traceId: 't1' }), 1000);
  const j2 = enqueueVideoJob(j1.state, makeSampleInput({ traceId: 't2' }), 2000);
  state = j2.state;

  assert.equal(pickNextQueuedVideoJob(state, 'user-1')?.id, j1.job.id);

  // Pause prevents picking next queued job
  state = setVideoQueuePaused(state, true);
  assert.equal(pickNextQueuedVideoJob(state, 'user-1'), null);

  state = setVideoQueuePaused(state, false);
  state = markVideoJobProcessing(state, j1.job.id, 'sess-1', 2500);
  // While j1 is processing, pickNextQueuedVideoJob returns null (serial queue)
  assert.equal(pickNextQueuedVideoJob(state, 'user-1'), null);

  // Navigating away interrupts j1 back to queued
  state = markVideoJobInterrupted(state, j1.job.id, undefined, 2600);
  assert.equal(state.jobs[0].status, 'queued');
  assert.equal(state.jobs[0].resumeCount, 1);

  // Fail then retry j1
  state = markVideoJobFailed(state, j1.job.id, 'Falha simulada', 2700);
  assert.equal(state.jobs[0].status, 'failed');
  state = retryVideoJob(state, j1.job.id, 2800);
  assert.equal(state.jobs[0].status, 'queued');
  assert.equal(state.jobs[0].errorMessage, undefined);

  // Cancel j2 and complete j1
  state = cancelVideoJob(state, j2.job.id, 2900);
  state = markVideoJobCompleted(state, j1.job.id, 3000);

  const counts = getVideoQueueCounts(state.jobs);
  assert.equal(counts.completed, 1);
  assert.equal(counts.cancelled, 1);
  assert.equal(counts.pending, 0);

  state = clearFinishedVideoJobs(state);
  assert.equal(state.jobs.length, 0);

  // Remove works cleanly too
  const j3 = enqueueVideoJob(state, makeSampleInput({ traceId: 't3' }), 3100);
  state = removeVideoJob(j3.state, j3.job.id);
  assert.equal(state.jobs.length, 0);
});

test('saveVideoJobQueue compacts heavy payloads automatically when localStorage hits QuotaExceededError', () => {
  const bigPhoto = `data:image/jpeg;base64,${'A'.repeat(2500)}`;
  // Limit storage to 2200 chars so keeping bigPhoto inside completed jobs throws QuotaExceededError
  const storage = createMemoryStorage({ maxBytes: 2200 });

  let state = createEmptyVideoJobQueueState();
  const doneJob = enqueueVideoJob(
    state,
    makeSampleInput({
      traceId: 'done',
      photos: [bigPhoto],
      thumbnailPreview: undefined,
    }),
    1000
  );
  state = markVideoJobCompleted(doneJob.state, doneJob.job.id, 1500);
  // Simulate an older completed job that still held large data URL somehow
  state = {
    ...state,
    jobs: state.jobs.map((j) => ({ ...j, photos: [bigPhoto] })),
  };

  const saved = saveVideoJobQueue(state, storage);
  assert.equal(saved.ok, true);
  assert.equal(saved.compacted, true);
  assert.ok(storage.getItem(VIDEO_JOB_QUEUE_STORAGE_KEY));
});
