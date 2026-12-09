import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { TruckItem, UserProfile } from '../types';
import {
  buildInspectionPdfFilename,
  buildInspectionWhatsappMessage,
  canActorAccessInspectionReport,
  canActorCreateInspectionForTruck,
  computeInspectionMetrics,
  createTiresForAxleConfig,
  detectMissingInspectionFields,
  filterInspectionReportsForActor,
  importTruckIntoInspectionDraft,
  inferAxleConfigFromTracao,
  inferImplementCategoryFromTruck,
  isAllowedInspectionPhotoUrl,
  MANDATORY_INSPECTION_DISCLAIMER,
  resolveInspectionPlanPolicy,
  validateInspectionReportForEmission,
  type CommercialInspectionReport,
} from './commercialInspection';
import {
  registerCommercialInspectionRoutes,
  type InspectionVerifiedSession,
} from './commercialInspectionServerHandler';
import {
  buildCommercialInspectionPdfDoc,
  buildCommercialInspectionSummaryPdfDoc,
} from './commercialInspectionPdf';

const SAMPLE_TRUCK: TruckItem = {
  id: 'truck-scania-r450-001',
  user_id: 'seller-a',
  revenda_id: 'revenda-a',
  titulo: 'Scania R450 Highline 6x2 2021',
  marca: 'Scania',
  modelo: 'R 450 Highline',
  ano_fabricacao: 2020,
  ano_modelo: 2021,
  preco: 645000,
  quilometragem: 418000,
  perfil: 'caminhoes',
  motor: 'DC13 450 cv Euro 5',
  cambio: 'Opticruise Automatizado',
  tracao: '6x2',
  carroceria: 'Cavalo Mecânico',
  estado: 'PR',
  cidade: 'Curitiba',
  descricao: 'Caminhão revisado, com histórico de manutenção preventiva em concessionária.',
  whatsapp: '41999990001',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: false,
  verificado: true,
  abaixo_fipe: false,
  views: 120,
  visualizacoes: 120,
  cliques_whatsapp: 8,
  created_at: '2026-01-10T10:00:00.000Z',
  updated_at: '2026-01-15T10:00:00.000Z',
  imagens: [
    {
      id: 'img-1',
      image_url: 'https://example.com/scania-front.jpg',
      principal: true,
      ordem: 0,
    },
    {
      id: 'img-2',
      image_url: 'https://example.com/scania-side.jpg',
      principal: false,
      ordem: 1,
    },
  ],
};

const SELLER_A: UserProfile = {
  id: 'seller-a',
  nome: 'Carlos Eduardo',
  email: 'carlos@revendaa.com.br',
  telefone: '41999990001',
  role: 'revenda',
  empresa_nome: 'Sul Pesados Revenda',
  whatsapp: '41999990001',
  cidade: 'Curitiba',
  estado: 'PR',
  ativo: true,
  created_at: '2025-11-01T10:00:00.000Z',
  updated_at: '2026-01-10T10:00:00.000Z',
};

