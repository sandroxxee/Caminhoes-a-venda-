import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_DISPATCH_BATCH,
  isValidEmailAddress,
  validateWebhookHttpsUrl,
  validateEmailDispatchPayload,
  validateWhatsAppDispatchPayload,
  validateCampaignInput,
  validateGlobalBannerInput,
  validateBulkTruckUpdateInput,
  extractRecipientsFromSupabaseData,
  buildBccMailtoLink,
} from './broadcastEngine';
import { checkRouteAccess } from './accessControl';
import { resolveRoutePrefetchKey } from './performanceUtils';
import { getAudienceRecipients } from './massBroadcast';
import type { TruckItem, UserProfile } from '../types';

test('validateWebhookHttpsUrl allows public HTTPS and blocks SSRF/private/HTTP targets', () => {
  const valid = validateWebhookHttpsUrl('https://hooks.minhaempresa.com.br/whatsapp');
  assert.equal(valid.ok, true);

  const blockedCases = [
    '',
    'http://hooks.minhaempresa.com.br/whatsapp',
    'https://localhost/hook',
    'https://127.0.0.1/hook',
    'https://10.0.0.5/hook',
    'https://169.254.169.254/latest/meta-data',
    'https://192.168.1.10/hook',
    'https://172.16.0.2/hook',
    'https://[::1]/hook',
    'https://service.internal/hook',
  ];

  for (const url of blockedCases) {
    const res = validateWebhookHttpsUrl(url);
    assert.equal(res.ok, false, `Expected ${url} to be blocked`);
  }
});

test('validateEmailDispatchPayload deduplicates, validates, and caps at MAX_DISPATCH_BATCH', () => {
  const many = Array.from({ length: MAX_DISPATCH_BATCH + 15 }, (_, idx) => ({
    email: `cliente${idx}@transportadora.com.br`,
    nome: `Cliente ${idx}`,
  }));
  many.push({ email: 'CLIENTE0@transportadora.com.br', nome: 'Duplicado' });
  many.push({ email: 'invalido-sem-arroba', nome: 'Invalido' });

  const res = validateEmailDispatchPayload({
    subject: 'Feirão de Caminhões',
    html: '<p>Ofertas</p>',
    recipients: many,
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.recipients.length, MAX_DISPATCH_BATCH);
    assert.equal(res.value.recipients[0].email, 'cliente0@transportadora.com.br');
  }

  const invalid = validateEmailDispatchPayload({
    subject: 'Sem destinatarios',
    html: '<p>Oi</p>',
    recipients: ['nao-e-email'],
  });
  assert.equal(invalid.ok, false);
  assert.equal(isValidEmailAddress('vendas@caminhoes.com.br'), true);
  assert.equal(isValidEmailAddress('abc@x'), false);
});

test('validateWhatsAppDispatchPayload normalizes Brazilian numbers and deduplicates', () => {
  const res = validateWhatsAppDispatchPayload({
    campaignName: 'Feirão',
    message: 'Confira os caminhões disponíveis!',
    recipients: [
      { whatsapp: '(11) 99988-7766', nome: 'Carlos' },
      { whatsapp: '5511999887766', nome: 'Carlos Duplicado' },
      { whatsapp: '41 98877-6655', nome: 'Revenda Sul' },
      { whatsapp: '123', nome: 'Curto demais' },
    ],
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.recipients.length, 2);
    assert.equal(res.value.recipients[0].phone, '5511999887766');
    assert.equal(res.value.recipients[1].phone, '5541988776655');
  }
});

test('validateCampaignInput supports supabase segment, owner_user_id, and rejects invalid channels', () => {
  const ok = validateCampaignInput({
    nome: 'Disparo Supabase',
    owner_user_id: ' user-123 ',
    canal: 'whatsapp',
    segmento: 'supabase',
    destinatarios_count: 14,
    veiculos_count: 3,
    veiculo_ids: ['sb-1', 'sb-2', 'sb-3'],
    mensagem: 'Ofertas',
    status: 'enviada',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.value.owner_user_id, 'user-123');
  }

  const bad = validateCampaignInput({
    nome: 'Inválida',
    canal: 'canal_desconhecido',
    segmento: 'todos',
  });
  assert.equal(bad.ok, false);
});

