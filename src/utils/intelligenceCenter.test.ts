import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  analyzePriceIntelligence,
  checkListingSpamPayload,
  computeSellerTrustProfiles,
  DEFAULT_INTELLIGENCE_CONFIG,
  evaluateListingSubmissionIntelligence,
  evaluateQualityScore,
  rankCatalogWithSmartDistribution,
  scanAvailabilityMonitoring,
} from './intelligenceCenter';
import {
  IntelligenceCenterStore,
  registerIntelligenceCenterRoutes,
} from './intelligenceCenterHandler';
import { PlatformNotificationsStore } from './platformNotificationsHandler';
import { validateVerificationQuestionnaire } from './accountVerification';
import { checkRouteAccess } from './accessControl';
import { SEVEN_DAYS_MS } from './listingQualityAndDuplicate';
import type { ListingReportItem, ServerAuditEntry, TruckItem, UserProfile } from '../types';

function makeTruck(overrides: Partial<TruckItem> = {}): TruckItem {
  const nowIso = '2026-06-01T12:00:00.000Z';
  return {
    id: 'trk-intel-1',
    user_id: 'seller-1',
    titulo: 'Volvo FH 540 6x4 Globetrotter 2022',
    marca: 'Volvo',
    modelo: 'FH 540',
    ano_fabricacao: 2022,
    ano_modelo: 2022,
    preco: 760000,
    preco_fipe: 790000,
    quilometragem: 210000,
    cidade: 'Curitiba',
    estado: 'PR',
    perfil: 'caminhoes',
    carroceria: 'Cavalo Mecânico',
    tracao: '6x4',
    cambio: 'Automatizado',
    motor: '540 cv',
    cor: 'Branco',
    combustivel: 'Diesel S10',
    descricao:
      'Caminhão único dono, revisado em concessionária Volvo, pneus novos, cabine leito teto alto, documentação 100% em dia e pronto para trabalhar.',
    whatsapp: '5541999887766',
    destaque: false,
    verificado: true,
    abaixo_fipe: false,
    status: 'Publicado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    views: 95,
    visualizacoes: 95,
    cliques_whatsapp: 11,
    created_at: nowIso,
    updated_at: nowIso,
    published_at: nowIso,
    cover_quality_score: 92,
    cover_quality_level: 'excelente',
    imagens: [
      { id: 'i1', image_url: 'https://cdn.example.com/fh-1.jpg', principal: true, ordem: 1 },
      { id: 'i2', image_url: 'https://cdn.example.com/fh-2.jpg', principal: false, ordem: 2 },
      { id: 'i3', image_url: 'https://cdn.example.com/fh-3.jpg', principal: false, ordem: 3 },
      { id: 'i4', image_url: 'https://cdn.example.com/fh-4.jpg', principal: false, ordem: 4 },
      { id: 'i5', image_url: 'https://cdn.example.com/fh-5.jpg', principal: false, ordem: 5 },
      { id: 'i6', image_url: 'https://cdn.example.com/fh-6.jpg', principal: false, ordem: 6 },
    ],
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'seller-1',
    nome: 'Transportes Sul',
    email: 'sul@example.com',
    telefone: '41999887766',
    role: 'vendedor',
    ativo: true,
    cadastro_conferido: true,
    cadastro_perfil: 'proprietario',
    created_at: '2026-01-01T10:00:00.000Z',
    updated_at: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

test('Qualidade 0-100 classifica Excelente, detecta fotos repetidas e reprova defeitos objetivos', () => {
  const rich = evaluateQualityScore(makeTruck());
  assert.ok(rich.score >= 90, `Esperado >= 90, obtido ${rich.score}`);
  assert.equal(rich.band, 'excelente');
  assert.equal(rich.criticalIssues.length, 0);

  const dupGallery = evaluateQualityScore(
    makeTruck({
      imagens: [
        { id: 'a', image_url: 'https://cdn.example.com/same.jpg', principal: true, ordem: 1 },
        { id: 'b', image_url: 'https://cdn.example.com/same.jpg', principal: false, ordem: 2 },
      ],
    })
  );
  assert.equal(dupGallery.duplicatePhotosInGallery, 1);
  assert.ok(dupGallery.suggestions.some((s) => s.toLowerCase().includes('repetida')));

  const criticalEval = evaluateListingSubmissionIntelligence(
    {
      ...makeTruck(),
      titulo: 'Oi',
      marca: '',
      modelo: '',
      ano_fabricacao: 0,
      cambio: '',
      tracao: '',
      motor: '',
      carroceria: '',
      cor: '',
      quilometragem: 0,
      cidade: '',
      estado: '',
      whatsapp: '',
      descricao: 'curta',
      preco: 100,
      cover_quality_score: 20,
      cover_quality_level: 'critica',
      imagens: [],
    },
    []
  );
  assert.equal(criticalEval.quality.band, 'insuficiente');
  assert.equal(criticalEval.shouldAutoReject, true);
});

test('Duplicidade bloqueia repetição do mesmo anunciante, mas permite veículo distinto do mesmo modelo/ano', () => {
  const existing = [
    makeTruck({
      id: 'trk-a',
      user_id: 'seller-1',
      titulo: 'Scania R450 Highline 2022 Branco',
      marca: 'Scania',
      modelo: 'R450',
      ano_fabricacao: 2022,
      cidade: 'Curitiba',
      preco: 650000,
    }),
  ];

  // Veículo distinto do mesmo dono e mesmo modelo/ano, mas outra cidade/preço/fotos
  const distinctSameModel = evaluateListingSubmissionIntelligence(
    makeTruck({
      id: 'trk-b',
      user_id: 'seller-1',
      titulo: 'Scania R450 Highline 2022 Vermelho - Segundo caminhão da frota',
      marca: 'Scania',
      modelo: 'R450',
      ano_fabricacao: 2022,
      cidade: 'Londrina',
      preco: 695000,
      imagens: [
        { id: 'x1', image_url: 'https://cdn.example.com/other-1.jpg', principal: true, ordem: 1 },
        { id: 'x2', image_url: 'https://cdn.example.com/other-2.jpg', principal: false, ordem: 2 },
        { id: 'x3', image_url: 'https://cdn.example.com/other-3.jpg', principal: false, ordem: 3 },
      ],
    }),
    existing
  );
  assert.equal(distinctSameModel.duplicate.shouldBlock, false);

  // Mesmo dono repetindo anúncio idêntico
  const repeated = evaluateListingSubmissionIntelligence(
    makeTruck({ id: 'trk-c', user_id: 'seller-1', titulo: 'Scania R450 Highline 2022 Branco', marca: 'Scania', modelo: 'R450', ano_fabricacao: 2022, cidade: 'Curitiba', preco: 650000 }),
    existing
  );
  assert.equal(repeated.duplicate.shouldBlock, true);
});

test('Inteligência de preços compara apenas com base real do portal ou FIPE sem inventar referência', () => {
  const portalPeers = [
    makeTruck({ id: 'p1', preco: 780000, ano_fabricacao: 2022 }),
    makeTruck({ id: 'p2', preco: 800000, ano_fabricacao: 2021 }),
  ];
  const competitive = analyzePriceIntelligence(
    makeTruck({ id: 'target-1', preco: 760000, preco_fipe: undefined }),
    portalPeers
  );
  assert.equal(competitive.classification, 'preco_competitivo');
  assert.ok(competitive.originLabel.includes('anúncio(s) equivalente(s)'));

  const noData = analyzePriceIntelligence(
    makeTruck({ id: 'target-2', marca: 'Sinotruk', preco: 350000, preco_fipe: undefined }),
    portalPeers
  );
  assert.equal(noData.classification, 'sem_referencia_suficiente');
});

test('Distribuição inteligente oculta suspensos/reprovados/vendidos, prioriza destaque e equilibra exposição', () => {
  const nowMs = Date.parse('2026-06-10T12:00:00.000Z');
  const ranked = rankCatalogWithSmartDistribution(
    [
      makeTruck({ id: 'rej', status_publicacao: 'reprovado' }),
      makeTruck({ id: 'susp', suspenso: true }),
      makeTruck({ id: 'sold', vendido: true }),
      makeTruck({ id: 'free-1', user_id: 'u-free', destaque: false, republished_at: '2026-06-10T10:00:00.000Z' }),
      makeTruck({ id: 'free-2', user_id: 'u-free', destaque: false, republished_at: '2026-06-10T09:00:00.000Z' }),
      makeTruck({ id: 'vip-1', user_id: 'u-vip', destaque: true, republished_at: '2026-06-08T10:00:00.000Z' }),
    ],
    { nowMs }
  );

  assert.deepEqual(
    ranked.map((t) => t.id),
    ['vip-1', 'free-1', 'free-2']
  );
});

test('Sistema de confiança interno classifica anunciantes corretamente', () => {
  const users = [
    makeUser({ id: 'u-good', cadastro_conferido: true }),
    makeUser({ id: 'u-new', cadastro_conferido: false }),
    makeUser({ id: 'u-bad', cadastro_conferido: true, ativo: false }),
  ];
  const trucks = [
    makeTruck({ id: 't1', user_id: 'u-good', status_publicacao: 'aprovado' }),
    makeTruck({ id: 't2', user_id: 'u-good', status_publicacao: 'aprovado' }),
  ];
  const reports: ListingReportItem[] = [
    {
      id: 'rep-1',
      listing_id: 't99',
      listing_titulo: 'X',
      listing_owner_id: 'u-bad',
      motivo: 'suspeita_golpe',
      status: 'resolvida',
      reporter_hash: 'hash-test-1',
      created_at: '2026-06-01T12:00:00.000Z',
    },
  ];
  const profiles = computeSellerTrustProfiles({
    users,
    trucks,
    reports,
    spamEvents: [],
  });
  const byId = new Map(profiles.map((p) => [p.userId, p]));
  assert.equal(byId.get('u-good')?.tier, 'confiavel');
  assert.equal(byId.get('u-new')?.tier, 'necessita_validacao');
  assert.equal(byId.get('u-bad')?.tier, 'com_restricoes');
});

test('Questionário aceita intermediário autorizado e rejeita intermediário sem autorização', () => {
  const validIntermediary = validateVerificationQuestionnaire({
    perfil: 'intermediario',
    documento: '52998224725',
    whatsapp: '41999887766',
    cidade: 'Curitiba',
    estado: 'PR',
    tipo_veiculo: 'Cavalo mecânico',
    autorizacao_anunciar: true,
    origem_fotos: 'autorizadas_proprietario',
    confirma_procedencia: true,
  });
  assert.equal(validIntermediary.ok, true);

  const unauthorizedIntermediary = validateVerificationQuestionnaire({
    perfil: 'intermediario',
    documento: '52998224725',
    whatsapp: '41999887766',
    cidade: 'Curitiba',
    estado: 'PR',
    tipo_veiculo: 'Cavalo mecânico',
    autorizacao_anunciar: false,
    origem_fotos: 'fotos_proprias',
    confirma_procedencia: true,
  });
  assert.equal(unauthorizedIntermediary.ok, false);
});

test('Proteção anti-spam detecta excesso de URLs e controle de acesso de rota bloqueia não-admin', () => {
  const spamCheck = checkListingSpamPayload({
    titulo: 'Caminhão barato',
    descricao: 'Acesse https://a.com https://b.com https://c.com agora mesmo!',
  });
  assert.equal(spamCheck.isSpam, true);

  const visitorRoute = checkRouteAccess('/admin/inteligencia', null, 'comprador');
  assert.equal(visitorRoute.allowed, false);

  const sellerRoute = checkRouteAccess('/admin/inteligencia', makeUser(), 'vendedor');
  assert.equal(sellerRoute.allowed, false);

  const adminRoute = checkRouteAccess(
    '/admin/inteligencia',
    makeUser({ role: 'admin' }),
    'admin'
  );
  assert.equal(adminRoute.allowed, true);
});

test('Rotas HTTP da Central de Inteligência validam RBAC, isolamento de dono, manutenção 7d idempotente e moderação', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-intel-'));
  try {
    const nowMs = Date.parse('2026-06-25T12:00:00.000Z');
    const oldPublishedIso = new Date(nowMs - SEVEN_DAYS_MS - 3600_000).toISOString();
    const staleDateIso = new Date(nowMs - 25 * 24 * 60 * 60 * 1000).toISOString();

    let catalog: TruckItem[] = [
      makeTruck({
        id: 'trk-owner-1',
        user_id: 'seller-1',
        published_at: oldPublishedIso,
        republished_at: oldPublishedIso,
        updated_at: staleDateIso,
        created_at: staleDateIso,
      }),
      makeTruck({
        id: 'trk-owner-2',
        user_id: 'seller-2',
        status_publicacao: 'pendente',
      }),
      makeTruck({
        id: 'trk-sold',
        user_id: 'seller-1',
        vendido: true,
        published_at: oldPublishedIso,
        updated_at: oldPublishedIso,
      }),
    ];

    const users: UserProfile[] = [
      makeUser({ id: 'seller-1', email: 's1@example.com' }),
      makeUser({ id: 'seller-2', email: 's2@example.com', cadastro_conferido: false }),
    ];
    const auditLogs: ServerAuditEntry[] = [];

    const intelStore = new IntelligenceCenterStore(tmpDir);
    const notifStore = new PlatformNotificationsStore(tmpDir);

    const app = express();
    app.use(express.json());

    const verifyAuth = (req: express.Request) => {
      const uid = req.header('x-test-uid');
      const role = req.header('x-test-role');
      if (!uid || !role) return null;
      return { uid, role, email: `${uid}@example.com` };
    };

    registerIntelligenceCenterRoutes(app, {
      store: intelStore,
      verifyAuth,
      requireAdmin: (req, res, next) => {
        const auth = verifyAuth(req);
        if (!auth) return res.status(401).json({ ok: false, error: 'Auth required' });
        if (auth.role !== 'admin') return res.status(403).json({ ok: false, error: 'Admin required' });
        next();
      },
      getCatalog: async () => catalog,
      getAllUsers: async () => users,
      getReports: async () => [],
      getAuditLogs: async () => auditLogs,
      getUserPlanSummary: async (uid) => ({
        planId: uid === 'seller-1' ? 'plano-destaque' : 'plano-gratis',
        planName: uid === 'seller-1' ? 'Destaque VIP Ouro' : 'Grátis',
        listingLimit: uid === 'seller-1' ? 5 : 1,
        autoDestaque: uid === 'seller-1',
      }),
      saveUpdatedTrucks: async (updates) => {
        const byId = new Map(updates.map((u) => [u.id, u]));
        catalog = catalog.map((t) => byId.get(t.id) || t);
      },
      onAdminModerationAction: async ({ listingId, action, motivo }) => {
        const target = catalog.find((t) => t.id === listingId);
        if (!target) return { ok: false, status: 404, error: 'Not found' };
        if (action === 'remover') {
          catalog = catalog.filter((t) => t.id !== listingId);
          return { ok: true };
        }
        const next: TruckItem = { ...target };
        if (action === 'aprovar') next.status_publicacao = 'aprovado';
        if (action === 'suspender') {
          next.suspenso = true;
          next.suspenso_motivo = motivo || 'Suspenso';
        }
        if (action === 'destacar') next.destaque = true;
        catalog = catalog.map((t) => (t.id === listingId ? next : t));
        return { ok: true, truck: next };
      },
      notificationsStore: notifStore,
      appendAuditLog: async (entry) => {
        auditLogs.unshift({
          id: `aud-${auditLogs.length + 1}`,
          created_at: new Date().toISOString(),
          source: 'server',
          ...entry,
        });
      },
    });

    const srv = createServer(app);
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const port = (srv.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Visitante não logado é bloqueado com 401
      const anonMy = await fetch(`${base}/api/intelligence/my`);
      assert.equal(anonMy.status, 401);
      const anonAdmin = await fetch(`${base}/api/admin/intelligence/overview`);
      assert.equal(anonAdmin.status, 401);

      // 2. Anunciante comum não acessa rotas admin (403)
      const sellerAdminAttempt = await fetch(`${base}/api/admin/intelligence/overview`, {
        headers: { 'x-test-uid': 'seller-1', 'x-test-role': 'vendedor' },
      });
      assert.equal(sellerAdminAttempt.status, 403);

      // 3. Anunciante comum vê somente os próprios anúncios em /api/intelligence/my
      const myRes = await fetch(`${base}/api/intelligence/my`, {
        headers: { 'x-test-uid': 'seller-1', 'x-test-role': 'vendedor' },
      });
      assert.equal(myRes.status, 200);
      const myBody = (await myRes.json()) as {
        ok: boolean;
        items: Record<string, unknown>;
      };
      assert.equal(myBody.ok, true);
      assert.ok(myBody.items['trk-owner-1']);
      assert.equal(myBody.items['trk-owner-2'], undefined);

      // 4. Isolamento entre donos: seller-1 não pode confirmar disponibilidade de trk-owner-2 (403)
      const crossConfirm = await fetch(
        `${base}/api/intelligence/listings/trk-owner-2/confirm-availability`,
        {
          method: 'POST',
          headers: { 'x-test-uid': 'seller-1', 'x-test-role': 'vendedor' },
        }
      );
      assert.equal(crossConfirm.status, 403);

      // 5. Rotina automática de 7 dias + monitoramento (via runScheduledMaintenance idempotente)
      const maint1 = await intelStore.runScheduledMaintenance({
        source: 'scheduled',
        getCatalog: async () => catalog,
        getReports: async () => [],
        saveUpdatedTrucks: async (updates) => {
          const byId = new Map(updates.map((u) => [u.id, u]));
          catalog = catalog.map((t) => byId.get(t.id) || t);
        },
        notificationsStore: notifStore,
        nowMs,
      });
      assert.equal(maint1.renewedCount, 1);
      assert.equal(catalog.find((t) => t.id === 'trk-sold')?.republish_count, undefined);
      assert.equal(catalog.find((t) => t.id === 'trk-owner-1')?.republish_count, 1);

      // Segunda execução imediata é idempotente (0 novas renovações nem duplicações)
      const maint2 = await intelStore.runScheduledMaintenance({
        source: 'scheduled',
        getCatalog: async () => catalog,
        getReports: async () => [],
        saveUpdatedTrucks: async (updates) => {
          const byId = new Map(updates.map((u) => [u.id, u]));
          catalog = catalog.map((t) => byId.get(t.id) || t);
        },
        notificationsStore: notifStore,
        nowMs,
      });
      assert.equal(maint2.renewedCount, 0);

      // 6. Dono confirma disponibilidade e restaura prioridade normal
      const confirmOk = await fetch(
        `${base}/api/intelligence/listings/trk-owner-1/confirm-availability`,
        {
          method: 'POST',
          headers: { 'x-test-uid': 'seller-1', 'x-test-role': 'vendedor' },
        }
      );
      assert.equal(confirmOk.status, 200);
      assert.equal(catalog.find((t) => t.id === 'trk-owner-1')?.prioridade_reduzida, false);

      // 7. Admin consegue abrir overview e executar ação unificada
      const adminOverview = await fetch(`${base}/api/admin/intelligence/overview`, {
        headers: { 'x-test-uid': 'admin-1', 'x-test-role': 'admin' },
      });
      assert.equal(adminOverview.status, 200);

      const approveRes = await fetch(
        `${base}/api/admin/intelligence/listings/trk-owner-2/action`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-uid': 'admin-1',
            'x-test-role': 'admin',
          },
          body: JSON.stringify({ action: 'aprovar' }),
        }
      );
      assert.equal(approveRes.status, 200);
      assert.equal(catalog.find((t) => t.id === 'trk-owner-2')?.status_publicacao, 'aprovado');
    } finally {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
