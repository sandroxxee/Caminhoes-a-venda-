import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  ListingMetricsStore,
  hashMetricActorKey,
  registerListingMetricsRoutes,
  summarizeListingMetrics,
} from './listingMetricsStore';
import type { TruckItem, UserRole } from '../types';

const sampleCatalog: TruckItem[] = [
  {
    id: 'trk-owner-a',
    user_id: 'user-a',
    titulo: 'Volvo FH 540 2022',
    marca: 'Volvo',
    modelo: 'FH 540',
    ano_fabricacao: 2022,
    ano_modelo: 2022,
    preco: 780000,
    quilometragem: 180000,
    cidade: 'Curitiba',
    estado: 'PR',
    perfil: 'caminhoes',
    descricao: 'Revisado',
    whatsapp: '41999990001',
    status: 'Publicado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    views: 0,
    visualizacoes: 0,
    cliques_whatsapp: 0,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    imagens: [],
  },
  {
    id: 'trk-owner-b',
    user_id: 'user-b',
    titulo: 'Scania R450 Vendido',
    marca: 'Scania',
    modelo: 'R450',
    ano_fabricacao: 2021,
    ano_modelo: 2021,
    preco: 640000,
    quilometragem: 250000,
    cidade: 'São Paulo',
    estado: 'SP',
    perfil: 'caminhoes',
    descricao: 'Vendido',
    whatsapp: '11999990002',
    status: 'Vendido',
    status_publicacao: 'aprovado',
    status_negociacao: 'vendido',
    vendido: true,
    reservado: false,
    destaque: false,
    verificado: false,
    abaixo_fipe: false,
    views: 0,
    visualizacoes: 0,
    cliques_whatsapp: 0,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    imagens: [],
  },
];

async function withMetricsServer(
  options: {
    authUser?: { uid: string; role: UserRole } | null;
    partnerLeadsByScope?: (scope: 'portal' | 'owner', ownerUid?: string) => number;
  },
  fn: (ctx: { baseUrl: string; dataDir: string; store: ListingMetricsStore }) => Promise<void>
) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-metrics-test-'));
  const store = new ListingMetricsStore(dataDir);
  const app = express();
  app.use(express.json());

  const verifyAuth = () => options.authUser ?? null;
  const requireAuthenticated: express.RequestHandler = (_req, res, next) => {
    if (!verifyAuth()) {
      res.status(401).json({ ok: false, error: 'Sessão inválida.' });
      return;
    }
    next();
  };

  registerListingMetricsRoutes(app, {
    dataDir,
    store,
    sessionSalt: 'test-salt',
    requireAuthenticated,
    verifyAuth,
    getCatalog: async () => sampleCatalog,
    countPartnerLeads: async ({ scope, ownerUid }) =>
      options.partnerLeadsByScope ? options.partnerLeadsByScope(scope, ownerUid) : 0,
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    await fn({ baseUrl, dataDir, store });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(dataDir, { recursive: true, force: true });
  }
}

test('ListingMetricsStore deduplicates detail views (30m) and whatsapp clicks (5m) and persists across reloads', async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-metrics-dedup-'));
  try {
    const store = new ListingMetricsStore(dataDir);
    const actorHash = hashMetricActorKey('uid:visitor-1', 'salt');
    const t0 = Date.parse('2026-12-13T12:00:00.000Z');

    const firstView = await store.recordEvent({
      truck_id: 'trk-owner-a',
      owner_user_id: 'user-a',
      event_type: 'detail_view',
      actor_hash: actorHash,
      nowMs: t0,
    });
    assert.equal(firstView.recorded, true);
    assert.equal(firstView.deduplicated, false);

    // Repeat view within 10 minutes must be deduplicated
    const dupView = await store.recordEvent({
      truck_id: 'trk-owner-a',
      owner_user_id: 'user-a',
      event_type: 'detail_view',
      actor_hash: actorHash,
      nowMs: t0 + 10 * 60_000,
    });
    assert.equal(dupView.recorded, false);
    assert.equal(dupView.deduplicated, true);

    // View after 31 minutes must be recorded
    const laterView = await store.recordEvent({
      truck_id: 'trk-owner-a',
      owner_user_id: 'user-a',
      event_type: 'detail_view',
      actor_hash: actorHash,
      nowMs: t0 + 31 * 60_000,
    });
    assert.equal(laterView.recorded, true);

    // WhatsApp click dedup window is 5 minutes
    const click1 = await store.recordEvent({
      truck_id: 'trk-owner-a',
      owner_user_id: 'user-a',
      event_type: 'whatsapp_click',
      actor_hash: actorHash,
      nowMs: t0 + 32 * 60_000,
    });
    assert.equal(click1.recorded, true);

    const dupClick = await store.recordEvent({
      truck_id: 'trk-owner-a',
      owner_user_id: 'user-a',
      event_type: 'whatsapp_click',
      actor_hash: actorHash,
      nowMs: t0 + 34 * 60_000,
    });
    assert.equal(dupClick.deduplicated, true);

    // Reload from disk and verify persisted counts & period filtering
    const reloaded = new ListingMetricsStore(dataDir);
    const events = await reloaded.getEvents();
    assert.equal(events.length, 3);

    const summary7d = summarizeListingMetrics(events, {
      period: '7d',
      scope: 'portal',
      nowMs: t0 + 35 * 60_000,
    });
    assert.equal(summary7d.totalDetailViews, 2);
    assert.equal(summary7d.totalWhatsappClicks, 1);
    assert.equal(summary7d.whatsappClickRate, 50);

    // 40 days later, 30d window should be empty while 'all' keeps all events
    const summary30dOld = summarizeListingMetrics(events, {
      period: '30d',
      scope: 'portal',
      nowMs: t0 + 40 * 24 * 60 * 60_000,
    });
    assert.equal(summary30dOld.totalDetailViews, 0);

    const summaryAllOld = summarizeListingMetrics(events, {
      period: 'all',
      scope: 'portal',
      nowMs: t0 + 40 * 24 * 60 * 60_000,
    });
    assert.equal(summaryAllOld.totalDetailViews, 2);
  } finally {
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});

