import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearOfflineCatalog,
  formatOfflineTimestamp,
  getOfflineCatalogListingById,
  isIndexedDbAvailable,
  loadOfflineCatalogListings,
  OFFLINE_LISTINGS_STORE,
  OFFLINE_META_STORE,
  saveOfflineCatalogListings,
} from './offlineCatalogDb';
import type { TruckItem } from '../types';

function makeTruck(id: string, overrides: Partial<TruckItem> = {}): TruckItem {
  return {
    id,
    titulo: `Volvo FH 540 ${id}`,
    marca: 'Volvo',
    modelo: 'FH 540',
    categoria: 'caminhoes',
    preco: 620000,
    ano_fabricacao: 2022,
    ano_modelo: 2023,
    km: 140000,
    cidade: 'São Paulo',
    estado: 'SP',
    descricao: 'Caminhão revisado pronto para trabalhar.',
    status_publicacao: 'aprovado',
    status: 'Publicado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: true,
    verificado: true,
    views: 42,
    visualizacoes: 42,
    cliques_whatsapp: 5,
    created_at: '2026-01-01T10:00:00.000Z',
    updated_at: '2026-01-05T10:00:00.000Z',
    user_id: 'seller-1',
    vendedor_nome: 'Revenda Central',
    vendedor_whatsapp: '11999990000',
    imagens: [
      { id: `${id}-1`, truck_id: id, image_url: `https://cdn.example.com/${id}-1.webp`, is_main: true },
    ],
    ...overrides,
  } as TruckItem;
}

/**
 * Lightweight in-memory mock implementing the subset of IndexedDB used by offlineCatalogDb.
 */
function createMemoryIdbFactory(): IDBFactory {
  const stores = new Map<string, { keyPath: string; rows: Map<string, any> }>();

  function createRequest<T>(executor: () => T): IDBRequest<T> {
    const req: any = {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null,
    };
    queueMicrotask(() => {
      try {
        req.result = executor();
        req.onsuccess?.({ target: req });
      } catch (err) {
        req.error = err;
        req.onerror?.({ target: req });
      }
    });
    return req as IDBRequest<T>;
  }

  const factory = {
    open(_name: string, _version?: number): IDBOpenDBRequest {
      const openReq: any = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
      };

      const db: any = {
        objectStoreNames: {
          contains: (storeName: string) => stores.has(storeName),
        },
        createObjectStore: (storeName: string, opts?: { keyPath?: string }) => {
          stores.set(storeName, { keyPath: opts?.keyPath || 'id', rows: new Map() });
          return {
            createIndex: () => ({}),
          };
        },
        close: () => {},
        transaction: (storeNames: string | string[]) => {
          const names = Array.isArray(storeNames) ? storeNames : [storeNames];
          const tx: any = {
            error: null,
            oncomplete: null,
            onerror: null,
            onabort: null,
            objectStore: (storeName: string) => {
              if (!names.includes(storeName)) {
                throw new Error(`Store ${storeName} not in transaction`);
              }
              const store = stores.get(storeName);
              if (!store) throw new Error(`Store ${storeName} does not exist`);
              return {
                clear: () => {
                  store.rows.clear();
                },
                put: (value: any) => {
                  const key = String(value[store.keyPath]);
                  store.rows.set(key, structuredClone(value));
                },
                get: (key: string) => createRequest(() => {
                  const row = store.rows.get(String(key));
                  return row ? structuredClone(row) : undefined;
                }),
                getAll: () => createRequest(() =>
                  Array.from(store.rows.values()).map((r) => structuredClone(r))
                ),
              };
            },
          };

          queueMicrotask(() => {
            queueMicrotask(() => {
              tx.oncomplete?.({ target: tx });
            });
          });

          return tx;
        },
      };

      queueMicrotask(() => {
        openReq.result = db;
        if (!stores.has(OFFLINE_LISTINGS_STORE) || !stores.has(OFFLINE_META_STORE)) {
          openReq.onupgradeneeded?.({ target: openReq });
        }
        openReq.onsuccess?.({ target: openReq });
      });

      return openReq as IDBOpenDBRequest;
    },
  };

  return factory as unknown as IDBFactory;
}

