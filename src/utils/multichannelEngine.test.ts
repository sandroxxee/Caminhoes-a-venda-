import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem } from '../types';
import {
  MULTICHANNEL_DIAGNOSTIC_SPECS,
  PLACEMENT_FORMAT_SPECS,
  DISTRIBUTION_STATUS_LABELS,
  adaptVehicleForPlacement,
  getPlatformAdapter,
  computeDistributionIdempotencyKey,
  isDuplicateDistributionTask,
  canRetryDistributionTask,
  calculateCampaignDurationAndEstimate,
  validatePaidCampaignSubmission,
  type DistributionTaskItem,
  type MultichannelPlacementId,
} from './multichannelEngine';

const PRIMARY_IMG_URL =
  'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=1200&q=80';

const SAMPLE_TRUCK: TruckItem = {
  id: 'scania-r450-2022-001',
  user_id: 'admin-1',
  marca: 'Scania',
  modelo: 'R 450 A6x2 Streamline Highline',
  ano_fabricacao: 2022,
  ano_modelo: 2023,
  preco: 689000,
  quilometragem: 184500,
  estado: 'PR',
  cidade: 'Curitiba',
  perfil: 'caminhoes',
  tracao: '6x2',
  carroceria: 'Cavalo Mecânico',
  cambio: 'Automático Opticruise',
  combustivel: 'Diesel S10',
  cor: 'Branco',
  titulo: 'Scania R 450 6x2 Highline Opticruise Único Dono Revisado na Concessionária',
  descricao: 'Caminhão impecável, único dono, todas as revisões feitas na concessionária Scania, pneus Michelin novos.',
  telefone: '41999998888',
  whatsapp: '41999998888',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: false,
  views: 120,
  visualizacoes: 120,
  cliques_whatsapp: 18,
  created_at: '2026-03-01T10:00:00.000Z',
  updated_at: '2026-03-01T10:00:00.000Z',
  video_url: 'https://cdn.caminhoesavenda.com.br/videos/scania-r450.mp4',
  imagens: [
    {
      id: 'img-1',
      image_url: PRIMARY_IMG_URL,
      ordem: 0,
      principal: true,
    },
    {
      id: 'img-2',
      image_url: 'https://images.unsplash.com/photo-1519003722824-194d4455a60c?auto=format&fit=crop&w=1200&q=80',
      ordem: 1,
      principal: false,
    },
  ],
};

test('Cada uma das 7 plataformas possui diagnóstico oficial e adaptador independente registrado', () => {
  assert.equal(MULTICHANNEL_DIAGNOSTIC_SPECS.length, 7);
  for (const spec of MULTICHANNEL_DIAGNOSTIC_SPECS) {
    const adapter = getPlatformAdapter(spec.platformId);
    assert.equal(adapter.platformId, spec.platformId);
    assert.ok(spec.officialApiName.length > 0);
    assert.ok(spec.assistedFallbackDescription.length > 0);
  }
});

test('Todos os 14 posicionamentos adaptam o veículo como fonte única de dados sem misturar regras', () => {
  const allPlacements = Object.keys(PLACEMENT_FORMAT_SPECS) as MultichannelPlacementId[];
  assert.equal(allPlacements.length, 14);

  for (const placementId of allPlacements) {
    const adapted = adaptVehicleForPlacement(SAMPLE_TRUCK, placementId, {
      originUrl: 'https://caminhoesavenda.com.br',
      sitePhone: '5541999998888',
      campaignName: 'feirao_pesados',
    });

    assert.equal(adapted.truckId, SAMPLE_TRUCK.id);
    assert.equal(adapted.placementId, placementId);
    assert.equal(adapted.priceBrl, SAMPLE_TRUCK.preco);
    assert.equal(adapted.primaryMediaUrl, PRIMARY_IMG_URL);
    assert.ok(adapted.trackableLink.includes('utm_source='));
    assert.ok(adapted.trackableLink.includes(`utm_medium=${placementId}`));
    assert.ok(adapted.trackableLink.includes(`utm_content=${SAMPLE_TRUCK.id}`));
    assert.ok(adapted.cleanLink.startsWith('https://caminhoesavenda.com.br/caminhoes/'));
    assert.ok(adapted.whatsappDirectLink.startsWith('https://wa.me/5541999998888'));
  }
});