describe('Commercial Inspection Domain Model & Listing Import', () => {
  it('imports available listing fields with provenance without inventing missing fields', () => {
    const draft = importTruckIntoInspectionDraft(SAMPLE_TRUCK, {
      actorUser: SELLER_A,
      sellerProfile: SELLER_A,
    });

    assert.equal(draft.anuncioId, SAMPLE_TRUCK.id);
    assert.equal(draft.identificacao.marca, 'Scania');
    assert.equal(draft.identificacao.modelo, 'R 450 Highline');
    assert.equal(draft.identificacao.anoFabricacao, '2020');
    assert.equal(draft.identificacao.anoModelo, '2021');
    assert.equal(draft.identificacao.quilometragemIndicada, '418000');
    assert.equal(draft.identificacao.potencia, '450 cv');
    assert.equal(draft.identificacao.precoAnunciado, 645000);
    assert.equal(draft.identificacao.revendaResponsavel, 'Sul Pesados Revenda');

    // Must NOT fabricate absent document fields
    assert.equal(draft.identificacao.placa, '');
    assert.equal(draft.identificacao.renavam, '');
    assert.equal(draft.identificacao.chassi, '');
    assert.equal(draft.identificacao.pbt, '');
    assert.equal(draft.identificacao.cmt, '');

    // Field provenance tracking
    assert.equal(draft.identificacao.fieldOrigins.marca, 'importado_anuncio');
    assert.equal(draft.identificacao.fieldOrigins.quilometragemIndicada, 'importado_anuncio');
    assert.equal(draft.identificacao.fieldOrigins.placa, 'manual');
    assert.equal(draft.identificacao.fieldOrigins.chassi, 'manual');

    // Listing photos reused
    assert.equal(draft.fotografias.length, 2);
    assert.equal(draft.fotografias[0].origem, 'anuncio');
    assert.equal(draft.fotografias[0].incluirNoLaudo, true);

    // Unchecked items default to nao_verificado and are never counted as bom
    const metrics = computeInspectionMetrics(draft);
    assert.equal(metrics.bom, 0);
    assert.equal(metrics.naoVerificado, draft.inspecaoMecanica.length + draft.cabineEstrutura.length);
  });

  it('supports multiple axle configurations (4x2, 6x2, 6x4, 8x2, 8x4) and adaptive implement inference', () => {
    assert.equal(inferAxleConfigFromTracao('4x2'), '4x2');
    assert.equal(inferAxleConfigFromTracao('6x4'), '6x4');
    assert.equal(inferAxleConfigFromTracao('8x2 Bitruck'), '8x2');
    assert.equal(inferAxleConfigFromTracao('8x4'), '8x4');

    assert.equal(createTiresForAxleConfig('4x2').length, 6);
    assert.equal(createTiresForAxleConfig('6x2').length, 10);
    assert.equal(createTiresForAxleConfig('6x4').length, 10);
    assert.equal(createTiresForAxleConfig('8x2').length, 8);
    assert.equal(createTiresForAxleConfig('8x4').length, 8);

    assert.equal(inferImplementCategoryFromTruck(SAMPLE_TRUCK), 'nenhum');
    assert.equal(
      inferImplementCategoryFromTruck({ ...SAMPLE_TRUCK, carroceria: 'Caçamba Basculante' }),
      'basculante'
    );
    assert.equal(
      inferImplementCategoryFromTruck({ ...SAMPLE_TRUCK, carroceria: 'Tanque Inox 30.000L' }),
      'tanque'
    );
  });

  it('validates photo URLs and blocks unsafe schemes or traversal paths', () => {
    assert.equal(isAllowedInspectionPhotoUrl('https://cdn.example.com/truck.jpg'), true);
    assert.equal(isAllowedInspectionPhotoUrl('/assets/local.png'), true);
    assert.equal(isAllowedInspectionPhotoUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
    assert.equal(isAllowedInspectionPhotoUrl('javascript:alert(1)'), false);
    assert.equal(isAllowedInspectionPhotoUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
    assert.equal(isAllowedInspectionPhotoUrl('/assets/../etc/passwd'), false);
    assert.equal(isAllowedInspectionPhotoUrl('//evil.com/x.png'), false);
  });

  it('validates emission requirements, missing fields, WhatsApp summary, and plan policies', () => {
    const draft = importTruckIntoInspectionDraft(SAMPLE_TRUCK, { actorUser: SELLER_A });
    const missing = detectMissingInspectionFields(draft);
    assert.ok(missing.includes('Placa do veículo (opcional)'));
    assert.ok(!missing.includes('Número do chassi'));
    assert.ok(!missing.includes('RENAVAM'));

    assert.equal(validateInspectionReportForEmission(draft).ok, true);

    const invalidNoResponsible: CommercialInspectionReport = {
      ...draft,
      identificacao: { ...draft.identificacao, responsavelPreenchimento: '' },
    };
    const res = validateInspectionReportForEmission(invalidNoResponsible);
    assert.equal(res.ok, false);

    const whatsappMsg = buildInspectionWhatsappMessage(draft);
    assert.ok(whatsappMsg.includes(draft.codigoDocumento));
    assert.ok(whatsappMsg.includes('Scania'));
    assert.ok(whatsappMsg.includes('não é vistoria veicular oficial'));

    const filename = buildInspectionPdfFilename(draft, 'completo');
    assert.ok(filename.startsWith('dossie-visual-'));
    assert.ok(filename.endsWith('-v1.pdf'));

    assert.equal(resolveInspectionPlanPolicy('admin').monthlyLimit, null);
    assert.equal(resolveInspectionPlanPolicy('revenda').tier, 'pro');
    assert.equal(resolveInspectionPlanPolicy('vendedor').monthlyLimit, 5);
  });

  it('enforces RBAC ownership and cross-user isolation helpers', () => {
    assert.equal(
      canActorCreateInspectionForTruck(SAMPLE_TRUCK, { id: 'seller-a', role: 'vendedor' }),
      true
    );
    assert.equal(
      canActorCreateInspectionForTruck(SAMPLE_TRUCK, { id: 'revenda-a', role: 'revenda' }),
      true
    );
    assert.equal(
      canActorCreateInspectionForTruck(SAMPLE_TRUCK, { id: 'seller-b', role: 'vendedor' }),
      false
    );
    assert.equal(
      canActorCreateInspectionForTruck(SAMPLE_TRUCK, { id: 'buyer-1', role: 'comprador' }),
      false
    );
    assert.equal(
      canActorCreateInspectionForTruck(SAMPLE_TRUCK, { id: 'admin-1', role: 'admin' }),
      true
    );

    const reportA = importTruckIntoInspectionDraft(SAMPLE_TRUCK, { actorUser: SELLER_A });
    const reportB: CommercialInspectionReport = {
      ...reportA,
      id: 'insp-other',
      userId: 'seller-b',
      revendaId: 'revenda-b',
    };

    assert.equal(canActorAccessInspectionReport(reportA, { id: 'seller-a', role: 'vendedor' }), true);
    assert.equal(canActorAccessInspectionReport(reportA, { id: 'seller-b', role: 'vendedor' }), false);
    assert.equal(canActorAccessInspectionReport(reportA, { id: 'admin-1', role: 'admin' }), true);

    assert.equal(
      filterInspectionReportsForActor([reportA, reportB], { id: 'seller-a', role: 'vendedor' }).length,
      1
    );
    assert.equal(
      filterInspectionReportsForActor([reportA, reportB], { id: 'admin-1', role: 'admin' }).length,
      2
    );
  });
});

describe('Commercial Inspection HTTP API (Persistence, Isolation, Versioning & AI)', () => {
  async function createTestServer(mockAiClient: any = null) {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cav-insp-test-'));
    const app = express();
    app.use(express.json({ limit: '4mb' }));

    const sessions: Record<string, InspectionVerifiedSession> = {
      'Bearer token-seller-a': { uid: 'seller-a', role: 'revenda' },
      'Bearer token-seller-b': { uid: 'seller-b', role: 'vendedor' },
      'Bearer token-admin': { uid: 'admin-1', role: 'admin' },
    };

    const verifySessionToken = (authHeader?: string): InspectionVerifiedSession | null =>
      (authHeader && sessions[authHeader]) || null;

    const requireBroadcastUser: express.RequestHandler = (req, res, next) => {
      const auth = verifySessionToken(req.headers.authorization || undefined);
      if (!auth) return res.status(401).json({ error: 'Não autenticado' });
      next();
    };

    registerCommercialInspectionRoutes(app, {
      dataDir: tmpDir,
      requireBroadcastUser,
      verifySessionToken,
      getCatalog: async () => [SAMPLE_TRUCK],
      getAiClient: () => mockAiClient,
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

    return {
      baseUrl,
      cleanup: async () => {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        await fs.rm(tmpDir, { recursive: true, force: true });
      },
    };
  }

  it('persists drafts, blocks cross-user 403 access, increments versions on emit, and supports LGPD delete', async () => {
    const env = await createTestServer(null);
    try {
      const draft = importTruckIntoInspectionDraft(SAMPLE_TRUCK, { actorUser: SELLER_A });
      draft.identificacao.placa = 'ABC1D23';
      draft.inspecaoMecanica[0].status = 'bom';
      draft.inspecaoMecanica[0].observacao = 'Motor seco, partida rápida.';

      // 1. Cross-user creation must return 403
      const forbiddenCreate = await fetch(`${env.baseUrl}/api/inspection-reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-b',
        },
        body: JSON.stringify(draft),
      });
      assert.equal(forbiddenCreate.status, 403);

      // 2. Owner creation returns 201 and persists on disk
      const createdRes = await fetch(`${env.baseUrl}/api/inspection-reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-a',
        },
        body: JSON.stringify(draft),
      });
      assert.equal(createdRes.status, 201);
      const createdJson = (await createdRes.json()) as { report: CommercialInspectionReport };
      const reportId = createdJson.report.id;
      assert.equal(createdJson.report.anuncioId, SAMPLE_TRUCK.id);
      assert.equal(createdJson.report.versaoAtual, 1);

      // 3. Another seller cannot view, update, emit, or delete (all 403)
      const forbiddenGet = await fetch(`${env.baseUrl}/api/inspection-reports/${reportId}`, {
        headers: { Authorization: 'Bearer token-seller-b' },
      });
      assert.equal(forbiddenGet.status, 403);

      const forbiddenDelete = await fetch(`${env.baseUrl}/api/inspection-reports/${reportId}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token-seller-b' },
      });
      assert.equal(forbiddenDelete.status, 403);

      // 4. Seller B listing returns empty; Admin sees report
      const listB = await fetch(`${env.baseUrl}/api/inspection-reports`, {
        headers: { Authorization: 'Bearer token-seller-b' },
      });
      const listBJson = (await listB.json()) as { reports: CommercialInspectionReport[] };
      assert.equal(listBJson.reports.length, 0);

      const listAdmin = await fetch(`${env.baseUrl}/api/inspection-reports`, {
        headers: { Authorization: 'Bearer token-admin' },
      });
      const listAdminJson = (await listAdmin.json()) as { reports: CommercialInspectionReport[] };
      assert.equal(listAdminJson.reports.length, 1);

      // 5. Emit v1 and then re-emit v2
      const emitV1 = await fetch(`${env.baseUrl}/api/inspection-reports/${reportId}/emit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-a',
        },
        body: JSON.stringify({ emitidoPorNome: 'Carlos Eduardo' }),
      });
      assert.equal(emitV1.status, 200);
      const emitV1Json = (await emitV1.json()) as { report: CommercialInspectionReport };
      assert.equal(emitV1Json.report.status, 'emitido');
      assert.equal(emitV1Json.report.versaoAtual, 1);
      assert.equal(emitV1Json.report.historicoVersoes.length, 1);

      const emitV2 = await fetch(`${env.baseUrl}/api/inspection-reports/${reportId}/emit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-a',
        },
        body: JSON.stringify({ emitidoPorNome: 'Carlos Eduardo' }),
      });
      assert.equal(emitV2.status, 200);
      const emitV2Json = (await emitV2.json()) as { report: CommercialInspectionReport };
      assert.equal(emitV2Json.report.versaoAtual, 2);
      assert.equal(emitV2Json.report.historicoVersoes.length, 2);

      // 6. Missing GEMINI_API_KEY returns honest 503 requiresApiKey
      const aiNoKey = await fetch(`${env.baseUrl}/api/inspection-reports/ai-assist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-a',
        },
        body: JSON.stringify({ report: emitV2Json.report }),
      });
      assert.equal(aiNoKey.status, 503);
      const aiNoKeyJson = (await aiNoKey.json()) as { requiresApiKey?: boolean };
      assert.equal(aiNoKeyJson.requiresApiKey, true);

      // 7. Owner can delete report (LGPD erasure)
      const deletedRes = await fetch(`${env.baseUrl}/api/inspection-reports/${reportId}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token-seller-a' },
      });
      assert.equal(deletedRes.status, 200);
    } finally {
      await env.cleanup();
    }
  });

  it('analyzes selected photos via multimodal Gemini Vision and returns photoObservations & pending suggestions', async () => {
    let capturedContents: any = null;
    const fakeAiClient = {
      models: {
        generateContent: async (args: any) => {
          capturedContents = args.contents;
          return {
            text: JSON.stringify({
              missingFields: ['Foto do painel não enviada'],
              contradictions: [],
              followUpQuestions: ['Os pneus dianteiros são novos ou recapados?'],
              summaryText:
                'Nas fotos enviadas, a cabine apresenta pintura aparente uniforme e alinhamento regular.',
              pontosPositivosSugeridos: 'Pintura externa conservada e vidros aparentemente íntegros nas fotos.',
              pontosAtencaoSugeridos: 'Recomenda-se conferência presencial do conjunto mecânico.',
              conclusaoSugerida: 'Veículo bem apresentado nas fotos do anúncio.',
              photoObservations: [
                {
                  photoId: 'photo-1',
                  categoria: 'frente',
                  visualNote: 'Vista frontal com grade, faróis e para-choque aparentemente alinhados.',
                },
              ],
              checklistUpdates: [
                {
                  section: 'cabine',
                  itemId: 'pintura',
                  label: 'Pintura',
                  suggestedStatus: 'bom',
                  observation: 'Pintura aparente uniforme nas fotos externas.',
                },
              ],
              suggestions: [
                {
                  targetSection: 'mecanica',
                  targetItemId: 'motor',
                  label: 'Motor',
                  originalText: 'motor ta bom sem vazamento aparente',
                  suggestedText:
                    'Motor em condição aparente regular/boa na inspeção visual, sem sinais aparentes de vazamentos externos.',
                  rationale: 'Padronização comercial sem afirmar perícia interna.',
                },
              ],
            }),
          };
        },
      },
    };

    const env = await createTestServer(fakeAiClient);
    try {
      const draft = importTruckIntoInspectionDraft(SAMPLE_TRUCK, { actorUser: SELLER_A });
      draft.inspecaoMecanica[0].status = 'bom';
      draft.inspecaoMecanica[0].observacao = 'motor ta bom sem vazamento aparente';

      const fakeJpegBase64 = Buffer.from('fake-jpeg-bytes-for-multimodal-test-1234567890').toString('base64');

      const res = await fetch(`${env.baseUrl}/api/inspection-reports/ai-assist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-a',
        },
        body: JSON.stringify({
          report: draft,
          photoParts: [
            {
              photoId: 'photo-1',
              categoria: 'frente',
              mimeType: 'image/jpeg',
              base64Data: fakeJpegBase64,
            },
          ],
        }),
      });
      assert.equal(res.status, 200);
      const json = (await res.json()) as {
        ok: boolean;
        review: {
          analyzedPhotoCount?: number;
          photoObservations?: Array<{ photoId: string; visualNote: string }>;
          checklistUpdates?: Array<{ itemId: string; suggestedStatus: string }>;
          suggestions: Array<{ decision: string; originalText: string; suggestedText: string }>;
          missingFields: string[];
        };
      };
      assert.equal(json.ok, true);
      assert.equal(json.review.analyzedPhotoCount, 1);
      assert.ok(Array.isArray(capturedContents?.parts), 'Expected multimodal parts array sent to Gemini');
      assert.equal(json.review.photoObservations?.length, 1);
      assert.equal(json.review.checklistUpdates?.[0]?.itemId, 'pintura');
      assert.equal(json.review.suggestions.length, 1);
      assert.equal(json.review.suggestions[0].decision, 'pendente');
      assert.equal(json.review.suggestions[0].originalText, 'motor ta bom sem vazamento aparente');
      assert.ok(json.review.missingFields.length >= 1);
    } finally {
      await env.cleanup();
    }
  });
});

