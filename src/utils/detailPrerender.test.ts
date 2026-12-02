import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  __resetDetailPrerenderStateForTests,
  extractDetailTruckIdFromRoute,
  getLastDetailPrerenderCandidateId,
  notifyDetailPrerenderCandidate,
  scheduleDetailComponentPrerender,
  selectPrerenderCandidateTruck,
  subscribeDetailPrerenderCandidate,
  type IdleCallbackScheduler,
} from './detailPrerender';
import type { TruckItem } from '../types';

function makeTruck(overrides: Partial<TruckItem> = {}): TruckItem {
  return {
    id: 'truck-1',
    titulo: 'Volvo FH 540 2023',
    marca: 'Volvo',
    modelo: 'FH 540',
    ano_fabricacao: 2023,
    ano_modelo: 2023,
    preco: 850000,
    quilometragem: 120000,
    tracao: '6x4',
    cambio: 'Automático',
    combustivel: 'Diesel',
    carroceria: 'Cavalo Mecânico',
    cor: 'Branco',
    cidade: 'Curitiba',
    estado: 'PR',
    descricao: 'Caminhão revisado em concessionária.',
    whatsapp: '5541999990000',
    perfil: 'caminhoes',
    status: 'aprovado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    vendido: false,
    reservado: false,
    views: 100,
    visualizacoes: 100,
    cliques_whatsapp: 5,
    user_id: 'user-1',
    created_at: '2026-01-10T10:00:00.000Z',
    updated_at: '2026-01-10T10:00:00.000Z',
    imagens: [],
    ...overrides,
  };
}

function createManualIdleScheduler(): {
  scheduler: IdleCallbackScheduler;
  flushAllIdle: () => void;
  flushAllTimeouts: () => void;
  cancelledIdleHandles: number[];
  cancelledTimeoutHandles: number[];
} {
  let nextId = 1;
  const idleCallbacks = new Map<number, () => void>();
  const timeoutCallbacks = new Map<number, () => void>();
  const cancelledIdleHandles: number[] = [];
  const cancelledTimeoutHandles: number[] = [];

  return {
    scheduler: {
      requestIdle: (cb) => {
        const id = nextId++;
        idleCallbacks.set(id, cb);
        return id;
      },
      cancelIdle: (id) => {
        cancelledIdleHandles.push(id);
        idleCallbacks.delete(id);
      },
      setTimeout: (cb) => {
        const id = nextId++;
        timeoutCallbacks.set(id, cb);
        return id;
      },
      clearTimeout: (id) => {
        cancelledTimeoutHandles.push(id);
        timeoutCallbacks.delete(id);
      },
    },
    flushAllIdle: () => {
      const entries = Array.from(idleCallbacks.entries());
      idleCallbacks.clear();
      for (const [, cb] of entries) cb();
    },
    flushAllTimeouts: () => {
      const entries = Array.from(timeoutCallbacks.entries());
      timeoutCallbacks.clear();
      for (const [, cb] of entries) cb();
    },
    cancelledIdleHandles,
    cancelledTimeoutHandles,
  };
}