test('Mercado Livre Veículos aplica limite estrito de 60 caracteres no título e categoria MLB1743', () => {
  const adapted = adaptVehicleForPlacement(SAMPLE_TRUCK, 'mercado_livre_veiculos', {
    originUrl: 'https://caminhoesavenda.com.br',
    sitePhone: '5541999998888',
  });

  assert.equal(adapted.platformId, 'mercado_livre');
  assert.ok(adapted.headline.length <= 60, `Título ML excedeu 60 chars: ${adapted.headline.length}`);
  assert.equal(adapted.officialApiPayloadPreview.category_id, 'MLB1743');
  assert.equal(adapted.officialApiPayloadPreview.buying_mode, 'classified');
  assert.equal(adapted.officialApiPayloadPreview.listing_type_id, 'silver');
  assert.equal(adapted.officialApiPayloadPreview.price, SAMPLE_TRUCK.preco);
});

test('Google Ads aplica limites estritos de 30 caracteres para títulos e 90 para descrições', () => {
  const adapted = adaptVehicleForPlacement(SAMPLE_TRUCK, 'google_search', {
    originUrl: 'https://caminhoesavenda.com.br',
    sitePhone: '5541999998888',
  });

  assert.equal(adapted.platformId, 'google_ads');
  const headlines = adapted.officialApiPayloadPreview.headlines as Array<{ text: string }>;
  const descriptions = adapted.officialApiPayloadPreview.descriptions as Array<{ text: string }>;
  assert.ok(Array.isArray(headlines) && headlines.length >= 3);
  assert.ok(Array.isArray(descriptions) && descriptions.length >= 2);

  for (const h of headlines) {
    assert.ok(h.text.length <= 30, `Headline do Google Ads excedeu 30 caracteres: "${h.text}" (${h.text.length})`);
  }
  for (const d of descriptions) {
    assert.ok(d.text.length <= 90, `Descrição do Google Ads excedeu 90 caracteres: "${d.text}" (${d.text.length})`);
  }
});

test('YouTube Shorts inclui #Shorts obrigatório no título dentro do limite de 100 caracteres', () => {
  const adapted = adaptVehicleForPlacement(SAMPLE_TRUCK, 'youtube_shorts', {
    originUrl: 'https://caminhoesavenda.com.br',
    sitePhone: '5541999998888',
  });

  assert.equal(adapted.platformId, 'youtube');
  assert.equal(adapted.aspectRatio, '9:16');
  assert.ok(adapted.headline.length <= 100);
  assert.ok(adapted.headline.includes('#Shorts'));
  assert.ok(adapted.hashtags.includes('#Shorts'));
});

test('Controle de duplicidade bloqueia distribuição ativa idêntica e permite reenvio se reprovada ou com erro', () => {
  const key = computeDistributionIdempotencyKey({
    truckId: SAMPLE_TRUCK.id,
    platformId: 'instagram_organic',
    placementId: 'instagram_reels',
  });

  const baseTask: DistributionTaskItem = {
    id: 'dist-1',
    idempotencyKey: key,
    truckId: SAMPLE_TRUCK.id,
    truckTitle: SAMPLE_TRUCK.titulo,
    truckPrice: SAMPLE_TRUCK.preco,
    truckImageUrl: PRIMARY_IMG_URL,
    platformId: 'instagram_organic',
    placementId: 'instagram_reels',
    status: 'pronto_para_publicar',
    executionMode: 'manual_assistido',
    headline: 'Headline',
    description: 'Desc',
    hashtags: ['#Caminhoes'],
    commercialCta: 'CTA',
    trackableLink: 'https://caminhoesavenda.com.br',
    attempts: 1,
    maxAttempts: 3,
    createdBy: 'Admin',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  };

  assert.ok(isDuplicateDistributionTask([baseTask], key) !== null);

  const failedTask: DistributionTaskItem = {
    ...baseTask,
    status: 'erro_integracao',
  };
  assert.equal(isDuplicateDistributionTask([failedTask], key), null);

  // Retentativa segura respeita limite de 3 tentativas
  assert.equal(canRetryDistributionTask(failedTask).allowed, true);
  assert.equal(canRetryDistributionTask({ ...failedTask, attempts: 3 }).allowed, false);
  assert.equal(canRetryDistributionTask(baseTask).allowed, false);
});

