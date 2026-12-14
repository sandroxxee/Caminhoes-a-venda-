import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, afterEach } from 'node:test';
import express from 'express';
import http from 'node:http';
import type { TruckItem } from '../types';
import { MultiProviderAiOrchestrator } from './aiOrchestrator';
import {
  analyzeBestTimesAndCalendar,
  buildContinuousLearningSnapshot,
  computeDailyGoalsSnapshot,
  rankTrucksForBroadcast,
} from './commercialGrowthEngine';
import {
  GrowthOperationsStore,
  diagnoseIntegrationsAndApis,
  registerGrowthOperationsRoutes,
} from './growthOperationsStore';
import { registerMultichannelRoutes } from './multichannelServerHandler';
import { validateTruckDistributionEligibility } from './multichannelQueueHelpers';
import type { ConnectedAccountStatus, DistributionTaskItem } from './multichannelEngine';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cav-growth-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop()!;
    await fs.rm(d, { recursive: true, force: true }).catch(() => undefined);
  }
});

function makeTruck(overrides: Partial<TruckItem> = {}): TruckItem {
  return {
    id: 'truck-1',
    user_id: 'seller-1',
    titulo: 'Volvo FH 540 6x4 2022 Globetrotter',
    marca: 'Volvo',
    modelo: 'FH 540',
    perfil: 'caminhoes',
    ano_fabricacao: 2022,
    ano_modelo: 2022,
    preco: 790000,
    preco_fipe: 820000,
    quilometragem: 185000,
    combustivel: 'Diesel',
    cambio: 'Automático',
    tracao: '6x4',
    cidade: 'Curitiba',
    estado: 'PR',
    descricao:
      'Volvo FH 540 6x4 Globetrotter 2022 único dono, revisado em concessionária Volvo, pacote LC completo, pneus Michelin novos e histórico completo de manutenção.',
    imagens: [
      { id: 'img1', image_url: 'https://cdn.example.com/fh1.jpg', principal: true, ordem: 1 },
      { id: 'img2', image_url: 'https://cdn.example.com/fh2.jpg', principal: false, ordem: 2 },
      { id: 'img3', image_url: 'https://cdn.example.com/fh3.jpg', principal: false, ordem: 3 },
      { id: 'img4', image_url: 'https://cdn.example.com/fh4.jpg', principal: false, ordem: 4 },
    ],
    destaque: true,
    verificado: true,
    abaixo_fipe: true,
    views: 10,
    visualizacoes: 10,
    cliques_whatsapp: 2,
    vendido: false,
    reservado: false,
    suspenso: false,
    pausado_denuncias: false,
    status: 'Publicado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    whatsapp: '41999990000',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    confirmado_em: new Date().toISOString(),
    ...overrides,
  };
}

function makeAccount(overrides: Partial<ConnectedAccountStatus> = {}): ConnectedAccountStatus {
  return {
    providerId: 'facebook_business',
    label: 'Facebook Pages API',
    connected: true,
    oauthClientConfigured: true,
    scopesGranted: ['pages_manage_posts', 'pages_read_engagement', 'pages_show_list'],
    requiresAppReview: true,
    requiresCommercialPlan: false,
    requirementNotice: 'Meta Graph API',
    ...overrides,
  };
}