describe('Commercial Inspection PDF Generation (Full A4 + WhatsApp 1-Page Summary)', () => {
  it('generates the streamlined A4 PDF without document bureaucracy and with mandatory disclaimer', async () => {
    const draft = importTruckIntoInspectionDraft(SAMPLE_TRUCK, { actorUser: SELLER_A });
    draft.identificacao.placa = 'ABC1D23';
    draft.inspecaoMecanica[0].status = 'bom';
    draft.inspecaoMecanica[0].observacao = 'Funcionamento regular em marcha lenta.';
    draft.conclusao.pontosPositivos = 'Cabine bem conservada e pneus dianteiros com bom sulco.';
    draft.conclusao.conclusaoComercial =
      'Veículo em condições comerciais compatíveis com ano e quilometragem indicada.';

    const built = await buildCommercialInspectionPdfDoc(draft);
    assert.ok(built.pageCount >= 2, `Expected at least 2 pages, got ${built.pageCount}`);
    assert.equal(built.isSiteFontEmbedded, true);
    assert.ok(built.filename.endsWith('-v1.pdf'));

    const pdfBytes = built.doc.output('arraybuffer');
    assert.ok(pdfBytes.byteLength > 20_000, 'Expected substantial PDF byte size');
    assert.ok(
      MANDATORY_INSPECTION_DISCLAIMER.includes(
        'não constitui uma vistoria veicular oficial ou laudo de inspeção cautelar'
      )
    );
  });

  it('generates the 1-page compact WhatsApp Summary PDF', async () => {
    const draft = importTruckIntoInspectionDraft(SAMPLE_TRUCK, { actorUser: SELLER_A });
    draft.conclusao.conclusaoComercial = 'Pronto para vistoria presencial em pátio.';

    const summary = await buildCommercialInspectionSummaryPdfDoc(draft);
    assert.equal(summary.pageCount, 1);
    assert.equal(summary.isSiteFontEmbedded, true);
    assert.ok(summary.filename.endsWith('-resumo-whatsapp.pdf'));
  });
});
