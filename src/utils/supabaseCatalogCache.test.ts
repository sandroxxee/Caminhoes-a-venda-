import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SwrCache,
  buildLightweightCatalogSnapshot,
  computeCatalogSignature,
} from './supabaseCatalogCache';
import type { TruckItem } from '../types';

function makeTruck(id: string, overrides: Partial<TruckItem> = {}): TruckItem {
  return {
    id,
    titulo: `Scania R450 ${id}`,
    marca: 'Scania',
    modelo: 'R450',
    categoria: 'Cavalo Mecânico',
    preco: 450000,
    ano_fabricacao: 2021,
    ano_modelo: 2022,
    km: 180000,
    cidade: 'Curitiba',
    estado: 'PR',
    descricao: 'Caminhão revisado com garantia de procedência.',
    status_publicacao: 'aprovado',
    status: 'Publicado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: false,
    verificado: true,
    views: 10,
    visualizacoes: 10,
    cliques_whatsapp: 2,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-02T00:00:00.000Z',
    vendedor_id: 'seller-1',
    vendedor_nome: 'Revenda Teste',
    vendedor_whatsapp: '11999999999',
    imagens: [
      { id: `${id}-img-1`, truck_id: id, image_url: `https://example.com/${id}-1.jpg`, is_main: true },
      { id: `${id}-img-2`, truck_id: id, image_url: `https://example.com/${id}-2.jpg`, is_main: false },
      { id: `${id}-img-3`, truck_id: id, image_url: `https://example.com/${id}-3.jpg`, is_main: false },
      { id: `${id}-img-4`, truck_id: id, image_url: `https://example.com/${id}-4.jpg`, is_main: false },
    ],
    ...overrides,
  } as TruckItem;
}

test('SwrCache serves fresh hits without calling fetcher again and coalesces concurrent misses', async () => {
  const cache = new SwrCache<string>({ freshTtlMs: 1000, staleTtlMs: 5000 });
  let calls = 0;

  const fetcher = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return `payload-${calls}`;
  };

  // Concurrent requests on empty cache should share one upstream fetch
  const [first, second] = await Promise.all([
    cache.getOrFetch('catalog', fetcher),
    cache.getOrFetch('catalog', fetcher),
  ]);
  assert.equal(calls, 1);
  assert.equal(first.value, 'payload-1');
  assert.equal(second.value, 'payload-1');
  assert.equal(first.cacheState, 'miss');

  // Fresh hit immediately after
  const hit = await cache.getOrFetch('catalog', fetcher);
  assert.equal(calls, 1);
  assert.equal(hit.cacheState, 'hit');
  assert.equal(hit.value, 'payload-1');
});

test('SwrCache serves stale data immediately and revalidates in background', async () => {
  const cache = new SwrCache<string>({ freshTtlMs: 100, staleTtlMs: 10_000 });
  const t0 = Date.now() - 500; // older than freshTtlMs, within staleTtlMs
  cache.set('catalog', 'stale-value', t0);

  let refreshed = false;
  const result = await cache.getOrFetch('catalog', async () => {
    await new Promise((r) => setTimeout(r, 10));
    refreshed = true;
    return 'fresh-value';
  });

  assert.equal(result.cacheState, 'stale');
  assert.equal(result.value, 'stale-value');

  // Wait briefly for background refresh to finish
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(refreshed, true);

  const after = await cache.getOrFetch('catalog', async () => 'unexpected');
  assert.equal(after.cacheState, 'hit');
  assert.equal(after.value, 'fresh-value');
});

test('SwrCache supports forceRefresh and invalidateAll', async () => {
  const cache = new SwrCache<number>({ freshTtlMs: 60_000, staleTtlMs: 120_000 });
  let count = 0;
  const fetcher = async () => ++count;

  const r1 = await cache.getOrFetch('k', fetcher);
  assert.equal(r1.value, 1);

  const r2 = await cache.getOrFetch('k', fetcher, { forceRefresh: true });
  assert.equal(r2.value, 2);
  assert.equal(r2.cacheState, 'miss');

  cache.invalidateAll();
  const r3 = await cache.getOrFetch('k', fetcher);
  assert.equal(r3.value, 3);
  assert.equal(r3.cacheState, 'miss');
});

test('computeCatalogSignature detects changes and stays stable for identical lists', () => {
  const a = [makeTruck('sb-1'), makeTruck('sb-2')];
  const b = [makeTruck('sb-1'), makeTruck('sb-2')];
  const c = [makeTruck('sb-1', { preco: 470000 }), makeTruck('sb-2')];

  assert.equal(computeCatalogSignature(a), computeCatalogSignature(b));
  assert.notEqual(computeCatalogSignature(a), computeCatalogSignature(c));
  assert.equal(computeCatalogSignature([]), '0');
});

test('buildLightweightCatalogSnapshot caps items, images per item, and long descriptions', () => {
  const longDesc = 'A'.repeat(600);
  const trucks = [
    makeTruck('sb-1', { descricao: longDesc }),
    makeTruck('sb-2'),
    makeTruck('sb-3'),
  ];

  const snapshot = buildLightweightCatalogSnapshot(trucks, 2);
  assert.equal(snapshot.length, 2);
  assert.equal(snapshot[0].imagens.length, 3);
  assert.equal(snapshot[0].descricao.length, 401);
  assert.ok(snapshot[0].descricao.endsWith('…'));
});

test('SwrCache bounds memory with maxEntries LRU eviction and pruneExpired', () => {
  const cache = new SwrCache<string>({ freshTtlMs: 500, staleTtlMs: 1000, maxEntries: 2 });
  cache.set('k1', 'v1', 1000);
  cache.set('k2', 'v2', 1000);
  // Touch k1 so k2 is evicted when k3 arrives
  assert.equal(cache.getEntry('k1', 1100)?.value, 'v1');
  cache.set('k3', 'v3', 1100);

  assert.equal(cache.size, 2);
  assert.equal(cache.getEntry('k2', 1100), null);
  assert.equal(cache.getEntry('k1', 1100)?.value, 'v1');
  assert.equal(cache.getEntry('k3', 1100)?.value, 'v3');

  assert.equal(cache.pruneExpired(2500), 2);
  assert.equal(cache.size, 0);
});