test('isIndexedDbAvailable detects missing or present factory cleanly', () => {
  assert.equal(isIndexedDbAvailable(null), false);
  assert.equal(isIndexedDbAvailable(createMemoryIdbFactory()), true);
});

test('saveOfflineCatalogListings and loadOfflineCatalogListings preserve ordering and metadata', async () => {
  const idbFactory = createMemoryIdbFactory();
  const trucks = [
    makeTruck('sb-300', { titulo: 'Primeiro da lista' }),
    makeTruck('sb-100', { titulo: 'Segundo da lista' }),
    makeTruck('sb-200', { titulo: 'Terceiro da lista' }),
  ];

  const meta = await saveOfflineCatalogListings(trucks, {
    source: 'supabase',
    listingsTable: 'anuncios',
    imagesTable: 'anuncio_imagens',
    totalCount: 15,
    savedAt: '2026-11-26T12:30:00.000Z',
    idbFactory,
  });

  assert.ok(meta);
  assert.equal(meta.source, 'supabase');
  assert.equal(meta.itemCount, 3);
  assert.equal(meta.totalCount, 15);
  assert.equal(meta.listingsTable, 'anuncios');

  const loaded = await loadOfflineCatalogListings({ idbFactory });
  assert.equal(loaded.listings.length, 3);
  assert.deepEqual(
    loaded.listings.map((t) => t.id),
    ['sb-300', 'sb-100', 'sb-200']
  );
  // Ensure internal fields are stripped
  assert.equal('__offlineOrder' in loaded.listings[0], false);
  assert.equal('__cachedAt' in loaded.listings[0], false);
  assert.equal(loaded.meta?.savedAt, '2026-11-26T12:30:00.000Z');
});

test('saveOfflineCatalogListings replaces stale listings and caps by maxItems', async () => {
  const idbFactory = createMemoryIdbFactory();
  await saveOfflineCatalogListings([makeTruck('old-1'), makeTruck('old-2')], { idbFactory });

  const meta = await saveOfflineCatalogListings(
    [makeTruck('new-1'), makeTruck('new-2'), makeTruck('new-3')],
    { maxItems: 2, source: 'local', idbFactory }
  );

  assert.equal(meta?.itemCount, 2);
  const loaded = await loadOfflineCatalogListings({ idbFactory });
  assert.deepEqual(
    loaded.listings.map((t) => t.id),
    ['new-1', 'new-2']
  );
});

test('getOfflineCatalogListingById and clearOfflineCatalog work as expected', async () => {
  const idbFactory = createMemoryIdbFactory();
  await saveOfflineCatalogListings([makeTruck('truck-10'), makeTruck('truck-20')], { idbFactory });

  const found = await getOfflineCatalogListingById('truck-20', { idbFactory });
  assert.ok(found);
  assert.equal(found.id, 'truck-20');

  const missing = await getOfflineCatalogListingById('nao-existe', { idbFactory });
  assert.equal(missing, null);

  const cleared = await clearOfflineCatalog({ idbFactory });
  assert.equal(cleared, true);

  const afterClear = await loadOfflineCatalogListings({ idbFactory });
  assert.equal(afterClear.listings.length, 0);
  assert.equal(afterClear.meta, null);
});

test('gracefully returns empty snapshot when IndexedDB is unavailable', async () => {
  const saved = await saveOfflineCatalogListings([makeTruck('truck-1')], { idbFactory: null });
  assert.equal(saved, null);

  const loaded = await loadOfflineCatalogListings({ idbFactory: null });
  assert.deepEqual(loaded, { listings: [], meta: null });
});

test('formatOfflineTimestamp formats valid ISO timestamps and ignores invalid ones', () => {
  const formatted = formatOfflineTimestamp('2026-11-26T14:05:00');
  assert.equal(formatted, '26/11 às 14:05');
  assert.equal(formatOfflineTimestamp('invalid'), '');
  assert.equal(formatOfflineTimestamp(undefined), '');
});
