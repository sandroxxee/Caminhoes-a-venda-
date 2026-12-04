import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem } from '../types';
import {
  validatePaidAdsCampaignRequest,
  buildAdTrackingUrl,
  buildMetaProductFeedCsv,
  buildGoogleVehicleFeedCsv,
  buildRecommendedTargetingPlan,
  normalizePaidAdsAiResponse,
  formatPaidAdsBriefTxt,
  summarizeTruckForPaidAds,
  buildSmartBudgetGuidance,
  buildClickToWhatsAppKit,
  buildInstantPaidAdsPack,
  buildGoogleSearchImportCsv,
} from './paidAdsIntelligence';

const SAMPLE_TRUCK: TruckItem = {
  id: 'truck-1',
  user_id: 'u1',
  titulo: 'Volvo FH 540, "Globetrotter"',
  marca: 'Volvo',
  modelo: 'FH 540',
  ano_fabricacao: 2022,
  ano_modelo: 2023,
  preco: 680000,
  preco_fipe: 715000,
  quilometragem: 145000,
  cidade: 'Curitiba',
  estado: 'PR',
  perfil: 'caminhoes',
  tracao: '6x4',
  cambio: 'I-Shift Automático',
  descricao: 'Único dono, revisado.',
  whatsapp: '41999990000',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 250,
  visualizacoes: 250,
  cliques_whatsapp: 18,
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-10-02T10:00:00.000Z',
  imagens: [{ id: 'img1', image_url: '/img/fh540.jpg', principal: true, ordem: 1 }],
};

test('validatePaidAdsCampaignRequest accepts valid vehicles and portal campaigns and rejects invalid payloads', () => {
  const valid = validatePaidAdsCampaignRequest({
    scope: 'veiculos',
    objective: 'leads_whatsapp',
    angle: 'abaixo_fipe',
    dailyBudgetBrl: 150,
    targetStates: ['sp', 'PR', 'INVALID'],
    campaignSlug: 'Feirão Pesados Novembro',
    portalUrl: 'https://caminhoesavenda.com.br',
    vehicles: [summarizeTruckForPaidAds(SAMPLE_TRUCK)],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data.targetStates, ['SP', 'PR']);
    assert.equal(valid.data.campaignSlug, 'feirao_pesados_novembro');
    assert.equal(valid.data.dailyBudgetBrl, 150);
  }

  const missingVehicles = validatePaidAdsCampaignRequest({
    scope: 'veiculos',
    objective: 'leads_whatsapp',
    angle: 'abaixo_fipe',
    dailyBudgetBrl: 100,
    vehicles: [],
  });
  assert.equal(missingVehicles.ok, false);

  const portalCampaign = validatePaidAdsCampaignRequest({
    scope: 'portal',
    objective: 'trafego_catalogo',
    angle: 'institucional_portal',
    dailyBudgetBrl: 200,
    vehicles: [],
  });
  assert.equal(portalCampaign.ok, true);
});

test('buildAdTrackingUrl appends platform-specific UTM parameters cleanly', () => {
  const metaUrl = buildAdTrackingUrl('https://caminhoesavenda.com.br', {
    platform: 'meta',
    campaignSlug: 'Scania R450 Oferta',
    scope: 'veiculos',
    truckId: 'truck-1',
  });
  assert.match(metaUrl, /^https:\/\/caminhoesavenda\.com\.br\/caminhoes\/truck-1\?/);
  assert.match(metaUrl, /utm_source=facebook_instagram/);
  assert.match(metaUrl, /utm_medium=cpc/);
  assert.match(metaUrl, /utm_campaign=scania_r450_oferta/);

  const ytPortalUrl = buildAdTrackingUrl('https://caminhoesavenda.com.br', {
    platform: 'youtube',
    campaignSlug: 'Portal Nacional',
    scope: 'portal',
  });
  assert.match(ytPortalUrl, /utm_source=youtube_ads/);
});

test('buildMetaProductFeedCsv and buildGoogleVehicleFeedCsv format currency, availability, and escaped titles', () => {
  const metaCsv = buildMetaProductFeedCsv([SAMPLE_TRUCK], 'https://caminhoesavenda.com.br');
  assert.match(metaCsv, /^id,title,description,availability,condition,price,link,image_link,brand/);
  assert.match(metaCsv, /"Volvo FH 540, ""Globetrotter"""/);
  assert.match(metaCsv, /680000\.00 BRL/);
  assert.match(metaCsv, /in stock/);
  assert.match(metaCsv, /https:\/\/caminhoesavenda\.com\.br\/img\/fh540\.jpg/);

  const googleCsv = buildGoogleVehicleFeedCsv([SAMPLE_TRUCK], 'https://caminhoesavenda.com.br');
  assert.match(googleCsv, /^ID,Item title,Final URL,Image URL/);
  assert.match(googleCsv, /680000\.00 BRL/);
});

test('buildRecommendedTargetingPlan computes exact budget sum across all 4 platforms', () => {
  const plan = buildRecommendedTargetingPlan({
    objective: 'video_views_youtube',
    dailyBudgetBrl: 200,
    states: ['SP', 'PR', 'MG'],
    vehicleCount: 3,
  });
  const totalAllocated = plan.allocations.reduce((sum, a) => sum + a.dailyBudgetBrl, 0);
  assert.equal(totalAllocated, 200);
  assert.equal(plan.monthlyEstimateBrl, 6000);
  const yt = plan.allocations.find((a) => a.platform === 'youtube');
  assert.equal(yt?.sharePercent, 50);
  assert.equal(yt?.dailyBudgetBrl, 100);
});

