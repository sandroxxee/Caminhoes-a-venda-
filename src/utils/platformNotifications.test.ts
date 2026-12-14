import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { TruckItem, UserAlertPreferences, UserProfile } from '../types';
import {
  buildRepasseEmailContent,
  escapeEmailHtml,
  isEligibleForRepasseEmailAlert,
  matchTruckAgainstUserInterest,
  resolveRepasseEmailRecipients,
} from './platformNotifications';
import {
  ADMIN_BROADCAST_RECIPIENT,
  PlatformNotificationsStore,
  registerPlatformNotificationRoutes,
  type EmailSendResult,
} from './platformNotificationsHandler';

function makeTruck(overrides: Partial<TruckItem> = {}): TruckItem {
  return {
    id: 'truck-scania-r450',
    user_id: 'seller-1',
    titulo: 'Scania R450 Highline 6x2 2021',
    perfil: 'caminhoes',
    marca: 'Scania',
    modelo: 'R450 Highline',
    ano_fabricacao: 2021,
    ano_modelo: 2021,
    preco: 520000,
    preco_fipe: 610000,
    abaixo_fipe: true,
    repasse: true,
    quilometragem: 340000,
    cor: 'Branco',
    combustivel: 'Diesel',
    cambio: 'Automático',
    carroceria: 'Cavalo mecânico',
    tracao: '6x2',
    cidade: 'Curitiba',
    estado: 'PR',
    descricao: 'Caminhão revisado com histórico completo na concessionária, pneus novos e documento em dia.',
    whatsapp: '41999998888',
    telefone: '41999998888',
    destaque: false,
    verificado: false,
    status: 'disponivel',
    status_negociacao: 'disponivel',
    vendido: false,
    reservado: false,
    status_publicacao: 'aprovado',
    views: 0,
    visualizacoes: 0,
    cliques_whatsapp: 0,
    created_at: '2026-03-01T10:00:00.000Z',
    updated_at: '2026-03-01T10:00:00.000Z',
    imagens: [
      { id: 'img-1', image_url: 'https://cdn.example.com/1.jpg', principal: true, ordem: 1 },
      { id: 'img-2', image_url: 'https://cdn.example.com/2.jpg', principal: false, ordem: 2 },
      { id: 'img-3', image_url: 'https://cdn.example.com/3.jpg', principal: false, ordem: 3 },
    ],
    ...overrides,
  };
}

