import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { TruckItem } from '../types';
import { createDefaultSalesContractFromTruck } from './salesContract';
import { createDefaultSalesReceiptFromTruck } from './salesReceipt';
import { createDefaultIntermediationAuthFromTruck } from './intermediationAuth';
import { createDefaultValuationFromTruck } from './bankValuation';
import {
  applyFillDataToBankValuation,
  applyFillDataToIntermediationAuth,
  applyFillDataToSalesContract,
  applyFillDataToSalesReceipt,
  buildClientSubmittedWhatsappReplyUrl,
  buildDocumentFillPublicUrl,
  buildDocumentFillWhatsappUrl,
  validateSubmittedDocumentFillData,
  type DocumentFillRequest,
  type DocumentFillSubmittedData,
  type PublicDocumentFillView,
} from './documentFillRequest';
import {
  registerDocumentFillRoutes,
  type DocumentFillVerifiedSession,
} from './documentFillServerHandler';

const SAMPLE_TRUCK: TruckItem = {
  id: 'truck-volvo-fh540-009',
  user_id: 'seller-a',
  revenda_id: 'revenda-a',
  titulo: 'Volvo FH 540 6x4 Globetrotter 2022',
  marca: 'Volvo',
  modelo: 'FH 540 Globetrotter',
  ano_fabricacao: 2021,
  ano_modelo: 2022,
  preco: 760000,
  quilometragem: 310000,
  perfil: 'caminhoes',
  motor: 'D13C 540 cv',
  cambio: 'I-Shift Automatizado',
  tracao: '6x4',
  carroceria: 'Cavalo Mecânico',
  estado: 'PR',
  cidade: 'Curitiba',
  descricao: 'Volvo FH 540 revisado na concessionária.',
  whatsapp: '41999998888',
  status: 'publicado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: false,
  views: 85,
  visualizacoes: 85,
  cliques_whatsapp: 12,
  created_at: '2026-01-01T10:00:00.000Z',
  updated_at: '2026-01-05T10:00:00.000Z',
  imagens: [
    {
      id: 'img-fh1',
      image_url: 'https://example.com/fh540.jpg',
      principal: true,
      ordem: 0,
    },
  ],
};

const SAMPLE_SUBMITTED_DATA: DocumentFillSubmittedData = {
  nomeCompleto: 'Transportadora Horizonte Sul Ltda',
  cpfCnpj: '12.345.678/0001-99',
  rgIeCnh: '90123456-78',
  telefone: '(41) 98888-7777',
  email: 'compras@horizontesul.com.br',
  endereco: 'Av. das Torres, 4500 - Jardim das Américas',
  cidadeUf: 'Curitiba / PR',
  placa: 'RHF4E22',
  renavam: '01234567890',
  chassi: '9BVAS20D6NE999540',
  cor: 'Branca',
  formaPagamentoPreferida: 'Entrada + Financiamento Bancário / FINAME',
  valorMinimoAutorizado: 735000,
  bancoInstituicao: 'Banco Bradesco Financiamentos',
  agenciaGerente: 'Ag. 2140 - Gerente Paulo',
  pendenciasObservacoes: 'Entrega combinada após vistoria e transferência de ATPV-e.',
  consentimentoConfirmado: true,
};

