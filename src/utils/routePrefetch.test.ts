import test from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetRoutePrefetchStateForTests,
  buildPriorityPrefetchPlan,
  clearRouteClickHistory,
  computeRoutePrefetchWeights,
  injectBrowserPrefetchHint,
  isConstrainedNetwork,
  loadRouteClickHistory,
  prefetchRoute,
  recordRouteClick,
  ROUTE_CLICK_HISTORY_STORAGE_KEY,
} from './routePrefetch';
import {
  __resetDetailPrerenderStateForTests,
  getLastDetailPrerenderCandidateId,
} from './detailPrerender';
import type { StorageLike } from './memoryOptimization';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test('buildPriorityPrefetchPlan prioritizes catalog & detail ahead of secondary and role routes on cold start', () => {
  const guestPlan = buildPriorityPrefetchPlan(
    {
      currentPath: '/',
      isAuthenticated: false,
      canPublishListings: false,
      canAccessAdmin: false,
    },
    { history: null }
  );

  assert.deepEqual(guestPlan.high, ['listings', 'detail']);
  assert.deepEqual(guestPlan.medium, ['partners', 'map', 'planos']);
  assert.deepEqual(guestPlan.low, ['login']);
  assert.equal(guestPlan.low.includes('admin'), false);
});

test('buildPriorityPrefetchPlan excludes current route and preserves role-specific low tier defaults', () => {
  const adminPlan = buildPriorityPrefetchPlan(
    {
      currentPath: '/caminhoes',
      isAuthenticated: true,
      canPublishListings: true,
      canAccessAdmin: true,
      isRevenda: true,
    },
    { history: null }
  );

  assert.deepEqual(adminPlan.high, ['detail']);
  assert.deepEqual(adminPlan.medium, ['publish', 'partners', 'map', 'planos']);
  assert.deepEqual(adminPlan.low, ['panel', 'panel-favoritos', 'panel-anuncios', 'admin']);
});

test('dynamically promotes heavily clicked routes (e.g. Anuncios) to top maximum priority on next load', () => {
  const storage = createMemoryStorage();
  const baseNow = 1_795_000_000_000;

  // Simulate user clicking "Meus Anuncios" (/painel/anuncios) heavily (8 out of 10 navigations)
  for (let i = 0; i < 8; i++) {
    recordRouteClick('/painel/anuncios', { storage, nowMs: baseNow + i * 1000 });
  }
  recordRouteClick('/mapa', { storage, nowMs: baseNow + 9000 });
  recordRouteClick('/caminhoes', { storage, nowMs: baseNow + 10000 });

  const loaded = loadRouteClickHistory(storage);
  assert.equal(loaded.totalClicks, 10);
  assert.equal(loaded.routes['panel-anuncios']?.clicks, 8);

  const weights = computeRoutePrefetchWeights(
    {
      currentPath: '/',
      isAuthenticated: true,
      canPublishListings: true,
      canAccessAdmin: false,
      isRevenda: true,
    },
    { storage, nowMs: baseNow + 20_000 }
  );

  // 'panel-anuncios' must overtake default catalog/detail and become #1 in high priority
  assert.equal(weights[0].key, 'panel-anuncios');
  assert.equal(weights[0].tier, 'high');
  assert.ok(weights[0].clickRate >= 0.79);

  const nextLoadPlan = buildPriorityPrefetchPlan(
    {
      currentPath: '/',
      isAuthenticated: true,
      canPublishListings: true,
      canAccessAdmin: false,
      isRevenda: true,
    },
    { storage, nowMs: baseNow + 20_000 }
  );

  assert.equal(nextLoadPlan.high[0], 'panel-anuncios');
  assert.equal(nextLoadPlan.high.includes('listings'), true);
});