test('Validação de campanha paga bloqueia início sem confirmação explícita do administrador', () => {
  const unconfirmed = validatePaidCampaignSubmission({
    truckId: SAMPLE_TRUCK.id,
    platformId: 'meta_ads',
    campaignName: 'Campanha Scania R450 PR',
    dailyBudgetBrl: 80,
    startDate: '2026-04-01',
    endDate: '2026-04-10',
    placements: ['facebook_feed', 'instagram_reels'],
    headline: 'Scania R450 2022/2023 Revisado',
    primaryText: 'Caminhão Scania R450 único dono em Curitiba/PR pronto para trabalhar.',
    destinationType: 'whatsapp',
    destinationUrl: 'https://wa.me/5541999998888',
    adminConfirmed: false,
  });

  assert.equal(unconfirmed.ok, false);
  if (!unconfirmed.ok) {
    assert.ok(unconfirmed.error.includes('BLOQUEIO DE SEGURANÇA'));
  }

  const confirmed = validatePaidCampaignSubmission({
    truckId: SAMPLE_TRUCK.id,
    truckTitle: SAMPLE_TRUCK.titulo,
    truckPrice: SAMPLE_TRUCK.preco,
    platformId: 'meta_ads',
    campaignName: 'Campanha Scania R450 PR',
    objective: 'mensagens_whatsapp',
    estadoUf: 'PR',
    cidade: 'Curitiba',
    radiusKm: 120,
    ageMin: 25,
    ageMax: 60,
    dailyBudgetBrl: 100,
    totalBudgetBrl: 1000,
    startDate: '2026-04-01',
    endDate: '2026-04-10',
    placements: ['facebook_feed', 'instagram_reels'],
    headline: 'Scania R450 2022/2023 Revisado',
    primaryText: 'Caminhão Scania R450 único dono em Curitiba/PR pronto para trabalhar.',
    destinationType: 'whatsapp',
    destinationUrl: 'https://wa.me/5541999998888',
    adminConfirmed: true,
  });

  assert.equal(confirmed.ok, true);
  if (confirmed.ok) {
    assert.equal(confirmed.value.durationDays, 10);
    assert.equal(confirmed.value.estimatedTotalBrl, 1000);
    assert.equal(confirmed.value.adminConfirmed, true);
  }
});

test('Cálculo de orçamento estimado e os 8 status individuais obrigatórios estão definidos', () => {
  const est = calculateCampaignDurationAndEstimate('2026-05-01', '2026-05-07', 50);
  assert.equal(est.durationDays, 7);
  assert.equal(est.estimatedTotalBrl, 350);

  const requiredStatuses = [
    'preparando',
    'aguardando_aprovacao',
    'pronto_para_publicar',
    'publicado',
    'em_analise',
    'reprovado',
    'pausado',
    'erro_integracao',
  ] as const;

  for (const st of requiredStatuses) {
    assert.ok(DISTRIBUTION_STATUS_LABELS[st].label.length > 0);
  }
});

test('Segurança: Criptografia autenticada AES-256-GCM para tokens de acesso Meta no backend', async () => {
  const { encryptSecretToken, decryptSecretToken } = await import('./metaCrypto');
  const secret = 'custom-session-master-key-tests-12345';
  const originalToken = 'EAAGm0PXqBZA4BO7ZAq9KlxZB4dF3y1kL9mK3kL49a';

  const encrypted = encryptSecretToken(originalToken, secret);
  assert.ok(encrypted.startsWith('enc:v1:'));
  assert.notEqual(encrypted, originalToken);

  const decrypted = decryptSecretToken(encrypted, secret);
  assert.equal(decrypted, originalToken);

  // Payload corrompido deve falhar autenticação GCM e retornar string vazia
  const tampered = encrypted.slice(0, -6) + 'xxxxxx';
  const failed = decryptSecretToken(tampered, secret);
  assert.equal(failed, '');

  // Chave incorreta deve falhar autenticação GCM e retornar string vazia
  const wrongKey = decryptSecretToken(encrypted, 'different-secret-key-67890');
  assert.equal(wrongKey, '');
});

test('Meta Suite: Diagnóstico oficial contém WhatsApp Cloud API, Facebook Pages e Instagram Graph API', () => {
  const metaAds = MULTICHANNEL_DIAGNOSTIC_SPECS.find((s) => s.platformId === 'meta_ads');
  const fb = MULTICHANNEL_DIAGNOSTIC_SPECS.find((s) => s.platformId === 'facebook_organic');
  const ig = MULTICHANNEL_DIAGNOSTIC_SPECS.find((s) => s.platformId === 'instagram_organic');
  const wa = MULTICHANNEL_DIAGNOSTIC_SPECS.find((s) => s.platformId === 'whatsapp');

  assert.ok(metaAds, 'Meta Ads deve constar no diagnóstico');
  assert.ok(fb, 'Facebook Business deve constar no diagnóstico');
  assert.ok(ig, 'Instagram Profissional deve constar no diagnóstico');
  assert.ok(wa, 'WhatsApp Cloud API deve constar no diagnóstico');

  assert.ok(fb.officialApiName.includes('Graph API'));
  assert.ok(wa.officialApiName.includes('messages'));
  assert.ok(fb.requiredScopes.includes('pages_manage_posts'));
  assert.ok(ig.requiredScopes.includes('instagram_content_publish'));
});