test('normalizePaidAdsAiResponse enforces Google 30/90 and Meta 40/30 character limits', () => {
  const normalized = normalizePaidAdsAiResponse({
    strategySummary: {
      recommendedObjective: 'Conversas no WhatsApp',
      targetAudienceSummary: 'Caminhoneiros e transportadoras',
      abTestHookTip: 'Testar vídeo vs foto',
      conversionSetupTip: 'Instalar Pixel Meta',
    },
    metaAds: {
      primaryText: 'Volvo FH 540 revisado abaixo da FIPE.',
      primaryTextAlt: 'Chame agora no WhatsApp e agende visita.',
      headline: 'Título muito longo que ultrapassa facilmente quarenta caracteres permitidos',
      linkDescription: 'Descrição longa demais que passa de trinta chars',
      ctaButton: 'Enviar mensagem no WhatsApp',
      interests: ['Caminhões', 'Logística'],
      placements: ['Reels', 'Feed'],
    },
    youtubeAds: {
      hook0to5s: 'Procurando Volvo FH 540 abaixo da FIPE?',
      body5to20s: 'Motor revisado e documentação pronta.',
      cta20to30s: 'Clique abaixo e fale direto no WhatsApp.',
      videoTitle: 'Volvo FH 540 2023 Revisado',
      shortsTitle: 'FH 540 Abaixo da FIPE #caminhao',
      companionBannerText: 'FH 540 em Curitiba/PR',
      targetingChannelsAndKeywords: ['caminhões à venda', 'volvo fh'],
    },
    googleAds: {
      headlines: ['Este título gigantesco do Google Ads tem muito mais de trinta caracteres'],
      descriptions: [
        'Esta descrição do Google Ads foi escrita propositalmente grande demais para testar o corte automático em noventa caracteres exatos.',
      ],
      keywordsExact: ['[volvo fh 540 a venda]'],
      negativeKeywords: ['-brinquedo'],
      sitelinks: ['Ver Ficha Técnica'],
    },
    tiktokAds: {
      sparkHook: 'Olha essa oportunidade na estrada!',
      caption: 'Volvo FH 540 pronto para rodar.',
      hashtags: ['caminhoneiro', '#volvofh'],
    },
  });

  assert.ok(normalized.metaAds.headline.length <= 40);
  assert.ok(normalized.metaAds.linkDescription.length <= 30);
  assert.ok(normalized.googleAds.headlines[0].length <= 30);
  assert.ok(normalized.googleAds.descriptions[0].length <= 90);
  assert.deepEqual(normalized.tiktokAds.hashtags, ['#caminhoneiro', '#volvofh']);

  const txt = formatPaidAdsBriefTxt(
    buildRecommendedTargetingPlan({
      objective: 'leads_whatsapp',
      dailyBudgetBrl: 120,
      states: [],
      vehicleCount: 1,
    }),
    normalized,
    {
      meta: 'https://caminhoesavenda.com/m',
      youtube: 'https://caminhoesavenda.com/y',
      google: 'https://caminhoesavenda.com/g',
      tiktok: 'https://caminhoesavenda.com/t',
    }
  );
  assert.match(txt, /META ADS/);
  assert.match(txt, /YOUTUBE ADS/);
  assert.match(txt, /GOOGLE ADS/);
});

test('buildSmartBudgetGuidance avoids budget dilution on small daily spend and scales cleanly', () => {
  const low = buildSmartBudgetGuidance(45, 'leads_whatsapp');
  assert.equal(low.tier, 'focado_1_canal');
  assert.equal(low.channelSplit.length, 1);
  assert.equal(low.channelSplit[0].dailyBudgetBrl, 45);

  const mid = buildSmartBudgetGuidance(100, 'leads_whatsapp');
  assert.equal(mid.tier, 'dual_2_canais');
  assert.equal(mid.channelSplit.length, 2);
  assert.equal(
    mid.channelSplit.reduce((acc, c) => acc + c.dailyBudgetBrl, 0),
    100
  );

  const high = buildSmartBudgetGuidance(250, 'trafego_catalogo');
  assert.equal(high.tier, 'multicanal');
  assert.equal(high.channelSplit.length, 4);
});

test('buildClickToWhatsAppKit and buildInstantPaidAdsPack produce ready zero-API campaigns and Google CSV', () => {
  const summary = summarizeTruckForPaidAds(SAMPLE_TRUCK);
  const waKit = buildClickToWhatsAppKit(summary, 'https://caminhoesavenda.com.br', '41999990000');
  assert.ok(waKit.waMeTestUrl.startsWith('https://wa.me/5541999990000?text='));
  assert.equal(waKit.quickQuestions.length, 3);
  assert.match(waKit.prefilledMessage, /Volvo FH 540/);

  const pack = buildInstantPaidAdsPack({
    scope: 'veiculos',
    objective: 'leads_whatsapp',
    angle: 'abaixo_fipe',
    dailyBudgetBrl: 80,
    targetStates: ['PR'],
    campaignSlug: 'volvo-fh-pr',
    portalUrl: 'https://caminhoesavenda.com.br',
    whatsapp: '41999990000',
    vehicles: [summary],
  });
  assert.equal(pack.model, 'pronto-imediato');
  assert.ok(pack.metaAds.headline.length <= 40);
  assert.ok(pack.googleAds.headlines.length >= 4);
  assert.match(pack.metaAds.primaryText, /anunciante independente/i);

  const searchCsv = buildGoogleSearchImportCsv(
    pack.googleAds,
    'https://caminhoesavenda.com.br/caminhoes/truck-1',
    'Pesquisa Volvo FH'
  );
  assert.match(searchCsv, /^Campaign,Ad Group,Headline 1/);
  assert.match(searchCsv, /Pesquisa Volvo FH/);
});