test('includes extra historically clicked routes (e.g. video-studio) and honors permissions strictly', () => {
  const storage = createMemoryStorage();
  const baseNow = 1_795_000_000_000;

  for (let i = 0; i < 6; i++) {
    recordRouteClick('/animar-video', { storage, nowMs: baseNow + i * 500 });
    recordRouteClick('/admin/anuncios', { storage, nowMs: baseNow + i * 600 });
  }

  // Authenticated seller/revenda sees video-studio promoted, never admin-tools
  const sellerPlan = buildPriorityPrefetchPlan(
    {
      currentPath: '/',
      isAuthenticated: true,
      canPublishListings: true,
      canAccessAdmin: false,
      isRevenda: true,
    },
    { storage, nowMs: baseNow + 5000 }
  );
  const allSellerKeys = [...sellerPlan.high, ...sellerPlan.medium, ...sellerPlan.low];
  assert.equal(sellerPlan.high.includes('video-studio'), true);
  assert.equal(allSellerKeys.includes('admin-tools'), false);

  // Logged-out guest never prefetches restricted historical routes
  const guestPlan = buildPriorityPrefetchPlan(
    {
      currentPath: '/',
      isAuthenticated: false,
      canPublishListings: false,
      canAccessAdmin: false,
    },
    { storage, nowMs: baseNow + 5000 }
  );
  const allGuestKeys = [...guestPlan.high, ...guestPlan.medium, ...guestPlan.low];
  assert.equal(allGuestKeys.includes('video-studio'), false);
  assert.equal(allGuestKeys.includes('admin-tools'), false);
});

test('applies recency decay and tolerates corrupted click history storage', () => {
  const storage = createMemoryStorage();
  storage.setItem(ROUTE_CLICK_HISTORY_STORAGE_KEY, '{invalid-json');
  const recovered = loadRouteClickHistory(storage);
  assert.equal(recovered.totalClicks, 0);

  clearRouteClickHistory(storage);
  const nowMs = 1_800_000_000_000;
  const sixtyDaysMs = 60 * 86_400_000;

  // Same 5 clicks, but 'map' was clicked today vs 'planos' clicked 60 days ago
  for (let i = 0; i < 5; i++) {
    recordRouteClick('/planos', { storage, nowMs: nowMs - sixtyDaysMs });
    recordRouteClick('/mapa', { storage, nowMs: nowMs - 1000 });
  }

  const weights = computeRoutePrefetchWeights(
    { currentPath: '/', isAuthenticated: false },
    { storage, nowMs }
  );
  const mapEntry = weights.find((w) => w.key === 'map');
  const planosEntry = weights.find((w) => w.key === 'planos');
  assert.ok(mapEntry && planosEntry);
  assert.ok(mapEntry.score > planosEntry.score);
});

test('isConstrainedNetwork respects saveData and 2g connections', () => {
  assert.equal(isConstrainedNetwork({ saveData: true, effectiveType: '4g' }), true);
  assert.equal(isConstrainedNetwork({ saveData: false, effectiveType: 'slow-2g' }), true);
  assert.equal(isConstrainedNetwork({ saveData: false, effectiveType: '2g' }), true);
  assert.equal(isConstrainedNetwork({ saveData: false, effectiveType: '4g' }), false);
  assert.equal(isConstrainedNetwork(null), false);
});

test('injectBrowserPrefetchHint injects deduplicated <link rel="prefetch"> with fetchpriority', () => {
  __resetRoutePrefetchStateForTests();
  const appended: Array<{ rel: string; href: string; as: string; attrs: Record<string, string> }> = [];
  const fakeDoc = {
    head: {
      querySelector: () => null,
      appendChild: (el: any) => {
        appended.push(el);
      },
    },
    createElement: () => {
      const el: any = {
        rel: '',
        href: '',
        as: '',
        attrs: {} as Record<string, string>,
        setAttribute(k: string, v: string) {
          this.attrs[k] = v;
        },
      };
      return el;
    },
  } as unknown as Document;

  const first = injectBrowserPrefetchHint('/caminhoes', 'high', fakeDoc);
  const duplicate = injectBrowserPrefetchHint('/caminhoes', 'high', fakeDoc);
  const mediumHint = injectBrowserPrefetchHint('/planos', 'medium', fakeDoc);
  const invalidExternal = injectBrowserPrefetchHint('https://evil.example.com', 'low', fakeDoc);

  assert.equal(first, true);
  assert.equal(duplicate, false);
  assert.equal(mediumHint, true);
  assert.equal(invalidExternal, false);
  assert.equal(appended.length, 2);
  assert.equal(appended[0].rel, 'prefetch');
  assert.equal(appended[0].href, '/caminhoes');
  assert.equal(appended[0].attrs.fetchpriority, 'high');
  assert.equal(appended[1].href, '/planos');
  assert.equal(appended[1].attrs.fetchpriority, 'auto');
});

test('prefetchRoute notifies detail prerender candidate when hovering a /caminhoes/:id link', () => {
  __resetRoutePrefetchStateForTests();
  __resetDetailPrerenderStateForTests();

  prefetchRoute('/caminhoes/volvo-fh-540-2024');
  assert.equal(getLastDetailPrerenderCandidateId(), 'volvo-fh-540-2024');
});
