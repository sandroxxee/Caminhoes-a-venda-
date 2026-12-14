import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  applySevenDayAutoRepublish,
  detectDuplicateListing,
  evaluateListingAutoQuality,
  getNextRepublishInfo,
  isUnrealisticPriceBelowFipe,
  SEVEN_DAYS_MS,
  sortPublicCatalogTrucks,
} from './listingQualityAndDuplicate';
import {
  detectAndValidateDocument,
  isValidCnpj,
  isValidCpf,
  validateVerificationQuestionnaire,
} from './accountVerification';
import {
  AdminPersistenceStore,
  registerAdminPersistenceRoutes,
} from './adminPersistenceHandler';
import {
  AUTO_PAUSE_DISTINCT_REPORTS_THRESHOLD,
  ListingReportsStore,
  registerListingReportsRoutes,
} from './listingReportsHandler';
import { ActiveSessionRegistry } from './authSessions';
import { INITIAL_USERS } from '../data/mockData';
import type { TruckItem, UserProfile, UserRole } from '../types';

function makeTruck(overrides: Partial<TruckItem> = {}): TruckItem {
  const nowIso = new Date('2026-05-01T12:00:00.000Z').toISOString();
  return {
    id: 'trk-base-1',
    user_id: 'user-vendedor-1',
    titulo: 'Scania R450 Highline 6x2 Cavalo Mecânico 2022',
    marca: 'Scania',
    modelo: 'R450 Highline',
    ano_fabricacao: 2022,
    ano_modelo: 2022,
    preco: 650000,
    preco_fipe: 710000,
    quilometragem: 245000,
    cidade: 'Curitiba',
    estado: 'PR',
    perfil: 'caminhoes',
    carroceria: 'Cavalo Mecânico',
    tracao: '6x2',
    cambio: 'Automatizado',
    combustivel: 'Diesel S10',
    descricao:
      'Caminhão único dono, revisado em concessionária Scania, pneus dianteiros novos, cabine leito teto alto, pronto para trabalhar.',
    whatsapp: '5541999887766',
    destaque: false,
    verificado: false,
    abaixo_fipe: false,
    status: 'Aprovado',
    status_publicacao: 'aprovado',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    views: 120,
    visualizacoes: 120,
    cliques_whatsapp: 14,
    created_at: nowIso,
    updated_at: nowIso,
    published_at: nowIso,
    imagens: [
      { id: 'img-1', image_url: 'https://cdn.example.com/truck-a-1.jpg', principal: true, ordem: 1 },
      { id: 'img-2', image_url: 'https://cdn.example.com/truck-a-2.jpg', principal: false, ordem: 2 },
      { id: 'img-3', image_url: 'https://cdn.example.com/truck-a-3.jpg', principal: false, ordem: 3 },
    ],
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1) Detecção de duplicidade
// ---------------------------------------------------------------------------
test('detectDuplicateListing blocks same-owner duplicate by photo, vehicle core or text similarity', () => {
  const existing = makeTruck();

  // Same owner + identical primary photo
  const samePhoto = detectDuplicateListing(
    makeTruck({
      id: 'trk-new-1',
      titulo: 'Outro título qualquer Scania R450',
      preco: 720000,
      cidade: 'São Paulo',
      estado: 'SP',
      imagens: [
        { id: 'i1', image_url: 'https://cdn.example.com/truck-a-1.jpg?w=800', principal: true, ordem: 1 },
      ],
    }),
    [existing]
  );
  assert.equal(samePhoto.isDuplicate, true);
  assert.equal(samePhoto.sameOwner, true);
  assert.equal(samePhoto.shouldBlock, true);
  assert.equal(samePhoto.matchedListingId, existing.id);

  // Same owner + same brand/model/year/city + close price (within 5%)
  const sameCore = detectDuplicateListing(
    makeTruck({
      id: 'trk-new-2',
      preco: 660000,
      imagens: [
        { id: 'i2', image_url: 'https://cdn.example.com/truck-different-photo.jpg', principal: true, ordem: 1 },
      ],
    }),
    [existing]
  );
  assert.equal(sameCore.isDuplicate, true);
  assert.equal(sameCore.sameOwner, true);
  assert.equal(sameCore.shouldBlock, true);
  assert.equal(sameCore.matchedListingId, existing.id);

  // Different vehicle from same owner should NOT be blocked
  const distinctTruck = detectDuplicateListing(
    makeTruck({
      id: 'trk-new-3',
      titulo: 'Volvo FH 540 Globetrotter 6x4 2023',
      marca: 'Volvo',
      modelo: 'FH 540',
      ano_fabricacao: 2023,
      preco: 840000,
      descricao:
        'Volvo FH 540 6x4 traçado com pacote segurança, suspensão pneumática, histórico de manutenção em dia e documentação liberada.',
      imagens: [
        { id: 'i3', image_url: 'https://cdn.example.com/volvo-fh540.jpg', principal: true, ordem: 1 },
      ],
    }),
    [existing]
  );
  assert.equal(distinctTruck.isDuplicate, false);
  assert.equal(distinctTruck.shouldBlock, false);
});

test('detectDuplicateListing flags cross-owner duplicate without blocking publication', () => {
  const existing = makeTruck({ user_id: 'user-vendedor-1' });
  const crossOwner = detectDuplicateListing(
    makeTruck({
      id: 'trk-other-owner',
      user_id: 'user-revenda-1',
      imagens: [
        { id: 'i1', image_url: 'https://cdn.example.com/truck-a-1.jpg', principal: true, ordem: 1 },
      ],
    }),
    [existing]
  );
  assert.equal(crossOwner.isDuplicate, true);
  assert.equal(crossOwner.sameOwner, false);
  assert.equal(crossOwner.shouldBlock, false);
  assert.equal(crossOwner.matchedListingId, existing.id);
});

// ---------------------------------------------------------------------------
// 2) Reprovação automática por qualidade de fotos/detalhes + alerta FIPE > 40%
// ---------------------------------------------------------------------------
test('evaluateListingAutoQuality rejects poor photos or incomplete details and passes complete listings', () => {
  const good = evaluateListingAutoQuality(makeTruck());
  assert.equal(good.approvedForReview, true);
  assert.equal(good.reasons.length, 0);
  assert.equal(good.alertaPrecoIrreal, false);

  const bad = evaluateListingAutoQuality({
    titulo: 'caminhao',
    marca: 'Scania',
    modelo: 'R450',
    ano_fabricacao: 1940,
    preco: 100,
    quilometragem: -50,
    cidade: '',
    estado: 'XX',
    whatsapp: '123',
    descricao: 'caminhao',
    imagens: [{ image_url: 'https://cdn.example.com/only-one.jpg', principal: true }],
    cover_quality_level: 'critica',
    cover_quality_score: 25,
  });
  assert.equal(bad.approvedForReview, false);
  assert.ok(bad.reasons.length >= 5, `Expected multiple quality failures, got: ${bad.reasons.join(' | ')}`);
  assert.ok(bad.reasons.some((r) => r.includes('3 fotos')));
  assert.ok(bad.reasons.some((r) => r.toLowerCase().includes('foto principal')));
});

test('isUnrealisticPriceBelowFipe flags >40% discount below FIPE and ignores normal deals', () => {
  assert.equal(isUnrealisticPriceBelowFipe(300000, 700000), true); // ~57% abaixo
  assert.equal(isUnrealisticPriceBelowFipe(550000, 700000), false); // ~21% abaixo
  assert.equal(isUnrealisticPriceBelowFipe(420000, 700000), false); // exatos 40% (não > 40%)
  assert.equal(isUnrealisticPriceBelowFipe(410000, 700000), true); // ~41.4% abaixo
});

// ---------------------------------------------------------------------------
// 3) Reanúncio automático de 7 dias + ordenação pública (destaque + topo)
// ---------------------------------------------------------------------------
test('applySevenDayAutoRepublish bumps eligible approved listings >= 7 days old and skips others', () => {
  const nowMs = Date.parse('2026-05-20T12:00:00.000Z');
  const eightDaysAgo = new Date(nowMs - (SEVEN_DAYS_MS + 24 * 60 * 60 * 1000)).toISOString();
  const threeDaysAgo = new Date(nowMs - 3 * 24 * 60 * 60 * 1000).toISOString();

  const eligibleOld = makeTruck({
    id: 'trk-old-approved',
    created_at: eightDaysAgo,
    published_at: eightDaysAgo,
    republish_count: 1,
  });
  const recentApproved = makeTruck({
    id: 'trk-recent',
    created_at: threeDaysAgo,
    published_at: threeDaysAgo,
  });
  const soldOld = makeTruck({
    id: 'trk-sold',
    vendido: true,
    created_at: eightDaysAgo,
    published_at: eightDaysAgo,
  });
  const pausedOld = makeTruck({
    id: 'trk-paused',
    pausado_denuncias: true,
    created_at: eightDaysAgo,
    published_at: eightDaysAgo,
  });

  const { updatedTrucks, republishedIds } = applySevenDayAutoRepublish(
    [eligibleOld, recentApproved, soldOld, pausedOld],
    nowMs
  );

  assert.deepEqual(republishedIds, ['trk-old-approved']);
  const bumped = updatedTrucks.find((t) => t.id === 'trk-old-approved')!;
  assert.equal(bumped.republished_at, new Date(nowMs).toISOString());
  assert.equal(bumped.republish_count, 2);

  // Next republish info for recently bumped truck should be 7 days remaining
  const cycle = getNextRepublishInfo(bumped, nowMs);
  assert.equal(cycle.eligible, true);
  assert.equal(cycle.daysUntilNextBump, 7);
  assert.equal(cycle.republishCount, 2);

  // Public catalog sorting: destaque first, then latest republished/published timestamp
  const featuredOlder = makeTruck({
    id: 'trk-featured',
    destaque: true,
    created_at: threeDaysAgo,
    published_at: threeDaysAgo,
  });
  const sorted = sortPublicCatalogTrucks([recentApproved, bumped, featuredOlder]);
  assert.deepEqual(
    sorted.map((t) => t.id),
    ['trk-featured', 'trk-old-approved', 'trk-recent']
  );
});

// ---------------------------------------------------------------------------
// 4) Destaque automático por plano/admin + Questionário de Cadastro Conferido
// ---------------------------------------------------------------------------
test('CPF/CNPJ real digit validation and verification questionnaire validation', () => {
  assert.equal(isValidCpf('52998224725'), true);
  assert.equal(isValidCpf('52998224726'), false);
  assert.equal(isValidCpf('11111111111'), false);

  assert.equal(isValidCnpj('11222333000181'), true);
  assert.equal(isValidCnpj('11222333000182'), false);
  assert.equal(isValidCnpj('00000000000000'), false);

  const doc = detectAndValidateDocument('529.982.247-25');
  assert.equal(doc.valid, true);
  assert.equal(doc.tipo, 'CPF');
  assert.ok(doc.masked && !doc.masked.includes('52998224725'));

  const okQ = validateVerificationQuestionnaire({
    perfil: 'particular',
    documento: '529.982.247-25',
    whatsapp: '(41) 99988-7766',
    cidade: 'Curitiba',
    estado: 'PR',
    confirma_procedencia: true,
  });
  assert.equal(okQ.ok, true);

  const badQ = validateVerificationQuestionnaire({
    perfil: 'revenda',
    documento: '11.222.333/0001-81',
    whatsapp: '(41) 99988-7766',
    cidade: 'Curitiba',
    estado: 'PR',
    empresa_nome: '',
    confirma_procedencia: false,
  });
  assert.equal(badQ.ok, false);
});

test('Auto-destaque by plan/admin and account verification API persist securely without exposing raw CPF/CNPJ', async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-trust-admin-'));
  const store = new AdminPersistenceStore(dataDir);
  await store.ensureLoaded();

  const memUsers = new Map<string, UserProfile>(INITIAL_USERS.map((u) => [u.id, { ...u }]));
  const planChangeCalls: Array<{ userId: string; shouldFeature: boolean }> = [];
  const verifyChangeCalls: Array<{ userId: string; verified: boolean }> = [];

  let currentAuth: { uid: string; role: UserRole; email?: string } | null = null;
  const app = express();
  app.use(express.json());
  const verifyAuth = () => currentAuth;
  const requireAdmin: express.RequestHandler = (_req, res, next) => {
    if (!currentAuth) {
      res.status(401).json({ ok: false, error: 'Não autenticado.' });
      return;
    }
    if (currentAuth.role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Acesso restrito.' });
      return;
    }
    next();
  };

  registerAdminPersistenceRoutes(app, {
    store,
    requireAdmin,
    verifyAuth,
    activeServerSessions: new ActiveSessionRegistry(),
    listServerProfiles: () => Array.from(memUsers.values()),
    applyProfileMutationInMemory: (userId, patch) => {
      const existing = memUsers.get(userId);
      if (!existing) return null;
      const updated = { ...existing, ...patch, updated_at: new Date().toISOString() };
      memUsers.set(userId, updated);
      return updated;
    },
    onUserPlanChanged: async (userId, shouldFeature) => {
      planChangeCalls.push({ userId, shouldFeature });
    },
    onUserVerificationChanged: async (userId, verified) => {
      verifyChangeCalls.push({ userId, verified });
    },
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Admin always gets auto-destaque
    assert.equal(await store.shouldAutoFeatureForUser('user-admin-1', 'admin'), true);
    // Regular user on default free plan does NOT get auto-destaque
    assert.equal(await store.shouldAutoFeatureForUser('user-vendedor-1', 'vendedor'), false);

    // Admin upgrades seller to plano-destaque -> triggers auto-destaque sync
    currentAuth = { uid: 'user-admin-1', role: 'admin', email: 'admin@test.local' };
    const futureExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const upgradeRes = await fetch(`${baseUrl}/api/admin/users/user-vendedor-1/plan`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plano_id: 'plano-destaque',
        plano_status: 'ativo',
        plano_expira_em: futureExpiry,
      }),
    });
    assert.equal(upgradeRes.status, 200);
    assert.equal(await store.shouldAutoFeatureForUser('user-vendedor-1', 'vendedor'), true);
    assert.deepEqual(planChangeCalls.at(-1), { userId: 'user-vendedor-1', shouldFeature: true });

    // Expired plan turns auto-destaque back off
    const pastExpiry = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await store.setUserPlan('user-vendedor-1', {
      plano_id: 'plano-destaque',
      plano_status: 'ativo',
      plano_expira_em: pastExpiry,
    });
    assert.equal(await store.shouldAutoFeatureForUser('user-vendedor-1', 'vendedor'), false);

    // Seller completes post-signup verification questionnaire
    currentAuth = { uid: 'user-vendedor-1', role: 'vendedor', email: 'seller@test.local' };
    const verifyRes = await fetch(`${baseUrl}/api/account/verify-profile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        perfil: 'particular',
        documento: '529.982.247-25',
        whatsapp: '41999887766',
        cidade: 'Curitiba',
        estado: 'PR',
        confirma_procedencia: true,
      }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyBodyText = await verifyRes.text();
    assert.ok(!verifyBodyText.includes('52998224725'), 'Raw CPF must never be exposed in API response');
    assert.ok(!verifyBodyText.includes('529.982.247-25'), 'Formatted CPF must never be exposed in API response');
    const verifyJson = JSON.parse(verifyBodyText);
    assert.equal(verifyJson.ok, true);
    assert.equal(verifyJson.verification.cadastro_conferido, true);
    assert.deepEqual(verifyChangeCalls.at(-1), { userId: 'user-vendedor-1', verified: true });

    // Admin revokes verification via admin endpoint (non-admin rejected with 403)
    const forbiddenRevoke = await fetch(`${baseUrl}/api/admin/users/user-vendedor-1/verification`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cadastro_conferido: false }),
    });
    assert.equal(forbiddenRevoke.status, 403);

    currentAuth = { uid: 'user-admin-1', role: 'admin', email: 'admin@test.local' };
    const revokeRes = await fetch(`${baseUrl}/api/admin/users/user-vendedor-1/verification`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cadastro_conferido: false }),
    });
    assert.equal(revokeRes.status, 200);
    assert.deepEqual(verifyChangeCalls.at(-1), { userId: 'user-vendedor-1', verified: false });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 5) Denúncias de anúncio + pausa automática com 3 origens distintas + fila admin
// ---------------------------------------------------------------------------
test('Listing reports deduplicate per reporter, auto-pause at 3 distinct reports, and restrict admin moderation', async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-reports-test-'));
  const reportsStore = new ListingReportsStore(dataDir);
  await reportsStore.ensureLoaded();

  const targetTruck = makeTruck({ id: 'trk-reported-1', user_id: 'user-vendedor-1' });
  const autoPausedCalls: Array<{ listingId: string; count: number }> = [];
  const adminActionCalls: Array<{ listingId: string; action: string }> = [];
  const auditEntries: Array<{ acao: string; recurso: string }> = [];

  let currentAuth: { uid: string; role: string; email?: string } | null = null;
  const app = express();
  app.use(express.json());
  const verifyAuth = () => currentAuth;
  const requireAdmin: express.RequestHandler = (_req, res, next) => {
    if (!currentAuth) {
      res.status(401).json({ ok: false, error: 'Não autenticado.' });
      return;
    }
    if (currentAuth.role !== 'admin') {
      res.status(403).json({ ok: false, error: 'Restrito a admin.' });
      return;
    }
    next();
  };

  registerListingReportsRoutes(app, {
    store: reportsStore,
    sessionSalt: 'test-salt-123',
    requireAdmin,
    verifyAuth,
    getCatalog: async () => [targetTruck],
    onAutoPauseListing: async (listingId, distinctCount) => {
      autoPausedCalls.push({ listingId, count: distinctCount });
    },
    onAdminListingAction: async (listingId, action) => {
      adminActionCalls.push({ listingId, action });
    },
    appendAuditLog: async (entry) => {
      auditEntries.push({ acao: entry.acao, recurso: entry.recurso });
    },
  });

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Owner cannot report own listing
    currentAuth = { uid: 'user-vendedor-1', role: 'vendedor' };
    const selfReport = await fetch(`${baseUrl}/api/listings/${targetTruck.id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: 'suspeita_golpe' }),
    });
    assert.equal(selfReport.status, 400);

    // Report #1 from buyer-1
    currentAuth = { uid: 'buyer-1', role: 'comprador' };
    const r1 = await fetch(`${baseUrl}/api/listings/${targetTruck.id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: 'suspeita_golpe', observacao: 'Preço muito abaixo do mercado.' }),
    });
    assert.equal(r1.status, 201);
    const r1Json = await r1.json();
    assert.equal(r1Json.autoPaused, false);

    // Duplicate report from same buyer-1 blocked with 409
    const r1Dup = await fetch(`${baseUrl}/api/listings/${targetTruck.id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: 'veiculo_vendido' }),
    });
    assert.equal(r1Dup.status, 409);

    // Report #2 from buyer-2
    currentAuth = { uid: 'buyer-2', role: 'comprador' };
    const r2 = await fetch(`${baseUrl}/api/listings/${targetTruck.id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: 'veiculo_vendido' }),
    });
    assert.equal(r2.status, 201);
    assert.equal(autoPausedCalls.length, 0);

    // Report #3 from buyer-3 triggers auto-pause!
    currentAuth = { uid: 'buyer-3', role: 'comprador' };
    const r3 = await fetch(`${baseUrl}/api/listings/${targetTruck.id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: 'fotos_falsas' }),
    });
    assert.equal(r3.status, 201);
    const r3Json = await r3.json();
    assert.equal(r3Json.autoPaused, true);
    assert.equal(autoPausedCalls.length, 1);
    assert.equal(autoPausedCalls[0].count, AUTO_PAUSE_DISTINCT_REPORTS_THRESHOLD);

    // Non-admin cannot view or resolve reports
    const unauthAdminList = await fetch(`${baseUrl}/api/admin/reports`);
    assert.equal(unauthAdminList.status, 403);

    // Admin fetches report queue and pauses/resolves
    currentAuth = { uid: 'user-admin-1', role: 'admin', email: 'admin@test.local' };
    const adminList = await fetch(`${baseUrl}/api/admin/reports`);
    assert.equal(adminList.status, 200);
    const listJson = await adminList.json();
    assert.equal(listJson.openCount, 3);
    assert.equal(listJson.openByListing[targetTruck.id], 3);

    const firstReportId = listJson.reports[0].id;
    const patchRes = await fetch(`${baseUrl}/api/admin/reports/${firstReportId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'resolvida',
        listing_action: 'reprovar',
        admin_nota: 'Fotos não correspondem ao veículo.',
      }),
    });
    assert.equal(patchRes.status, 200);
    assert.deepEqual(adminActionCalls, [{ listingId: targetTruck.id, action: 'reprovar' }]);
    assert.ok(auditEntries.some((e) => e.acao === 'PAUSA_AUTOMATICA_DENUNCIAS'));
    assert.ok(auditEntries.some((e) => e.acao === 'MODERACAO_DENUNCIA'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});