describe('detailPrerender', () => {
  beforeEach(() => {
    __resetDetailPrerenderStateForTests();
  });

  it('extracts truck IDs strictly from /caminhoes/:id detail routes', () => {
    assert.equal(extractDetailTruckIdFromRoute('/caminhoes/fh-540-abc'), 'fh-540-abc');
    assert.equal(
      extractDetailTruckIdFromRoute('/caminhoes/truck%2042?ref=home#fotos'),
      'truck 42'
    );
    assert.equal(extractDetailTruckIdFromRoute('/caminhoes'), null);
    assert.equal(extractDetailTruckIdFromRoute('/caminhoes?marca=Volvo'), null);
    assert.equal(extractDetailTruckIdFromRoute('/caminhoes/a/b'), null);
    assert.equal(extractDetailTruckIdFromRoute('/'), null);
  });

  it('selects hovered candidate when active, falling back to featured approved truck', () => {
    const trucks = [
      makeTruck({ id: 't-pending', status_publicacao: 'pendente', destaque: true }),
      makeTruck({ id: 't-sold', vendido: true, destaque: true }),
      makeTruck({ id: 't-regular', destaque: false }),
      makeTruck({ id: 't-featured', destaque: true }),
    ];

    assert.equal(selectPrerenderCandidateTruck(trucks)?.id, 't-featured');
    assert.equal(selectPrerenderCandidateTruck(trucks, 't-regular')?.id, 't-regular');
    assert.equal(selectPrerenderCandidateTruck(trucks, 't-sold')?.id, 't-featured');
    assert.equal(selectPrerenderCandidateTruck([]), null);
  });

  it('notifies subscribers when a listing card signals a target truck candidate', () => {
    const seen: string[] = [];
    const unsubscribe = subscribeDetailPrerenderCandidate((id) => seen.push(id));

    notifyDetailPrerenderCandidate('truck-hover-1');
    notifyDetailPrerenderCandidate(null);
    notifyDetailPrerenderCandidate('truck-hover-2');
    unsubscribe();
    notifyDetailPrerenderCandidate('truck-hover-3');

    assert.deepEqual(seen, ['truck-hover-1', 'truck-hover-2']);
    assert.equal(getLastDetailPrerenderCandidateId(), 'truck-hover-3');
  });

  it('uses requestIdleCallback to warm critical detail modules before marking Suspense ready, then warms secondary modals', async () => {
    const manual = createManualIdleScheduler();
    let criticalWarmed = 0;
    let secondaryWarmed = 0;
    let readyCalls = 0;

    const cleanup = scheduleDetailComponentPrerender({
      currentPath: '/caminhoes',
      hasTrucks: true,
      isConstrained: false,
      scheduler: manual.scheduler,
      warmCriticalModules: async () => {
        criticalWarmed += 1;
      },
      warmSecondaryModules: async () => {
        secondaryWarmed += 1;
      },
      onCriticalReady: () => {
        readyCalls += 1;
      },
    });

    assert.equal(criticalWarmed, 0);
    assert.equal(readyCalls, 0);

    // Wave 1: initial requestIdleCallback fires
    manual.flushAllIdle();
    await Promise.resolve();
    assert.equal(criticalWarmed, 1);
    assert.equal(readyCalls, 1);
    assert.equal(secondaryWarmed, 0);

    // Wave 2: deferred timeout + second requestIdleCallback warms heavy secondary modals
    manual.flushAllTimeouts();
    manual.flushAllIdle();
    await Promise.resolve();
    assert.equal(secondaryWarmed, 1);

    cleanup();
  });

  it('skips scheduling when on detail route, without trucks, or on constrained network, and cancels cleanly on unmount', () => {
    const manual = createManualIdleScheduler();
    let readyCalls = 0;

    scheduleDetailComponentPrerender({
      currentPath: '/caminhoes/truck-1',
      hasTrucks: true,
      isConstrained: false,
      scheduler: manual.scheduler,
      warmCriticalModules: async () => {},
      onCriticalReady: () => {
        readyCalls += 1;
      },
    });
    scheduleDetailComponentPrerender({
      currentPath: '/',
      hasTrucks: false,
      isConstrained: false,
      scheduler: manual.scheduler,
      warmCriticalModules: async () => {},
      onCriticalReady: () => {
        readyCalls += 1;
      },
    });
    scheduleDetailComponentPrerender({
      currentPath: '/',
      hasTrucks: true,
      isConstrained: true,
      scheduler: manual.scheduler,
      warmCriticalModules: async () => {},
      onCriticalReady: () => {
        readyCalls += 1;
      },
    });

    manual.flushAllIdle();
    assert.equal(readyCalls, 0);

    // Active schedule cancelled before idle callback fires
    const cancel = scheduleDetailComponentPrerender({
      currentPath: '/',
      hasTrucks: true,
      isConstrained: false,
      scheduler: manual.scheduler,
      warmCriticalModules: async () => {},
      onCriticalReady: () => {
        readyCalls += 1;
      },
    });
    cancel();
    manual.flushAllIdle();
    assert.equal(readyCalls, 0);
    assert.equal(manual.cancelledIdleHandles.length, 1);
  });
});