describe('Document WhatsApp Fill-In Domain & Merge Helpers', () => {
  it('merges submitted client data into Contract, Receipt, Intermediation Auth, and Bank Valuation', () => {
    const baseContract = createDefaultSalesContractFromTruck(SAMPLE_TRUCK, { sellerName: 'Sul Pesados' });
    const mergedContract = applyFillDataToSalesContract(baseContract, SAMPLE_SUBMITTED_DATA);
    assert.equal(mergedContract.compradorNome, 'Transportadora Horizonte Sul Ltda');
    assert.equal(mergedContract.compradorDocumento, '12.345.678/0001-99');
    assert.equal(mergedContract.compradorRgIe, '90123456-78');
    assert.equal(mergedContract.placa, 'RHF4E22');
    assert.equal(mergedContract.chassi, '9BVAS20D6NE999540');
    assert.equal(mergedContract.modalidadePagamento, 'Entrada + Financiamento Bancário / FINAME');
    assert.ok(mergedContract.compradorEndereco.includes('Curitiba / PR'));

    const baseReceipt = createDefaultSalesReceiptFromTruck(SAMPLE_TRUCK, { sellerName: 'Sul Pesados' });
    const mergedReceipt = applyFillDataToSalesReceipt(baseReceipt, {
      ...SAMPLE_SUBMITTED_DATA,
      formaPagamentoPreferida: 'PIX',
    });
    assert.equal(mergedReceipt.compradorNome, 'Transportadora Horizonte Sul Ltda');
    assert.equal(mergedReceipt.formaPagamento, 'PIX');
    assert.equal(mergedReceipt.placa, 'RHF4E22');

    const baseAuth = createDefaultIntermediationAuthFromTruck(SAMPLE_TRUCK);
    const mergedAuth = applyFillDataToIntermediationAuth(baseAuth, SAMPLE_SUBMITTED_DATA);
    assert.equal(mergedAuth.proprietarioNome, 'Transportadora Horizonte Sul Ltda');
    assert.equal(mergedAuth.valorMinimoAutorizado, 735000);
    assert.equal(mergedAuth.renavam, '01234567890');

    const baseVal = createDefaultValuationFromTruck(SAMPLE_TRUCK, {
      phone: '(41) 99999-8888',
      email: 'contato@sulpesados.com.br',
    });
    const mergedVal = applyFillDataToBankValuation(baseVal, SAMPLE_SUBMITTED_DATA);
    assert.equal(mergedVal.proponenteNome, 'Transportadora Horizonte Sul Ltda');
    assert.equal(mergedVal.proponenteCidadeUf, 'Curitiba / PR');
    assert.equal(mergedVal.bancoDestinatario, 'Banco Bradesco Financiamentos');
    assert.equal(mergedVal.agenciaGerente, 'Ag. 2140 - Gerente Paulo');
  });

  it('validates client submissions and generates clean WhatsApp URLs', () => {
    const invalidCpf = validateSubmittedDocumentFillData(
      { ...SAMPLE_SUBMITTED_DATA, cpfCnpj: '123' },
      'contrato'
    );
    assert.equal(invalidCpf.ok, false);

    const noConsent = validateSubmittedDocumentFillData(
      { ...SAMPLE_SUBMITTED_DATA, consentimentoConfirmado: false },
      'contrato'
    );
    assert.equal(noConsent.ok, false);

    const valid = validateSubmittedDocumentFillData(SAMPLE_SUBMITTED_DATA, 'contrato');
    assert.equal(valid.ok, true);

    const publicUrl = buildDocumentFillPublicUrl('abc1234567890123456789012345', 'https://portal.test');
    assert.equal(publicUrl, 'https://portal.test/preencher-documento/abc1234567890123456789012345');

    const waUrl = buildDocumentFillWhatsappUrl(
      {
        documentType: 'contrato',
        vehicleSnapshot: {
          anuncioId: SAMPLE_TRUCK.id,
          titulo: SAMPLE_TRUCK.titulo,
          marca: SAMPLE_TRUCK.marca,
          modelo: SAMPLE_TRUCK.modelo,
          anoFabricacao: SAMPLE_TRUCK.ano_fabricacao,
          anoModelo: SAMPLE_TRUCK.ano_modelo,
          preco: SAMPLE_TRUCK.preco,
          cidade: SAMPLE_TRUCK.cidade,
          estado: SAMPLE_TRUCK.estado,
        },
        sellerDisplay: { nome: 'Sul Pesados' },
        recipientName: 'Carlos',
        recipientWhatsapp: '(41) 98888-7777',
        requestNote: 'Confirmar CPF e endereço',
      },
      publicUrl
    );
    assert.ok(waUrl.startsWith('https://wa.me/5541988887777?text='));
    assert.ok(decodeURIComponent(waUrl).includes(publicUrl));

    const replyUrl = buildClientSubmittedWhatsappReplyUrl(
      '41999998888',
      'Volvo FH 540',
      'contrato',
      'Carlos'
    );
    assert.ok(replyUrl && replyUrl.startsWith('https://wa.me/5541999998888?text='));
  });
});