test('validateGlobalBannerInput sanitizes unsafe routes and enforces allowed themes', () => {
  const res = validateGlobalBannerInput({
    ativo: true,
    titulo: 'Feirão Nacional',
    ctaTexto: 'Ver Ofertas',
    ctaRota: '//evil.com/phish',
    tema: 'verde',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.ctaRota, '/caminhoes');
    assert.equal(res.value.tema, 'verde');
  }
});

test('validateBulkTruckUpdateInput restricts updates to destaque/verificado only', () => {
  const res = validateBulkTruckUpdateInput({
    ids: ['sb-1', 'sb-2', 'sb-1'],
    updates: { destaque: true, preco: 1 },
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.value.ids, ['sb-1', 'sb-2']);
    assert.deepEqual(res.value.updates, { destaque: true });
  }

  const empty = validateBulkTruckUpdateInput({
    ids: ['sb-1'],
    updates: { preco: 99 },
  });
  assert.equal(empty.ok, false);
});

test('extractRecipientsFromSupabaseData merges profiles and live listings without phone duplicates', () => {
  const profiles: UserProfile[] = [
    {
      id: 'u1',
      nome: 'Marcos Silva',
      email: 'marcos@frota.com.br',
      telefone: '11999887766',
      whatsapp: '11999887766',
      role: 'revenda',
      ativo: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 'u2',
      nome: 'Inativo',
      email: 'inativo@frota.com.br',
      telefone: '11911112222',
      whatsapp: '11911112222',
      role: 'vendedor',
      ativo: false,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const listings = [
    {
      id: 'sb-10',
      titulo: 'Scania R450',
      marca: 'Scania',
      modelo: 'R450',
      cidade: 'Curitiba',
      estado: 'PR',
      whatsapp: '5511999887766', // duplicate of profile u1
    },
    {
      id: 'sb-11',
      titulo: 'Volvo FH 540',
      marca: 'Volvo',
      modelo: 'FH 540',
      cidade: 'São Paulo',
      estado: 'SP',
      whatsapp: '41988776655',
    },
  ] as unknown as TruckItem[];

  const extracted = extractRecipientsFromSupabaseData(profiles, listings);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].email, 'marcos@frota.com.br');
  assert.equal(extracted[1].nome, 'Anunciante · Volvo FH 540');

  const supabaseOnly = getAudienceRecipients([], [], 'supabase', '', extracted);
  assert.equal(supabaseOnly.length, 2);
});

test('buildBccMailtoLink produces encoded mailto URI with valid emails', () => {
  const href = buildBccMailtoLink(
    ['a@empresa.com.br', 'invalido', 'B@empresa.com.br'],
    'Feirão de Pesados',
    'Confira o estoque atualizado.'
  );
  assert.equal(href.startsWith('mailto:?'), true);
  assert.equal(href.includes('bcc=a%40empresa.com.br%2Cb%40empresa.com.br'), true);
  assert.equal(href.includes('subject=Feir'), true);
});

test('/painel/divulgacao permissions and route prefetch mapping work properly', () => {
  const mkUser = (
    role: UserProfile['role'],
    overrides: Partial<UserProfile> = {}
  ): UserProfile => ({
    id: `u-${role}`,
    nome: 'Usuário Teste',
    email: `${role}@teste.com`,
    telefone: '11999999999',
    role,
    ativo: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  });

  assert.equal(checkRouteAccess('/painel/divulgacao', null, 'comprador').allowed, false);
  assert.equal(checkRouteAccess('/painel/divulgacao', mkUser('comprador'), 'comprador').allowed, false);
  assert.equal(checkRouteAccess('/painel/divulgacao', mkUser('vendedor'), 'vendedor').allowed, false);
  assert.equal(
    checkRouteAccess(
      '/painel/divulgacao',
      mkUser('vendedor', { plano_id: 'plano-destaque', plano_status: 'ativo' }),
      'vendedor'
    ).allowed,
    false
  );
  assert.equal(
    checkRouteAccess(
      '/painel/divulgacao',
      mkUser('revenda', { plano_id: 'plano-revenda', plano_status: 'ativo' }),
      'revenda'
    ).allowed,
    true
  );
  assert.equal(checkRouteAccess('/painel/divulgacao', mkUser('admin'), 'admin').allowed, true);
  assert.equal(resolveRoutePrefetchKey('/painel/divulgacao'), 'admin-divulgacao');
});
