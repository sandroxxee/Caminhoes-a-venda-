/**
 * Pure Batch Queue scheduler that processes items in bounded groups (default: 3)
 * so heavy photo decoding and OffscreenCanvas chromatic analysis never saturate
 * memory or block UI responsiveness.
 */

export const DEFAULT_IMAGE_BATCH_SIZE = 3;

export function chunkIntoBatches<T>(
  items: readonly T[],
  batchSize = DEFAULT_IMAGE_BATCH_SIZE
): T[][] {
  const safeSize = Math.max(1, Math.floor(batchSize));
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    batches.push(items.slice(i, i + safeSize));
  }
  return batches;
}

export interface BatchQueueProgress {
  completed: number;
  total: number;
  batchIndex: number;
  totalBatches: number;
}

export interface BatchQueueRunOptions<TOutput> {
  batchSize?: number;
  signal?: AbortSignal;
  onBatchComplete?: (batchResults: TOutput[], progress: BatchQueueProgress) => void;
}

/**
 * Processes an array of items sequentially in fixed-size groups (default 3 per batch).
 * Each group is dispatched as a single unit to the worker and awaited before the next group starts.
 */
export async function runInBatches<TInput, TOutput>(
  items: readonly TInput[],
  processBatch: (batch: TInput[], batchIndex: number) => Promise<TOutput[]>,
  options: BatchQueueRunOptions<TOutput> = {}
): Promise<TOutput[]> {
  const batchSize = Math.max(1, Math.floor(options.batchSize ?? DEFAULT_IMAGE_BATCH_SIZE));
  const batches = chunkIntoBatches(items, batchSize);
  const allResults: TOutput[] = [];

  for (let i = 0; i < batches.length; i++) {
    if (options.signal?.aborted) break;
    const batchResults = await processBatch(batches[i], i);
    if (options.signal?.aborted) break;
    allResults.push(...batchResults);
    options.onBatchComplete?.(batchResults, {
      completed: Math.min(items.length, allResults.length),
      total: items.length,
      batchIndex: i + 1,
      totalBatches: batches.length,
    });
  }

  return allResults;
}