describe('Document WhatsApp Fill-In HTTP API (End-to-End Roundtrip & Isolation)', () => {
  async function createTestServer() {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cav-docfill-test-'));
    const app = express();
    app.use(express.json({ limit: '2mb' }));

    const sessions: Record<string, DocumentFillVerifiedSession> = {
      'Bearer token-seller-a': { uid: 'seller-a', role: 'revenda' },
      'Bearer token-seller-b': { uid: 'seller-b', role: 'vendedor' },
      'Bearer token-admin': { uid: 'admin-1', role: 'admin' },
    };

    const verifySessionToken = (authHeader?: string): DocumentFillVerifiedSession | null =>
      (authHeader && sessions[authHeader]) || null;

    const requireBroadcastUser: express.RequestHandler = (req, res, next) => {
      const auth = verifySessionToken(req.headers.authorization || undefined);
      if (!auth) return res.status(401).json({ error: 'Não autenticado' });
      next();
    };

    registerDocumentFillRoutes(app, {
      dataDir: tmpDir,
      requireBroadcastUser,
      verifySessionToken,
      getCatalog: async () => [SAMPLE_TRUCK],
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

  it('completes full create -> WhatsApp public fill -> receive back -> finalize -> LGPD delete flow with strict RBAC', async () => {
    const env = await createTestServer();
    try {
      // 1. Cross-user creation blocked (403)
      const forbiddenCreate = await fetch(`${env.baseUrl}/api/document-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-b',
        },
        body: JSON.stringify({
          anuncioId: SAMPLE_TRUCK.id,
          documentType: 'contrato',
        }),
      });
      assert.equal(forbiddenCreate.status, 403);

      // 2. Owner creates tokenized WhatsApp fill request (201)
      const createdRes = await fetch(`${env.baseUrl}/api/document-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token-seller-a',
        },
        body: JSON.stringify({
          anuncioId: SAMPLE_TRUCK.id,
          documentType: 'contrato',
          recipientName: 'João Comprador',
          recipientWhatsapp: '41988887777',
          requestNote: 'Conferir CPF e endereço para contrato',
        }),
      });
      assert.equal(createdRes.status, 201);
      const createdJson = (await createdRes.json()) as { request: DocumentFillRequest };
      const reqRecord = createdJson.request;
      assert.equal(reqRecord.status, 'aguardando');
      assert.ok(reqRecord.token.length >= 24);

      // 3. Public client opens link without auth -> sees vehicle summary, NEVER ownerUserId or submittedData
      const publicGet = await fetch(`${env.baseUrl}/api/document-requests/public/${reqRecord.token}`);
      assert.equal(publicGet.status, 200);
      const publicJson = (await publicGet.json()) as { form: PublicDocumentFillView & Record<string, unknown> };
      assert.equal(publicJson.form.vehicleSnapshot.marca, 'Volvo');
      assert.equal(publicJson.form.status, 'aguardando');
      assert.equal('ownerUserId' in publicJson.form, false);
      assert.equal('submittedData' in publicJson.form, false);

      // 4. Public client submits data via WhatsApp link
      const publicPost = await fetch(`${env.baseUrl}/api/document-requests/public/${reqRecord.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(SAMPLE_SUBMITTED_DATA),
      });
      assert.equal(publicPost.status, 200);

      // 5. Duplicate submission blocked (409)
      const duplicatePost = await fetch(`${env.baseUrl}/api/document-requests/public/${reqRecord.token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(SAMPLE_SUBMITTED_DATA),
      });
      assert.equal(duplicatePost.status, 409);

      // 6. Seller B cannot see Seller A's received client data; Seller A receives complete submittedData
      const listB = await fetch(`${env.baseUrl}/api/document-requests`, {
        headers: { Authorization: 'Bearer token-seller-b' },
      });
      const listBJson = (await listB.json()) as { requests: DocumentFillRequest[] };
      assert.equal(listBJson.requests.length, 0);

      const listA = await fetch(`${env.baseUrl}/api/document-requests`, {
        headers: { Authorization: 'Bearer token-seller-a' },
      });
      const listAJson = (await listA.json()) as { requests: DocumentFillRequest[] };
      assert.equal(listAJson.requests.length, 1);
      assert.equal(listAJson.requests[0].status, 'preenchido');
      assert.equal(listAJson.requests[0].submittedData?.nomeCompleto, 'Transportadora Horizonte Sul Ltda');
      assert.equal(listAJson.requests[0].submittedData?.placa, 'RHF4E22');

      // 7. Seller B cannot finalize or delete (403)
      const forbiddenFinalize = await fetch(`${env.baseUrl}/api/document-requests/${reqRecord.id}/finalize`, {
        method: 'POST',
        headers: { Authorization: 'Bearer token-seller-b' },
      });
      assert.equal(forbiddenFinalize.status, 403);

      // 8. Owner finalizes after generating final PDF -> status becomes 'finalizado'
      const finalizeOk = await fetch(`${env.baseUrl}/api/document-requests/${reqRecord.id}/finalize`, {
        method: 'POST',
        headers: { Authorization: 'Bearer token-seller-a' },
      });
      assert.equal(finalizeOk.status, 200);
      const finalizeJson = (await finalizeOk.json()) as { request: DocumentFillRequest };
      assert.equal(finalizeJson.request.status, 'finalizado');

      // 9. Owner deletes request (LGPD cleanup)
      const deleteOk = await fetch(`${env.baseUrl}/api/document-requests/${reqRecord.id}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer token-seller-a' },
      });
      assert.equal(deleteOk.status, 200);
    } finally {
      await env.cleanup();
    }
  });
});
