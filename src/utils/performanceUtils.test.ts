import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTruckSearchIndex,
  createIdleStorageWriter,
  filterAndSortTrucks,
  resolveRoutePrefetchKey,
} from './performanceUtils';
import { TruckItem } from '../types';

function makeTruck(overrides: Partial<TruckItem>): TruckItem {
  return {
    id: 't-1',
    user_id: 'u-1',
    titulo: 'Scania R450 Highline',
    perfil: 'caminhoes',
    marca: 'Scania',
    modelo: 'R450',
    ano_fabricacao: 2022,
    ano_modelo: 2022,
    preco: 650000,
    quilometragem: 180000,
    combustivel: 'Diesel',
    cambio: 'Automático',
    tracao: '6x2',
    cor: 'Azul',
    cidade: 'Curitiba',
    estado: 'PR',
    descricao: 'Revisado na concessionária',
    whatsapp: '5541999999999',
    status_publicacao: 'aprovado',
    status: 'Publicado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: true,
    verificado: true,
    abaixo_fipe: true,
    views: 100,
    visualizacoes: 100,
    cliques_whatsapp: 10,
    created_at: '2026-01-10T10:00:00.000Z',
    updated_at: '2026-01-10T10:00:00.000Z',
    imagens: [],
    ...overrides,
  };
}

test('createIdleStorageWriter coalesces multiple rapid writes per key into one write on flush', () => {
  const writes: Array<{ key: string; value: string }> = [];
  const store = {
    getItem: () => null,
    setItem: (key: string, value: string) => {
      writes.push({ key, value });
    },
    removeItem: () => {},
  };

  let scheduledCb: (() => void) | null = null;
  let scheduleCount = 0;
  const writer = createIdleStorageWriter(store, {
    schedule: (cb) => {
      scheduleCount += 1;
      scheduledCb = cb;
      return scheduleCount;
    },
    cancel: () => {
      scheduledCb = null;
    },
  });

  writer.enqueue('cv_trucks_v2', [{ id: '1' }]);
  writer.enqueue('cv_trucks_v2', [{ id: '1' }, { id: '2' }]);
  writer.enqueue('cv_favorites', ['truck-1']);

  assert.equal(scheduleCount, 1);
  assert.equal(writes.length, 0);
  assert.equal(writer.getPendingCount(), 2);

  // Trigger idle callback
  scheduledCb!();
  assert.equal(writes.length, 2);
  assert.equal(writes[0].key, 'cv_trucks_v2');
  assert.equal(writes[0].value, JSON.stringify([{ id: '1' }, { id: '2' }]));
  assert.equal(writes[1].key, 'cv_favorites');
  assert.equal(writer.getPendingCount(), 0);
});

test('createIdleStorageWriter flushAll persists immediately and cancels pending idle timer', () => {
  const writes: string[] = [];
  let cancelled = false;
  const store = {
    getItem: () => null,
    setItem: (key: string) => {
      writes.push(key);
    },
    removeItem: () => {},
  };

  const writer = createIdleStorageWriter(store, {
    schedule: () => 42,
    cancel: () => {
      cancelled = true;
    },
  });

  writer.enqueue('cv_audit_logs', [{ id: 'a1' }]);
  writer.flushAll();

  assert.equal(cancelled, true);
  assert.deepEqual(writes, ['cv_audit_logs']);
  assert.equal(writer.getPendingCount(), 0);
});

