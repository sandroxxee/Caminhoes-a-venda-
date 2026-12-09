import assert from 'node:assert/strict';
import test from 'node:test';
import type { TruckItem } from '../types.ts';
import {
  dispatchWarmCatalogImages,
  resetImageWarmupHistoryForTests,
  scheduleCatalogImageWarmup,
} from './imageCacheWarmup.ts';

const SAMPLE_TRUCKS = [
  {
    id: 'truck-1',
    imagens: [
      { id: 'a', image_url: '/src/assets/images/truck_actros_white_1794670547112.jpg', principal: true, ordem: 0 },
      { id: 'b', image_url: '/src/assets/images/truck_scania_blue_1794670549072.jpg', principal: false, ordem: 1 },
    ],
  },
  {
    id: 'truck-2',
    imagens: [
      {
        id: 'c',
        image_url: 'https://demo.supabase.co/storage/v1/object/public/trucks/volvo.jpg',
        principal: true,
        ordem: 0,
      },
    ],
  },
] as unknown as TruckItem[];

test('dispatchWarmCatalogImages posts resolved card URLs once and skips constrained networks', () => {
  resetImageWarmupHistoryForTests();
  const posted: unknown[] = [];

  const mockWindow = {
    navigator: {
      connection: { saveData: false, effectiveType: '4g' },
      serviceWorker: {
        controller: {
          postMessage(msg: unknown) {
            posted.push(msg);
          },
        },
      },
    },
  };

  const first = dispatchWarmCatalogImages(SAMPLE_TRUCKS, { targetWindow: mockWindow });
  assert.deepEqual(first, [
    '/src/assets/images/truck_actros_white_1794670547112-480w.webp',
    'https://demo.supabase.co/storage/v1/render/image/public/trucks/volvo.jpg?width=480&quality=76&resize=contain',
  ]);
  assert.equal(posted.length, 1);

  // Repeat dispatch with same listings must deduplicate and post nothing
  const second = dispatchWarmCatalogImages(SAMPLE_TRUCKS, { targetWindow: mockWindow });
  assert.deepEqual(second, []);
  assert.equal(posted.length, 1);

  // Constrained network (saveData / 2g) skips warmup cleanly
  resetImageWarmupHistoryForTests();
  const skipped = dispatchWarmCatalogImages(SAMPLE_TRUCKS, {
    targetWindow: {
      ...mockWindow,
      navigator: {
        ...mockWindow.navigator,
        connection: { saveData: true, effectiveType: '4g' },
      },
    },
  });
  assert.deepEqual(skipped, []);
  assert.equal(posted.length, 1);
});

test('scheduleCatalogImageWarmup uses idle callback and respects cleanup cancellation', () => {
  resetImageWarmupHistoryForTests();
  const posted: unknown[] = [];
  const idleCallbacks: Array<() => void> = [];
  let canceledId: number | null = null;

  const cancel = scheduleCatalogImageWarmup(SAMPLE_TRUCKS, {
    targetWindow: {
      navigator: {
        serviceWorker: {
          controller: {
            postMessage(msg: unknown) {
              posted.push(msg);
            },
          },
        },
      },
      requestIdleCallback(cb) {
        idleCallbacks.push(cb);
        return 42;
      },
      cancelIdleCallback(id) {
        canceledId = id;
      },
    },
  });

  cancel();
  assert.equal(canceledId, 42);
  idleCallbacks.forEach((cb) => cb());
  assert.equal(posted.length, 0);
});