function makeDistTask(overrides: Partial<DistributionTaskItem> = {}): DistributionTaskItem {
  const nowIso = new Date().toISOString();
  return {
    id: 'dist-1',
    idempotencyKey: 'key-1',
    truckId: 'truck-1',
    truckTitle: 'Volvo FH 540 6x4',
    truckPrice: 790000,
    truckImageUrl: 'https://cdn.example.com/fh1.jpg',
    platformId: 'facebook_organic',
    placementId: 'facebook_feed',
    status: 'pronto_para_publicar',
    executionMode: 'manual_assistido',
    headline: 'Volvo FH 540',
    description: 'Oferta revisada',
    hashtags: ['#Volvo'],
    commercialCta: 'Ver anúncio',
    trackableLink: 'https://caminhoesavenda.com/caminhoes/volvo-fh-540',
    attempts: 0,
    maxAttempts: 3,
    createdBy: 'seller-1',
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
}

describe('Central Operacional de Metas, Horários, IA e Automação', () => {
  it('calcula metas diárias dinâmicas e separa alcance sem API externa de métricas reais', () => {
    const now = new Date('2026-12-14T15:00:00Z');
    const trucks = [
      makeTruck({ id: 't1', user_id: 'seller-1' }),
      makeTruck({ id: 't2', user_id: 'seller-1' }),
      makeTruck({ id: 't3', user_id: 'seller-1', vendido: true }),
    ];
    const dists = [
      makeDistTask({
        id: 'd1',
        status: 'publicado',
        platformId: 'facebook_organic',
        executionMode: 'manual_assistido',
        publishedAt: '2026-12-14T13:00:00Z',
        updatedAt: '2026-12-14T13:00:00Z',
      }),
    ];
    const report = computeDailyGoalsSnapshot({
      scope: 'seller',
      ownerUid: 'seller-1',
      activeTrucks: trucks,
      distributions: dists,
      paidCampaigns: [],
      attributionEvents: [
        {
          id: 'a1',
          timestamp: '2026-12-14T14:00:00Z',
          eventType: 'utm_visit',
          utmSource: 'facebook',
          utmMedium: 'feed',
          utmCampaign: 'camp',
          truckId: 't1',
          path: '/caminhoes/volvo-fh-540',
        },
      ],
      metricEvents: [
        {
          id: 'm1',
          truck_id: 't1',
          event_type: 'whatsapp_click',
          actor_hash: 'h1',
          created_at: '2026-12-14T14:10:00Z',
        },
      ],
      accounts: [makeAccount({ connected: false })],
      sellerPlanMeta: { autoDestaque: true },
      now,
    });

    assert.equal(report.scope, 'seller');
    const fbGoal = report.goals.find((g) => g.id === 'publicacoes_facebook')!;
    const clickGoal = report.goals.find((g) => g.id === 'cliques_marketplace')!;
    const leadGoal = report.goals.find((g) => g.id === 'leads_contatos')!;
    const reachGoal = report.goals.find((g) => g.id === 'alcance_engajamento')!;

    assert.equal(fbGoal.realizado, 1);
    assert.equal(clickGoal.realizado, 1);
    assert.equal(leadGoal.realizado, 1);
    assert.equal(reachGoal.metricAvailability, 'parcial_sem_api');
    // Admin-only paid campaign goal is omitted in seller scope
    assert.equal(report.goals.some((g) => g.id === 'campanhas_realizadas'), false);
  });

  it('ranqueia seleção comercial excluindo vendidos, suspensos e pausados por denúncia e respeita anti-repetição', () => {
    const now = new Date('2026-12-14T15:00:00Z');
    const eligibleFresh = makeTruck({ id: 't-fresh', titulo: 'Scania R450 Novo' });
    const eligibleCooldown = makeTruck({ id: 't-cool', titulo: 'MB Actros em Cooldown' });
    const sold = makeTruck({ id: 't-sold', vendido: true, status_negociacao: 'vendido' });
    const suspended = makeTruck({ id: 't-susp', suspenso: true });
    const complaintPaused = makeTruck({ id: 't-den', pausado_denuncias: true });

    const eligSusp = validateTruckDistributionEligibility(suspended, { uid: 'admin', role: 'admin' });
    assert.equal(eligSusp.ok, false);
    const eligDen = validateTruckDistributionEligibility(complaintPaused, { uid: 'admin', role: 'admin' });
    assert.equal(eligDen.ok, false);

    const ranked = rankTrucksForBroadcast({
      trucks: [eligibleCooldown, eligibleFresh, sold, suspended, complaintPaused],
      distributions: [
        makeDistTask({
          id: 'd-recent',
          truckId: 't-cool',
          status: 'publicado',
          publishedAt: '2026-12-14T12:00:00Z',
        }),
      ],
      attributionEvents: [],
      metricEvents: [],
      accounts: [makeAccount()],
      cooldownHours: 24,
      now,
    });

    assert.equal(ranked.length, 2);
    assert.equal(ranked[0].truckId, 't-fresh');
    assert.equal(ranked[0].inCooldown, false);
    assert.equal(ranked[1].truckId, 't-cool');
    assert.equal(ranked[1].inCooldown, true);
  });

  it('separa dados observados de estimativas iniciais nos melhores horários e gera calendário de 7 dias', () => {
    const now = new Date('2026-12-14T15:00:00Z');
    const analysisEmpty = analyzeBestTimesAndCalendar({
      distributions: [],
      attributionEvents: [],
      metricEvents: [],
      rankedTrucks: rankTrucksForBroadcast({
        trucks: [makeTruck()],
        distributions: [],
        attributionEvents: [],
        metricEvents: [],
        accounts: [makeAccount()],
        now,
      }),
      accounts: [makeAccount()],
      now,
    });

    assert.equal(analysisEmpty.hasSufficientObservedHistory, false);
    assert.equal(
      analysisEmpty.recommendedSlots.every((s) => s.classification === 'estimativa'),
      true
    );
    assert.equal(analysisEmpty.smartCalendar.length, 7);
    assert.equal(analysisEmpty.abTestSuggestions.length >= 2, true);

    const observedAnalysis = analyzeBestTimesAndCalendar({
      distributions: Array.from({ length: 8 }, (_, idx) =>
        makeDistTask({
          id: `d-${idx}`,
          status: 'publicado',
          publishedAt: '2026-12-14T15:00:00Z',
        })
      ),
      attributionEvents: [
        {
          id: 'e1',
          timestamp: '2026-12-14T15:10:00Z',
          eventType: 'whatsapp_click',
          utmSource: 'facebook',
          utmMedium: 'feed',
          utmCampaign: 'teste',
          path: '/caminhoes/volvo-fh-540',
        },
      ],
      metricEvents: [],
      rankedTrucks: [],
      accounts: [makeAccount()],
      now,
    });

    assert.equal(observedAnalysis.recommendedSlots[0].classification, 'observado');
    assert.equal(observedAnalysis.recommendedSlots[0].observedEvents >= 8, true);
  });

  it('classifica corretamente aprendizado contínuo e diagnósticos de APIs (token expirado, desconectado, escopo, inelegível)', () => {
    const learning = buildContinuousLearningSnapshot({
      trucks: [makeTruck()],
      distributions: [
        makeDistTask({ status: 'publicado', platformId: 'facebook_organic', placementId: 'facebook_feed' }),
        makeDistTask({ id: 'd2', status: 'erro_integracao', platformId: 'instagram_organic', placementId: 'instagram_feed' }),
      ],
      paidCampaigns: [],
      attributionEvents: [
        {
          id: 'a1',
          timestamp: new Date().toISOString(),
          eventType: 'lead_submitted',
          utmSource: 'facebook',
          utmMedium: 'feed',
          utmCampaign: 'c1',
          truckId: 'truck-1',
          path: '/caminhoes/volvo-fh-540',
        },
      ],
      metricEvents: [
        {
          id: 'm1',
          truck_id: 'truck-1',
          event_type: 'detail_view',
          actor_hash: 'x1',
          created_at: new Date().toISOString(),
        },
      ],
    });

    assert.equal(learning.topVehicles[0].truckId, 'truck-1');
    assert.equal(learning.topFormats.some((f) => f.format === 'feed' && f.publishedCount === 1), true);

    const diag = diagnoseIntegrationsAndApis({
      accounts: [
        makeAccount({ providerId: 'facebook_business', connected: true, tokenExpiresAt: '2020-01-01T00:00:00Z' }),
        makeAccount({ providerId: 'instagram_professional', connected: false, scopesGranted: [] }),
        makeAccount({
          providerId: 'youtube',
          connected: true,
          scopesGranted: [],
          tokenExpiresAt: undefined,
        }),
        makeAccount({ providerId: 'mercado_livre', connected: true, scopesGranted: ['read', 'write', 'offline_access'] }),
      ],
      aiProviders: [],
      distributions: [],
      env: {} as NodeJS.ProcessEnv,
    });

    assert.equal(diag.find((d) => d.serviceId === 'facebook_business')?.diagnosticCode, 'token_expirado');
    assert.equal(diag.find((d) => d.serviceId === 'instagram_professional')?.diagnosticCode, 'api_desconectada');
    assert.equal(diag.find((d) => d.serviceId === 'youtube')?.diagnosticCode, 'permissao_insuficiente');
    assert.equal(diag.find((d) => d.serviceId === 'mercado_livre')?.diagnosticCode, 'conta_inelegivel');
  });

  it('orquestrador de IA reporta apenas provedores realmente configurados e usa cache + fallback local determinístico', async () => {
    const orchestrator = new MultiProviderAiOrchestrator({ env: {} as NodeJS.ProcessEnv });
    const statuses = orchestrator.getProviderStatuses();
    assert.equal(statuses.find((s) => s.providerId === 'google_gemini')?.connected, false);
    assert.equal(statuses.find((s) => s.providerId === 'openai')?.connected, false);
    assert.equal(statuses.find((s) => s.providerId === 'local_deterministic')?.connected, true);

    const res = await orchestrator.generateText({
      task: 'daily_plan',
      prompt: 'Resumir plano de hoje',
      localFallbackText: 'Resumo determinístico seguro.',
    });
    assert.equal(res.providerId, 'local_deterministic');
    assert.equal(res.sourceLabel, 'motor_deterministico_local');
    assert.equal(res.text, 'Resumo determinístico seguro.');
  });

  it('executa fluxo completo HTTP + automação: RBAC, isolamento de vendedor, duplicidade, execução e recuperação, confirmação assistida e cancelamento automático ao vender', async () => {
    const dir = await makeTempDir();
    let catalog: TruckItem[] = [
      makeTruck({ id: 't-seller1', user_id: 'seller-1', titulo: 'Scania R500 Seller 1' }),
      makeTruck({ id: 't-seller2', user_id: 'seller-2', titulo: 'DAF XF Seller 2' }),
    ];

    const app = express();
    app.use(express.json());

    const verifyAuth = (req: express.Request) => {
      const role = String(req.headers['x-test-role'] || '');
      const uid = String(req.headers['x-test-uid'] || '');
      if (!role || !uid) return null;
      return { uid, email: `${uid}@test.local`, role };
    };
    const requireBroadcastUser: express.RequestHandler = (req, res, next) => {
      const a = verifyAuth(req);
      if (!a) return res.status(401).json({ ok: false, error: 'Não autenticado' });
      return next();
    };
    const requireAdmin: express.RequestHandler = (req, res, next) => {
      const a = verifyAuth(req);
      if (!a) return res.status(401).json({ ok: false, error: 'Não autenticado' });
      if (a.role !== 'admin') return res.status(403).json({ ok: false, error: 'Somente admin' });
      return next();
    };

    const mcHandle = registerMultichannelRoutes(app, {
      dataDir: dir,
      sessionSecret: 'test-secret-key-32-chars-minimum-ok',
      requireAdmin,
      requireBroadcastUser,
      verifySessionToken: () => null,
      verifyAuth,
      getCatalog: async () => catalog,
    });

    const growthStore = new GrowthOperationsStore(dir);
    const aiOrch = new MultiProviderAiOrchestrator({ env: {} as NodeJS.ProcessEnv });
    registerGrowthOperationsRoutes(app, {
      store: growthStore,
      multichannelHandle: mcHandle,
      aiOrchestrator: aiOrch,
      requireAdmin,
      requireBroadcastUser,
      verifyAuth,
      getCatalog: async () => catalog,
      getMetricEvents: async () => [],
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as any).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Admin RBAC: non-admin cannot change automation config or run cycle
      const nonAdminConfigRes = await fetch(`${base}/api/growth/automation/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'vendedor', 'x-test-uid': 'seller-1' },
        body: JSON.stringify({ mode: 'automatico' }),
      });
      assert.equal(nonAdminConfigRes.status, 403);

      // 2. Seller isolation: seller-1 cannot prepare dispatch for seller-2's truck
      const crossSellerRes = await fetch(`${base}/api/growth/prepare-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'vendedor', 'x-test-uid': 'seller-1' },
        body: JSON.stringify({ truckId: 't-seller2', placementId: 'facebook_feed' }),
      });
      assert.equal(crossSellerRes.status, 403);

      // 3. Seller-1 prepares own listing + duplicate prevention
      const prepOk = await fetch(`${base}/api/growth/prepare-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'vendedor', 'x-test-uid': 'seller-1' },
        body: JSON.stringify({ truckId: 't-seller1', placementId: 'facebook_feed' }),
      });
      assert.equal(prepOk.status, 201);
      const prepBody = (await prepOk.json()) as any;
      const createdTaskId = prepBody.task.id as string;

      const prepDup = await fetch(`${base}/api/growth/prepare-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'vendedor', 'x-test-uid': 'seller-1' },
        body: JSON.stringify({ truckId: 't-seller1', placementId: 'facebook_feed' }),
      });
      assert.equal(prepDup.status, 409);

      // 4. Seller-1 command center sees ONLY own truck & task, never seller-2
      const sellerCmd = await fetch(`${base}/api/growth/command-center`, {
        headers: { 'x-test-role': 'vendedor', 'x-test-uid': 'seller-1' },
      });
      assert.equal(sellerCmd.status, 200);
      const sellerData = (await sellerCmd.json()) as any;
      assert.equal(sellerData.rankedTrucks.some((t: any) => t.truckId === 't-seller2'), false);
      assert.equal(sellerData.queues.scheduledTasks.length, 1);

      // 5. Assisted share requires explicit confirmation (never published before confirmation)
      const confirmRes = await fetch(`${base}/api/multichannel/distributions/${createdTaskId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'vendedor', 'x-test-uid': 'seller-1' },
        body: JSON.stringify({
          action: 'publish_assisted',
          publishedUrl: 'https://www.facebook.com/post/12345',
        }),
      });
      assert.equal(confirmRes.status, 200);
      const confirmBody = (await confirmRes.json()) as any;
      assert.equal(confirmBody.distributions[0].status, 'publicado');
      assert.equal(confirmBody.distributions[0].publishedUrl, 'https://www.facebook.com/post/12345');

      // 6. Future scheduled task gets auto-cancelled immediately when truck is marked sold
      const schedFuture = new Date(Date.now() + 86_400_000).toISOString();
      const prepFuture = await fetch(`${base}/api/growth/prepare-dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'vendedor', 'x-test-uid': 'seller-1' },
        body: JSON.stringify({
          truckId: 't-seller1',
          placementId: 'instagram_feed',
          scheduledAt: schedFuture,
        }),
      });
      assert.equal(prepFuture.status, 201);
      const futureTaskId = ((await prepFuture.json()) as any).task.id as string;

      // Mark truck as sold in catalog and run automation cycle
      catalog = catalog.map((t) =>
        t.id === 't-seller1' ? { ...t, vendido: true, status_negociacao: 'vendido' } : t
      );

      const adminRun = await fetch(`${base}/api/growth/run-cycle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'admin', 'x-test-uid': 'admin-1' },
        body: JSON.stringify({}),
      });
      assert.equal(adminRun.status, 200);
      const runSummary = ((await adminRun.json()) as any).summary;
      assert.equal(runSummary.cancelledUnavailableCount >= 1, true);

      const afterStore = await mcHandle.readStore();
      const futureTaskAfter = afterStore.distributions.find((d) => d.id === futureTaskId)!;
      assert.equal(futureTaskAfter.status, 'pausado');
      assert.match(futureTaskAfter.errorMessage || '', /Cancelada automaticamente/i);

      // 7. API disconnection pauses scheduled api_oficial tasks automatically
      const mcNow = await mcHandle.readStore();
      mcNow.distributions.unshift(
        makeDistTask({
          id: 'dist-official-paused',
          truckId: 't-seller2',
          platformId: 'facebook_organic',
          executionMode: 'api_oficial',
          status: 'pronto_para_publicar',
        })
      );
      await mcHandle.writeStore(mcNow);

      const adminRun2 = await fetch(`${base}/api/growth/run-cycle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-test-role': 'admin', 'x-test-uid': 'admin-1' },
        body: JSON.stringify({}),
      });
      assert.equal(adminRun2.status, 200);
      const run2Summary = ((await adminRun2.json()) as any).summary;
      assert.equal(run2Summary.pausedDisconnectedCount >= 1, true);
      const officialAfter = (await mcHandle.readStore()).distributions.find(
        (d) => d.id === 'dist-official-paused'
      )!;
      assert.equal(officialAfter.status, 'pausado');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('executa publicação automática em horário permitido e recupera tarefa após erro de API com retry limitado', async () => {
    const dir = await makeTempDir();
    const truck = makeTruck({ id: 't-auto', user_id: 'admin-1', titulo: 'Volvo FH Automático' });

    const app = express();
    app.use(express.json());
    const okMw: express.RequestHandler = (_req, _res, next) => next();
    const mcHandle = registerMultichannelRoutes(app, {
      dataDir: dir,
      sessionSecret: 'test-secret-key-32-chars-minimum-ok',
      requireAdmin: okMw,
      requireBroadcastUser: okMw,
      verifySessionToken: () => ({ uid: 'admin-1', email: 'admin@test.local', role: 'admin' }),
      verifyAuth: () => ({ uid: 'admin-1', email: 'admin@test.local', role: 'admin' }),
      getCatalog: async () => [truck],
    });
    const growthStore = new GrowthOperationsStore(dir);
    const aiOrch = new MultiProviderAiOrchestrator({ env: {} as NodeJS.ProcessEnv });

    // Configure Telegram Bot env temporarily so integration is officially connected
    const prevTgToken = process.env.TELEGRAM_BOT_TOKEN;
    const prevTgChannel = process.env.TELEGRAM_CHANNEL_ID;
    const prevFetch = globalThis.fetch;
    process.env.TELEGRAM_BOT_TOKEN = '123456789:AABBCCDDEEFFGGHHIIJJKKLLMMNNOOPPQQ';
    process.env.TELEGRAM_CHANNEL_ID = '@canalteste';

    let callNum = 0;
    globalThis.fetch = (async () => {
      callNum += 1;
      if (callNum === 1) {
        return new Response(JSON.stringify({ ok: false, description: 'Temporary 502 error' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: true, result: { message_id: 9981 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const gData = await growthStore.readStore();
      gData.automationConfig.mode = 'automatico';
      gData.automationConfig.allowedHoursStart = 0;
      gData.automationConfig.allowedHoursEnd = 23;
      gData.automationConfig.allowedAutoPlatforms = ['social_extra'];
      await growthStore.writeStore(gData);

      const mcData = await mcHandle.readStore();
      mcData.distributions.unshift(
        makeDistTask({
          id: 'dist-tg-auto',
          truckId: truck.id,
          truckTitle: truck.titulo,
          platformId: 'social_extra',
          placementId: 'telegram_broadcast',
          executionMode: 'api_oficial',
          status: 'pronto_para_publicar',
          attempts: 0,
          maxAttempts: 3,
        })
      );
      await mcHandle.writeStore(mcData);

      // Cycle 1: API returns 502 -> erro_integracao
      const cycle1 = await growthStore.runAutomationCycle({
        trigger: 'manual',
        multichannelHandle: mcHandle,
        getCatalog: async () => [truck],
        getMetricEvents: async () => [],
        aiOrchestrator: aiOrch,
        now: new Date('2026-12-14T15:00:00Z'),
      });
      assert.equal(cycle1.ok, true);
      assert.equal(cycle1.summary?.failedCount, 1);

      const midTask = (await mcHandle.readStore()).distributions.find((d) => d.id === 'dist-tg-auto')!;
      assert.equal(midTask.status, 'erro_integracao');

      // Cycle 2: onApiFailureRetry recovers it to publicado with real message_id
      const cycle2 = await growthStore.runAutomationCycle({
        trigger: 'manual',
        multichannelHandle: mcHandle,
        getCatalog: async () => [truck],
        getMetricEvents: async () => [],
        aiOrchestrator: aiOrch,
        now: new Date('2026-12-14T15:05:00Z'),
      });
      assert.equal(cycle2.ok, true);
      assert.equal(cycle2.summary?.retriedCount, 1);
      assert.equal(cycle2.summary?.executedOfficialCount, 1);

      const doneTask = (await mcHandle.readStore()).distributions.find((d) => d.id === 'dist-tg-auto')!;
      assert.equal(doneTask.status, 'publicado');
      assert.equal(doneTask.externalId, 'TG-canalteste-9981');
    } finally {
      globalThis.fetch = prevFetch;
      if (prevTgToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
      else process.env.TELEGRAM_BOT_TOKEN = prevTgToken;
      if (prevTgChannel === undefined) delete process.env.TELEGRAM_CHANNEL_ID;
      else process.env.TELEGRAM_CHANNEL_ID = prevTgChannel;
    }
  });
});