test('buildTruckSearchIndex and filterAndSortTrucks filter and sort accurately', () => {
  const trucks = [
    makeTruck({
      id: 't-1',
      titulo: 'Scania R450 Highline',
      marca: 'Scania',
      preco: 680000,
      views: 50,
      created_at: '2026-01-01T00:00:00.000Z',
    }),
    makeTruck({
      id: 't-2',
      titulo: 'Mercedes-Benz Actros 2651',
      marca: 'Mercedes-Benz',
      modelo: 'Actros',
      preco: 590000,
      views: 300,
      created_at: '2026-02-01T00:00:00.000Z',
    }),
    makeTruck({
      id: 't-3',
      titulo: 'Volvo FH 540 Vendido',
      marca: 'Volvo',
      vendido: true,
    }),
  ];

  const index = buildTruckSearchIndex(trucks);
  const baseOpts = {
    searchTerm: '',
    selectedCategory: 'todos',
    selectedBrand: 'todos',
    selectedState: 'todos',
    minPrice: '',
    maxPrice: '',
    minYear: '',
    maxYear: '',
    abaixoFipeOnly: false,
    verificadoOnly: false,
    sortBy: 'menor-preco',
  };

  const byPrice = filterAndSortTrucks(trucks, index, baseOpts);
  assert.deepEqual(
    byPrice.map((t) => t.id),
    ['t-2', 't-1']
  );

  const byRecent = filterAndSortTrucks(trucks, index, { ...baseOpts, sortBy: 'recente' });
  assert.deepEqual(
    byRecent.map((t) => t.id),
    ['t-2', 't-1']
  );

  const bySearch = filterAndSortTrucks(trucks, index, { ...baseOpts, searchTerm: 'actros' });
  assert.deepEqual(
    bySearch.map((t) => t.id),
    ['t-2']
  );
});

test('filterAndSortTrucks filters by traction, transmission, year bounds, and revendaId', () => {
  const trucks = [
    makeTruck({
      id: 't-a',
      ano_fabricacao: 2019,
      tracao: '6x4',
      cambio: 'PowerShift Automático',
      revenda_id: 'rev-1',
    }),
    makeTruck({
      id: 't-b',
      ano_fabricacao: 2023,
      tracao: '6x2',
      cambio: 'Manual',
      revenda_id: 'rev-2',
    }),
    makeTruck({
      id: 't-c',
      ano_fabricacao: 2021,
      tracao: '4x2',
      cambio: 'Automatizado',
      revenda_id: 'rev-1',
    }),
  ];
  const index = buildTruckSearchIndex(trucks);
  const baseOpts = {
    searchTerm: '',
    selectedCategory: 'todos',
    selectedBrand: 'todos',
    selectedState: 'todos',
    minPrice: '',
    maxPrice: '',
    minYear: '',
    maxYear: '',
    abaixoFipeOnly: false,
    verificadoOnly: false,
    sortBy: 'relevancia',
  };

  assert.deepEqual(
    filterAndSortTrucks(trucks, index, { ...baseOpts, selectedTraction: '6x4' }).map((t) => t.id),
    ['t-a']
  );

  assert.deepEqual(
    filterAndSortTrucks(trucks, index, { ...baseOpts, selectedTransmission: 'Automático' }).map((t) => t.id),
    ['t-a']
  );

  assert.deepEqual(
    filterAndSortTrucks(trucks, index, { ...baseOpts, minYear: '2020', maxYear: '2022' }).map((t) => t.id),
    ['t-c']
  );

  assert.deepEqual(
    filterAndSortTrucks(trucks, index, { ...baseOpts, selectedRevendaId: 'rev-1' }).map((t) => t.id),
    ['t-a', 't-c']
  );
});

test('resolveRoutePrefetchKey maps internal routes with query params to canonical chunk keys', () => {
  assert.equal(resolveRoutePrefetchKey('/'), null);
  assert.equal(resolveRoutePrefetchKey('/caminhoes?categoria=caminhoes'), 'listings');
  assert.equal(resolveRoutePrefetchKey('/caminhoes/truck-1'), 'detail');
  assert.equal(resolveRoutePrefetchKey('/anunciar'), 'publish');
  assert.equal(resolveRoutePrefetchKey('/animar-video'), 'video-studio');
  assert.equal(resolveRoutePrefetchKey('/painel/favoritos'), 'panel-favoritos');
  assert.equal(resolveRoutePrefetchKey('/admin/metricas'), 'admin-tools');
  assert.equal(resolveRoutePrefetchKey('/admin/carta-avaliacao'), 'admin-carta-avaliacao');
  assert.equal(resolveRoutePrefetchKey('/institucional/sobre'), 'institutional');
});