test('listing metrics routes validate inputs, require auth on summary, and isolate owner vs admin scopes', async () => {
  // Unauthenticated can post valid events, gets 400/404 on bad payloads, and 401 on summary
  await withMetricsServer({ authUser: null }, async ({ baseUrl }) => {
    const badType = await fetch(`${baseUrl}/api/metrics/listing-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ truckId: 'trk-owner-a', eventType: 'fake_event' }),
    });
    assert.equal(badType.status, 400);

    const missingTruck = await fetch(`${baseUrl}/api/metrics/listing-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ truckId: 'trk-unknown', eventType: 'detail_view' }),
    });
    assert.equal(missingTruck.status, 404);

    const unauthSummary = await fetch(`${baseUrl}/api/metrics/summary?period=30d`);
    assert.equal(unauthSummary.status, 401);
  });

  // Owner sees only their own truck events, leads, and sold count
  await withMetricsServer(
    {
      authUser: { uid: 'user-a', role: 'revenda' },
      partnerLeadsByScope: (scope, ownerUid) => (scope === 'owner' && ownerUid === 'user-a' ? 2 : 9),
    },
    async ({ baseUrl, store }) => {
      await store.recordEvent({
        truck_id: 'trk-owner-a',
        owner_user_id: 'user-a',
        event_type: 'detail_view',
        actor_hash: 'actor-1',
      });
      await store.recordEvent({
        truck_id: 'trk-owner-b',
        owner_user_id: 'user-b',
        event_type: 'detail_view',
        actor_hash: 'actor-2',
      });
      await store.recordEvent({
        truck_id: 'trk-owner-b',
        owner_user_id: 'user-b',
        event_type: 'whatsapp_click',
        actor_hash: 'actor-2',
      });

      const resp = await fetch(`${baseUrl}/api/metrics/summary?period=30d`);
      assert.equal(resp.status, 200);
      const body = (await resp.json()) as {
        ok: boolean;
        summary: {
          scope: string;
          totalDetailViews: number;
          totalWhatsappClicks: number;
          partnerLeadsCount: number;
          reportedSoldCount: number;
          byTruck: Array<{ truck_id: string }>;
        };
      };
      assert.equal(body.ok, true);
      assert.equal(body.summary.scope, 'owner');
      assert.equal(body.summary.totalDetailViews, 1);
      assert.equal(body.summary.totalWhatsappClicks, 0);
      assert.equal(body.summary.partnerLeadsCount, 2);
      assert.equal(body.summary.reportedSoldCount, 0);
      assert.deepEqual(
        body.summary.byTruck.map((t) => t.truck_id),
        ['trk-owner-a']
      );
    }
  );

  // Admin sees full portal summary
  await withMetricsServer(
    {
      authUser: { uid: 'admin-1', role: 'admin' },
      partnerLeadsByScope: (scope) => (scope === 'portal' ? 9 : 0),
    },
    async ({ baseUrl, store }) => {
      await store.recordEvent({
        truck_id: 'trk-owner-a',
        owner_user_id: 'user-a',
        event_type: 'detail_view',
        actor_hash: 'actor-1',
      });
      await store.recordEvent({
        truck_id: 'trk-owner-b',
        owner_user_id: 'user-b',
        event_type: 'whatsapp_click',
        actor_hash: 'actor-2',
      });

      const resp = await fetch(`${baseUrl}/api/metrics/summary?period=30d`);
      assert.equal(resp.status, 200);
      const body = (await resp.json()) as {
        ok: boolean;
        summary: {
          scope: string;
          totalDetailViews: number;
          totalWhatsappClicks: number;
          partnerLeadsCount: number;
          reportedSoldCount: number;
        };
      };
      assert.equal(body.summary.scope, 'portal');
      assert.equal(body.summary.totalDetailViews, 1);
      assert.equal(body.summary.totalWhatsappClicks, 1);
      assert.equal(body.summary.partnerLeadsCount, 9);
      assert.equal(body.summary.reportedSoldCount, 1);
    }
  );
});
