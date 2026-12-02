import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LruCache,
  buildAiPromptCacheKey,
  buildFeiraoGridCacheKey,
} from './creativeRenderCache';
import type { FeiraoGridConfig } from '../creative/feiraoGridRenderer';

test('LruCache evicts least-recently-used entry and promotes accessed keys', () => {
  const cache = new LruCache<string, number>(2);
  cache.set('a', 1);
  cache.set('b', 2);
  assert.equal(cache.get('a'), 1); // 'a' becomes MRU, 'b' is now LRU
  cache.set('c', 3); // evicts 'b'

  assert.equal(cache.has('b'), false);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.get('c'), 3);
  assert.equal(cache.size, 2);
});

test('buildAiPromptCacheKey normalizes inputs and distinguishes objective or price changes', () => {
  const k1 = buildAiPromptCacheKey({
    truckId: 'truck-1',
    objective: 'venda-rapida',
    brandName: 'Caminhões à Venda',
    priceText: 'R$ 500.000',
    whatsapp: '(11) 99999-0001',
  });
  const k2 = buildAiPromptCacheKey({
    truckId: 'truck-1',
    objective: 'VENDA-RAPIDA',
    brandName: ' caminhões à venda ',
    priceText: 'R$ 500.000',
    whatsapp: '11999990001',
  });
  const k3 = buildAiPromptCacheKey({
    truckId: 'truck-1',
    objective: 'abaixo-fipe',
    brandName: 'Caminhões à Venda',
    priceText: 'R$ 500.000',
    whatsapp: '(11) 99999-0001',
  });

  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
});

test('buildFeiraoGridCacheKey invalidates when format, truck order, or framing adjustment changes', () => {
  const baseConfig: FeiraoGridConfig = {
    format: 'status-9-16',
    campaignTitle: 'FEIRÃO DO DIA',
    campaignSubtitle: '2 OFERTAS EM DESTAQUE',
    brandName: 'Caminhões à Venda',
    whatsapp: '11999990001',
    catalogUrl: 'https://caminhoesavenda.com/caminhoes',
    accentColor: '#eab308',
    photoEnhancement: 'showroom',
    showPrice: true,
    showQrCode: true,
    adjustmentsByTruckId: {},
  };

  const t1 = { id: 't1', titulo: 'Scania R450', preco: 650000, imagens: [{ image_url: '/a.jpg' }] };
  const t2 = { id: 't2', titulo: 'Volvo FH540', preco: 720000, imagens: [{ image_url: '/b.jpg' }] };

  const keyInitial = buildFeiraoGridCacheKey(baseConfig, [t1, t2]);
  const keyReordered = buildFeiraoGridCacheKey(baseConfig, [t2, t1]);
  const keyAdjusted = buildFeiraoGridCacheKey(
    {
      ...baseConfig,
      adjustmentsByTruckId: { t1: { zoom: 1.25, offsetX: 0.1, offsetY: 0 } },
    },
    [t1, t2]
  );

  const keyThemeChanged = buildFeiraoGridCacheKey(
    {
      ...baseConfig,
      theme: 'galeria-branca',
    },
    [t1, t2]
  );

  assert.notEqual(keyInitial, keyReordered);
  assert.notEqual(keyInitial, keyAdjusted);
  assert.notEqual(keyInitial, keyThemeChanged);
});