function makeUser(overrides: Partial<UserProfile> & Pick<UserProfile, 'id' | 'email' | 'role'>): UserProfile {
  return {
    nome: 'Usuário Teste',
    telefone: '41999990000',
    ativo: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('matchTruckAgainstUserInterest matches explicit models and saved searches while skipping owner', () => {
  const truck = makeTruck();

  // Never notify the owner of their own listing
  const ownerPrefs: UserAlertPreferences = {
    user_id: 'seller-1',
    push_enabled: true,
    receber_email_repasse: false,
    modelos_interesse: ['Scania R450'],
    saved_searches: [],
    updated_at: '2026-03-01T00:00:00.000Z',
  };
  assert.equal(matchTruckAgainstUserInterest(truck, ownerPrefs).matched, false);

  // Matches explicit model keyword
  const buyerModelPrefs: UserAlertPreferences = {
    user_id: 'buyer-1',
    push_enabled: true,
    receber_email_repasse: false,
    modelos_interesse: ['Volvo FH 540', 'Scania R450'],
    saved_searches: [],
    updated_at: '2026-03-01T00:00:00.000Z',
  };
  const modelMatch = matchTruckAgainstUserInterest(truck, buyerModelPrefs);
  assert.equal(modelMatch.matched, true);
  assert.equal(modelMatch.matchedReason, 'Scania R450');

  // Matches saved search with multiple filters (marca + estado + maxPrice + abaixoFipeOnly)
  const buyerSearchPrefs: UserAlertPreferences = {
    user_id: 'buyer-2',
    push_enabled: true,
    receber_email_repasse: false,
    modelos_interesse: [],
    saved_searches: [
      {
        marca: 'Scania',
        estado: 'PR',
        maxPrice: 550000,
        minYear: 2020,
        abaixoFipeOnly: true,
      },
    ],
    updated_at: '2026-03-01T00:00:00.000Z',
  };
  const searchMatch = matchTruckAgainstUserInterest(truck, buyerSearchPrefs);
  assert.equal(searchMatch.matched, true);
  assert.ok(searchMatch.matchedReason?.includes('Scania'));

  // Does not match when maxPrice or estado fails
  const nonMatchingPrefs: UserAlertPreferences = {
    user_id: 'buyer-3',
    push_enabled: true,
    receber_email_repasse: false,
    modelos_interesse: ['Mercedes Actros'],
    saved_searches: [{ marca: 'Scania', maxPrice: 400000 }],
    updated_at: '2026-03-01T00:00:00.000Z',
  };
  assert.equal(matchTruckAgainstUserInterest(truck, nonMatchingPrefs).matched, false);
});

test('isEligibleForRepasseEmailAlert requires authoritative preco < preco_fipe and repasse flag', () => {
  assert.equal(isEligibleForRepasseEmailAlert(makeTruck({ repasse: true, preco: 520000, preco_fipe: 610000 })), true);
  assert.equal(isEligibleForRepasseEmailAlert(makeTruck({ repasse: false, preco: 520000, preco_fipe: 610000 })), false);
  // Forged abaixo_fipe without actual price below FIPE must fail
  assert.equal(isEligibleForRepasseEmailAlert(makeTruck({ repasse: true, preco: 620000, preco_fipe: 610000, abaixo_fipe: true })), false);
  assert.equal(isEligibleForRepasseEmailAlert(makeTruck({ repasse: true, preco: 520000, preco_fipe: undefined })), false);
  assert.equal(isEligibleForRepasseEmailAlert(makeTruck({ repasse: true, vendido: true })), false);
  assert.equal(isEligibleForRepasseEmailAlert(makeTruck({ repasse: true, status_publicacao: 'reprovado' })), false);
});

test('resolveRepasseEmailRecipients includes active revendas by default, respects opt-out, includes opt-ins, deduplicates and skips owner', () => {
  const users: UserProfile[] = [
    makeUser({ id: 'seller-1', email: 'dono@revenda.com', role: 'revenda' }),
    makeUser({ id: 'rev-1', email: 'lojista1@revenda.com', role: 'revenda', empresa_nome: 'Sul Caminhões' }),
    makeUser({ id: 'rev-2-optout', email: 'lojista2@revenda.com', role: 'revenda' }),
    makeUser({ id: 'rev-3-dup', email: 'LOJISTA1@REVENDA.COM', role: 'revenda' }),
    makeUser({ id: 'rev-4-inactive', email: 'inativo@revenda.com', role: 'revenda', ativo: false }),
    makeUser({ id: 'buyer-optin', email: 'comprador@teste.com', role: 'comprador' }),
    makeUser({ id: 'buyer-default', email: 'semalerta@teste.com', role: 'comprador' }),
  ];

  const prefsMap = new Map<string, UserAlertPreferences>([
    [
      'rev-2-optout',
      {
        user_id: 'rev-2-optout',
        push_enabled: false,
        receber_email_repasse: false,
        modelos_interesse: [],
        updated_at: '2026-03-01T00:00:00.000Z',
      },
    ],
    [
      'buyer-optin',
      {
        user_id: 'buyer-optin',
        push_enabled: true,
        receber_email_repasse: true,
        modelos_interesse: [],
        updated_at: '2026-03-01T00:00:00.000Z',
      },
    ],
  ]);

  const recipients = resolveRepasseEmailRecipients(users, prefsMap, 'seller-1');
  assert.deepEqual(
    recipients.map((r) => r.email),
    ['lojista1@revenda.com', 'comprador@teste.com']
  );
  assert.equal(recipients[0].nome, 'Sul Caminhões');
});

test('buildRepasseEmailContent safely escapes HTML and sanitizes non-http URLs', () => {
  const maliciousTruck = makeTruck({
    titulo: 'Scania <script>alert(1)</script> R450',
    cidade: 'Curitiba "PR"',
  });

  const email = buildRepasseEmailContent(maliciousTruck, 'javascript:alert(1)');
  assert.equal(email.html.includes('<script>'), false);
  assert.ok(email.html.includes(escapeEmailHtml(maliciousTruck.titulo)));
  assert.equal(email.html.includes('javascript:alert'), false);
  assert.ok(email.html.includes('https://caminhoesavenda.com.br'));
});

test('PlatformNotificationsStore.processListingEvent creates admin checklist, buyer push alerts, repasse dispatch once, and owner auto-reject alert', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cav-notif-store-'));
  try {
    const store = new PlatformNotificationsStore(tmpDir);

    const seller = makeUser({ id: 'seller-1', email: 'dono@teste.com', role: 'vendedor', nome: 'João Dono' });
    const revenda = makeUser({ id: 'rev-1', email: 'revenda@teste.com', role: 'revenda', empresa_nome: 'Pátio Pesados' });
    const buyer = makeUser({ id: 'buyer-1', email: 'buyer@teste.com', role: 'comprador', nome: 'Carlos Comprador' });

    await store.setUserPreferences('buyer-1', 'comprador', {
      push_enabled: true,
      receber_email_repasse: false,
      modelos_interesse: ['Scania R450'],
    });

    const emailCalls: Array<{ count: number; subject: string }> = [];
    const mockSender = async (input: {
      recipients: Array<{ email: string; nome: string }>;
      subject: string;
      text: string;
      html: string;
    }): Promise<EmailSendResult> => {
      emailCalls.push({ count: input.recipients.length, subject: input.subject });
      return {
        status: 'prepared_no_provider',
        eligibleCount: input.recipients.length,
        sentCount: 0,
        failedCount: 0,
        provider: 'none',
      };
    };

    const truck = makeTruck();
    const res1 = await store.processListingEvent({
      event: 'created',
      truck,
      ownerName: seller.nome,
      allUsers: [seller, revenda, buyer],
      appOrigin: 'https://caminhoesavenda.com.br',
      sendEmailBatch: mockSender,
    });

    assert.ok(res1.adminAlertId);
    assert.equal(res1.ownerCorrectionNotified, false);
    assert.equal(res1.similarModelMatchesCount, 1);
    assert.equal(res1.repasseEmailResult?.status, 'prepared_no_provider');
    assert.equal(res1.repasseEmailResult?.eligibleCount, 1);
    assert.equal(emailCalls.length, 1);

    // Admin alert has 4-step workflow checklist
    const adminAlerts = await store.listAdminListingAlerts();
    assert.equal(adminAlerts.length, 1);
    assert.equal(adminAlerts[0].recipient_user_id, ADMIN_BROADCAST_RECIPIENT);
    assert.deepEqual(adminAlerts[0].metadata?.checklist, {
      verificar_dados: false,
      revisar_descricao: false,
      criar_artes: false,
      compartilhar_facebook: false,
    });
    assert.equal(adminAlerts[0].metadata?.email_dispatch?.status, 'prepared_no_provider');

    // Buyer received similar-model notification; Revenda received repasse_oportunidade
    const buyerNotifs = await store.listForUser('buyer-1', 'comprador');
    assert.equal(buyerNotifs.length, 1);
    assert.equal(buyerNotifs[0].type, 'modelo_parecido');

    const revendaNotifs = await store.listForUser('rev-1', 'revenda');
    assert.equal(revendaNotifs.length, 1);
    assert.equal(revendaNotifs[0].type, 'repasse_oportunidade');

    // Re-running approval event for the same listing must NOT spam repasse emails or duplicate model-match notifications
    const res2 = await store.processListingEvent({
      event: 'approved',
      truck,
      ownerName: seller.nome,
      allUsers: [seller, revenda, buyer],
      appOrigin: 'https://caminhoesavenda.com.br',
      sendEmailBatch: mockSender,
    });
    assert.equal(res2.similarModelMatchesCount, 0);
    assert.equal(res2.repasseEmailResult, undefined);
    assert.equal(emailCalls.length, 1);

    // Auto-rejected listing immediately notifies the creator
    const rejectedTruck = makeTruck({
      id: 'truck-reprovado-1',
      status_publicacao: 'reprovado',
      motivo_reprovacao: 'Adicione pelo menos 3 fotos nítidas.',
      motivos_reprovacao: ['Adicione pelo menos 3 fotos nítidas.'],
      repasse: false,
    });
    const res3 = await store.processListingEvent({
      event: 'created',
      truck: rejectedTruck,
      ownerName: seller.nome,
      allUsers: [seller, revenda, buyer],
      appOrigin: 'https://caminhoesavenda.com.br',
      sendEmailBatch: mockSender,
    });
    assert.equal(res3.ownerCorrectionNotified, true);
    const sellerNotifs = await store.listForUser('seller-1', 'vendedor');
    assert.equal(sellerNotifs.length, 1);
    assert.equal(sellerNotifs[0].type, 'correcao_anuncio');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('registerPlatformNotificationRoutes enforces auth, ownership isolation, checklist completion and admin notify-owner flow', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cav-notif-routes-'));
  const store = new PlatformNotificationsStore(tmpDir);
  const catalog: TruckItem[] = [makeTruck()];
  const auditLogs: Array<{ acao: string; recurso: string; detalhes: string }> = [];
  const reprovedCalls: Array<{ listingId: string; motivo: string }> = [];

  const app = express();
  app.use(express.json());

  const verifyAuth = (req: express.Request) => {
    const token = req.headers.authorization?.replace('Bearer ', '').trim();
    if (token === 'admin-token') return { uid: 'admin-1', role: 'admin', email: 'admin@site.com' };
    if (token === 'buyer-token') return { uid: 'buyer-1', role: 'comprador', email: 'buyer@site.com' };
    if (token === 'seller-token') return { uid: 'seller-1', role: 'vendedor', email: 'seller@site.com' };
    return null;
  };

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const auth = verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Não autenticado.' });
    if (auth.role !== 'admin') return res.status(403).json({ ok: false, error: 'Apenas admin.' });
    return next();
  };

  registerPlatformNotificationRoutes(app, {
    store,
    verifyAuth,
    requireAdmin,
    getCatalog: async () => catalog,
    onMarkListingNeedsCorrection: async (listingId, motivo) => {
      reprovedCalls.push({ listingId, motivo });
    },
    appendAuditLog: async (entry) => {
      auditLogs.push({ acao: entry.acao, recurso: entry.recurso, detalhes: entry.detalhes });
    },
  });

  const server = app.listen(0);
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated requests rejected with 401
    const unauthFeed = await fetch(`${baseUrl}/api/notifications/my`);
    assert.equal(unauthFeed.status, 401);

    const unauthAdmin = await fetch(`${baseUrl}/api/admin/listing-alerts`);
    assert.equal(unauthAdmin.status, 401);

    // 2. Non-admin rejected with 403 on admin routes
    const buyerAdmin = await fetch(`${baseUrl}/api/admin/listing-alerts`, {
      headers: { Authorization: 'Bearer buyer-token' },
    });
    assert.equal(buyerAdmin.status, 403);

    const buyerNotifyOwner = await fetch(`${baseUrl}/api/admin/listings/truck-scania-r450/notify-owner`, {
      method: 'POST',
      headers: { Authorization: 'Bearer buyer-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ mensagem: 'Corrija o ano e as fotos do caminhão.' }),
    });
    assert.equal(buyerNotifyOwner.status, 403);

    // 3. Buyer saves preferences
    const putPrefs = await fetch(`${baseUrl}/api/notifications/preferences`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer buyer-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        push_enabled: true,
        receber_email_repasse: true,
        modelos_interesse: ['Scania R450', 'Volvo FH'],
      }),
    });
    assert.equal(putPrefs.status, 200);
    const putPrefsJson = await putPrefs.json();
    assert.equal(putPrefsJson.preferences.push_enabled, true);
    assert.equal(putPrefsJson.preferences.receber_email_repasse, true);
    assert.deepEqual(putPrefsJson.preferences.modelos_interesse, ['Scania R450', 'Volvo FH']);

    // 4. Admin notifies listing creator with reprovar_anuncio: true
    const notifyResp = await fetch(`${baseUrl}/api/admin/listings/truck-scania-r450/notify-owner`, {
      method: 'POST',
      headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mensagem: 'Foto principal escura e quilometragem divergente do painel.',
        reprovar_anuncio: true,
      }),
    });
    assert.equal(notifyResp.status, 201);
    const notifyJson = await notifyResp.json();
    assert.equal(notifyJson.notification.type, 'correcao_anuncio');
    assert.equal(reprovedCalls.length, 1);
    assert.equal(reprovedCalls[0].listingId, 'truck-scania-r450');
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].acao, 'NOTIFICAR_CRIADOR_CORRECAO');

    // 5. Buyer CANNOT mark Seller's notification as read (ownership isolation)
    const crossRead = await fetch(`${baseUrl}/api/notifications/${notifyJson.notification.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer buyer-token' },
    });
    assert.equal(crossRead.status, 404);

    // Seller sees and marks their notification as read
    const sellerFeed = await fetch(`${baseUrl}/api/notifications/my`, {
      headers: { Authorization: 'Bearer seller-token' },
    });
    const sellerFeedJson = await sellerFeed.json();
    assert.equal(sellerFeedJson.unreadCount, 1);

    const sellerRead = await fetch(`${baseUrl}/api/notifications/${notifyJson.notification.id}/read`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer seller-token' },
    });
    assert.equal(sellerRead.status, 200);
    const sellerReadJson = await sellerRead.json();
    assert.equal(sellerReadJson.notification.read, true);

    // 6. Admin workflow checklist marks alert as read once all 4 steps complete
    const createdAdminAlert = await store.addNotification({
      recipient_user_id: ADMIN_BROADCAST_RECIPIENT,
      recipient_role: 'admin',
      type: 'novo_anuncio_admin',
      title: 'Novo anúncio: Scania R450',
      message: 'Verificar dados, criar artes e compartilhar no Facebook.',
      listing_id: 'truck-scania-r450',
      metadata: {
        checklist: {
          verificar_dados: false,
          revisar_descricao: false,
          criar_artes: false,
          compartilhar_facebook: false,
        },
      },
    });

    const patchAlert = await fetch(`${baseUrl}/api/admin/listing-alerts/${createdAdminAlert.id}`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        checklist: {
          verificar_dados: true,
          revisar_descricao: true,
          criar_artes: true,
          compartilhar_facebook: true,
        },
      }),
    });
    assert.equal(patchAlert.status, 200);
    const patchAlertJson = await patchAlert.json();
    assert.equal(patchAlertJson.alert.read, true);
    assert.equal(patchAlertJson.alert.metadata.checklist.compartilhar_facebook, true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
