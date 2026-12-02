import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CREATIVE_FORMATS,
  CREATIVE_THEMES,
  MAX_CREATIVE_PHOTOS,
  REELS_TRANSITIONS,
  REELS_MOTIONS,
  REELS_TEXT_ANIMS,
  REELS_QUALITIES,
  REELS_DURATIONS,
  DEFAULT_BRAND_STICKER_LOGO_URL,
  reorderPhotoList,
  dedupePosterSpecItems,
  buildDefaultCreativeConfig,
  buildLocalCreativeCaptions,
  buildCreativeFilename,
  validateCreativeStudioAiRequest,
  computeReelsPlaybackState,
  splitBrandWordmark,
  splitHeadlineAndYear,
  splitImpactHeadline,
  parseSpecCardItem,
  splitPriceDisplay,
  getPhotoAdjustment,
  withUpdatedPhotoAdjustment,
} from './socialCreativeStudio';
import {
  buildLocalCreativeStudioPack,
  extractLocalListingFields,
  buildLocalPaidAdsCampaign,
  buildLocalPromoKitCaptions,
  buildLocalTruckDescription,
} from './localSmartEngine';
import {
  computeFocusFromRgbaGrid,
  computeSmartCropRect,
} from './smartPhotoFraming';
import type { TruckItem } from '../types';

const SAMPLE_TRUCK: TruckItem = {
  id: 'sb-123',
  user_id: 'owner-1',
  titulo: 'Scania R450 Highline 6x2',
  marca: 'Scania',
  modelo: 'R450 Highline',
  ano_fabricacao: 2021,
  ano_modelo: 2022,
  preco: 580000,
  preco_fipe: 615000,
  quilometragem: 240000,
  cidade: 'Chapecó',
  estado: 'SC',
  perfil: 'caminhoes',
  tracao: '6x2',
  carroceria: 'Cavalo Mecânico',
  descricao: 'Único dono, revisado em concessionária.',
  whatsapp: '49999362681',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 140,
  visualizacoes: 140,
  cliques_whatsapp: 12,
  created_at: '2026-06-01T00:00:00Z',
  updated_at: '2026-06-01T00:00:00Z',
  imagens: [
    { id: 'img-1', image_url: 'https://example.supabase.co/storage/v1/object/public/truck-images/1.jpg', principal: true, ordem: 1 },
    { id: 'img-2', image_url: 'https://example.supabase.co/storage/v1/object/public/truck-images/2.jpg', principal: false, ordem: 2 },
    { id: 'img-3', image_url: 'https://example.supabase.co/storage/v1/object/public/truck-images/3.jpg', principal: false, ordem: 3 },
  ],
};

test('CREATIVE_FORMATS includes Status/Reels 9:16, Instagram 1:1, Feed 4:5, and WhatsApp 16:9 and 2 themes', () => {
  const ids = CREATIVE_FORMATS.map((f) => f.id);
  assert.deepEqual(ids, ['status-reels', 'insta-square', 'insta-portrait', 'whatsapp-wide']);
  assert.ok(CREATIVE_THEMES.length === 4);
  assert.equal(CREATIVE_THEMES[0].id, 'showroom-obsidian');
  assert.ok(CREATIVE_THEMES.some((t) => t.id === 'estudio-livre'));
  assert.equal(MAX_CREATIVE_PHOTOS, 8);
  assert.equal(REELS_TRANSITIONS.length, 4);
  assert.equal(REELS_MOTIONS.length, 5);
  assert.ok(
    REELS_MOTIONS.some(
      (m) => m.id === 'parallax-3d' && m.label === 'Profundidade 3D (Parallax 2.5D)'
    )
  );
  assert.deepEqual(REELS_DURATIONS, [6, 9, 12, 15, 20]);
});

test('buildDefaultCreativeConfig maps truck specs, FIPE savings, photos, default theme, and Reels scenes accurately', () => {
  const cfg = buildDefaultCreativeConfig(SAMPLE_TRUCK, {
    brandName: 'Sul Pesados',
    baseUrl: 'https://portal.exemplo.com',
  });
  assert.equal(cfg.format, 'status-reels');
  assert.equal(cfg.theme, 'showroom-obsidian');
  assert.equal(cfg.brandName, 'Sul Pesados');
  assert.equal(cfg.kicker, 'ABAIXO DA FIPE');
  assert.match(cfg.priceText, /580\.000/);
  assert.match(cfg.fipeCompareText, /35\.000 abaixo da FIPE/);
  assert.equal(cfg.selectedPhotoUrls.length, 3);
  assert.equal(cfg.reelsScenes.length, 4);
  assert.equal(cfg.reelsPhotoMode, 'multi');
  assert.equal(cfg.reelsTransition, 'fade');
  assert.equal(cfg.reelsMotion, 'ken-burns');
  assert.equal(cfg.reelsTextAnim, 'dinamico');
  assert.equal(cfg.reelsShowReflections, true);
  assert.equal(cfg.reelsShowSceneCaption, true);
  assert.equal(cfg.reelsShowPhotoCounter, true);
  assert.equal(cfg.whatsapp, '(49) 99936-2681');
  assert.equal(cfg.listingUrl, 'https://portal.exemplo.com/caminhoes/sb-123');
});

test('computeReelsPlaybackState handles multi-photo sequences up to 8 photos, smooth transitions, and clean final slide without wrap flash', () => {
  const baseCfg = {
    reelsPhotoMode: 'multi' as const,
    reelsTransition: 'slide-left' as const,
    reelsMotion: 'pan' as const,
    reelsShowSceneCaption: true,
    reelsShowPhotoCounter: true,
    reelsScenes: ['Cena 1', 'Cena 2', 'Cena 3', 'Cena 4', 'Cena 5', 'Cena 6'],
    headline: 'Scania R450 Highline 6x2',
  };

  // Start of 6-photo Reels
  const s0 = computeReelsPlaybackState(0.05, baseCfg, 6);
  assert.equal(s0.slideCount, 6);
  assert.equal(s0.photoIndex, 0);
  assert.equal(s0.nextPhotoIndex, 1);
  assert.equal(s0.transitionProgress, 0);
  assert.equal(s0.photoCounterLabel, 'Foto 1/6');
  assert.equal(s0.sceneCaption, 'Cena 1');
  assert.equal(s0.transitionType, 'slide-left');
  assert.equal(s0.motionType, 'pan');

  // Inside transition window near end of slide 1 (progress = 0.91 / 6 = 0.15166)
  const sTrans = computeReelsPlaybackState(0.91 / 6, baseCfg, 6);
  assert.equal(sTrans.photoIndex, 0);
  assert.equal(sTrans.nextPhotoIndex, 1);
  assert.ok(sTrans.transitionProgress > 0 && sTrans.transitionProgress < 1);

  // Near end of final photo (6th): must NOT transition back to photo 0
  const sLast = computeReelsPlaybackState(0.99, baseCfg, 6);
  assert.equal(sLast.photoIndex, 5);
  assert.equal(sLast.nextPhotoIndex, 5);
  assert.equal(sLast.transitionProgress, 0);
  assert.equal(sLast.photoCounterLabel, 'Foto 6/6');
  assert.equal(sLast.sceneCaption, 'Cena 6');
});

test('computeReelsPlaybackState locks onto 1 photo in single mode and respects caption/counter toggles', () => {
  const singleCfg = {
    reelsPhotoMode: 'single' as const,
    reelsTransition: 'wipe' as const,
    reelsMotion: 'static' as const,
    reelsShowSceneCaption: true,
    reelsShowPhotoCounter: true,
    reelsScenes: ['Oferta Especial', 'Pronto para Rodar'],
    headline: 'VW 17250 4x2',
  };

  // Even when 5 photos are loaded, single mode always keeps photoIndex 0 and no counter/transition
  const mid = computeReelsPlaybackState(0.75, singleCfg, 5);
  assert.equal(mid.photoIndex, 0);
  assert.equal(mid.nextPhotoIndex, 0);
  assert.equal(mid.transitionProgress, 0);
  assert.equal(mid.photoCounterLabel, undefined);
  assert.equal(mid.slideCount, 2);
  assert.equal(mid.slideIndex, 1);
  assert.equal(mid.sceneCaption, 'Pronto para Rodar');
  assert.equal(mid.motionType, 'static');

  // With scene captions hidden in single mode: 1 continuous slide and no caption
  const noCap = computeReelsPlaybackState(
    0.5,
    { ...singleCfg, reelsShowSceneCaption: false },
    5
  );
  assert.equal(noCap.slideCount, 1);
  assert.equal(noCap.sceneCaption, undefined);
  assert.equal(noCap.photoCounterLabel, undefined);

  // Multi mode with counter hidden
  const noCounter = computeReelsPlaybackState(
    0.5,
    { ...singleCfg, reelsPhotoMode: 'multi', reelsShowPhotoCounter: false },
    4
  );
  assert.equal(noCounter.slideCount, 4);
  assert.equal(noCounter.photoCounterLabel, undefined);
});

test('Concessionária Premium helpers split brand wordmark, impact headline, spec icons, and price cleanly', () => {
  assert.deepEqual(splitBrandWordmark('Caminhões à Venda'), {
    line1: 'Caminhões',
    line2: 'à Venda',
  });
  assert.deepEqual(splitBrandWordmark('Sul Pesados'), {
    line1: 'Sul',
    line2: 'Pesados',
  });

  assert.deepEqual(splitHeadlineAndYear('Volkswagen 17250 4x2 – Ano 2012', ['Ano 2012']), {
    mainTitle: 'Volkswagen 17250 4x2',
    yearLine: 'Ano 2012',
  });
  assert.deepEqual(splitImpactHeadline('Volkswagen 17250 4x2 – Ano 2012', ['Ano 2012']), {
    brandLine: 'Volkswagen',
    modelHighlight: '17250',
    tractionSuffix: '4x2',
    yearLine: 'Ano 2012',
  });
  assert.deepEqual(splitImpactHeadline('Mercedes-Benz Actros 2651 6x4', ['Ano 2023']), {
    brandLine: 'Mercedes-Benz',
    modelHighlight: 'Actros 2651',
    tractionSuffix: '6x4',
    yearLine: 'Ano 2023',
  });

  assert.deepEqual(parseSpecCardItem('Motor Cummins'), { icon: 'engine', label: 'Motor', value: 'Cummins' });
  assert.deepEqual(parseSpecCardItem('Ano 2012'), { icon: 'calendar', label: 'Ano', value: '2012' });
  assert.deepEqual(parseSpecCardItem('Tração 4x2'), { icon: 'gear', label: 'Tração', value: '4x2' });
  assert.deepEqual(parseSpecCardItem('Tanque Diesel'), { icon: 'tank', label: 'Tanque', value: 'Diesel' });
  assert.deepEqual(parseSpecCardItem('Manual'), { icon: 'axle', value: 'Manual' });
  assert.deepEqual(parseSpecCardItem('IJUI/RS'), { icon: 'location', label: 'Ijui', value: 'RS' });
  assert.deepEqual(parseSpecCardItem('Sao jose do cedro/SC'), {
    icon: 'location',
    label: 'Sao Jose do Cedro',
    value: 'SC',
  });
  assert.deepEqual(parseSpecCardItem('240.000 km'), { icon: 'speed', label: 'KM', value: '240.000' });
  assert.deepEqual(parseSpecCardItem('/RS'), { icon: 'location', value: 'RS' });

  assert.deepEqual(splitPriceDisplay('R$ 270.000'), { prefix: 'R$', amount: '270.000' });
  assert.deepEqual(splitPriceDisplay('Sob consulta'), { prefix: '', amount: 'Sob consulta' });
});

test('buildLocalCreativeCaptions generates tailored copy for WhatsApp, Instagram Feed, and Reels/Status', () => {
  const cfg = buildDefaultCreativeConfig(SAMPLE_TRUCK);
  const captions = buildLocalCreativeCaptions(SAMPLE_TRUCK, cfg);
  assert.match(captions.whatsapp, /\*Scania R450 Highline 6x2\*/);
  assert.match(captions.instagramFeed, /#scania/);
  assert.match(captions.reelsStatus, /Status/i);
});

test('buildCreativeFilename normalizes accents and includes format id', () => {
  const name = buildCreativeFilename(SAMPLE_TRUCK, 'insta-square', 'png');
  assert.equal(name, 'arte-insta-square-scania-r450-highline-6x2-2022.png');
});

test('validateCreativeStudioAiRequest validates required title and clamps fields safely', () => {
  assert.equal(validateCreativeStudioAiRequest({}).ok, false);
  const ok = validateCreativeStudioAiRequest({
    objective: 'abaixo-fipe',
    title: 'Volvo FH 540 6x4',
    brand: 'Volvo',
    model: 'FH 540',
    yearText: '2023/2023',
    priceText: 'R$ 790.000',
    cityState: 'Curitiba/PR',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.objective, 'abaixo-fipe');
    assert.equal(ok.data.title, 'Volvo FH 540 6x4');
  }
});

test('reorderPhotoList moves items forward and backward cleanly without mutating the source array', () => {
  const photos = ['p1.jpg', 'p2.jpg', 'p3.jpg', 'p4.jpg'];
  assert.deepEqual(reorderPhotoList(photos, 0, 2), ['p2.jpg', 'p3.jpg', 'p1.jpg', 'p4.jpg']);
  assert.deepEqual(reorderPhotoList(photos, 3, 1), ['p1.jpg', 'p4.jpg', 'p2.jpg', 'p3.jpg']);
  assert.deepEqual(reorderPhotoList(photos, 1, 1), ['p1.jpg', 'p2.jpg', 'p3.jpg', 'p4.jpg']);
  assert.deepEqual(reorderPhotoList(photos, -1, 2), ['p1.jpg', 'p2.jpg', 'p3.jpg', 'p4.jpg']);
  assert.deepEqual(reorderPhotoList(photos, 0, 99), ['p1.jpg', 'p2.jpg', 'p3.jpg', 'p4.jpg']);
  // Original array remains untouched
  assert.deepEqual(photos, ['p1.jpg', 'p2.jpg', 'p3.jpg', 'p4.jpg']);
});

test('REELS_TEXT_ANIMS and computeReelsPlaybackState propagate textAnim and showReflections settings', () => {
  assert.equal(REELS_TEXT_ANIMS.length, 4);
  const st = computeReelsPlaybackState(
    0.3,
    {
      reelsPhotoMode: 'multi',
      reelsTransition: 'zoom-cut',
      reelsMotion: 'ken-burns',
      reelsTextAnim: 'urgencia',
      reelsShowReflections: false,
      reelsShowSceneCaption: true,
      reelsShowPhotoCounter: true,
      reelsScenes: ['Oferta', 'Revisado'],
      headline: 'Scania R450',
    },
    3
  );
  assert.equal(st.textAnim, 'urgencia');
  assert.equal(st.showReflections, false);

  const defaults = computeReelsPlaybackState(
    0.1,
    {
      reelsPhotoMode: 'multi',
      reelsTransition: 'fade',
      reelsMotion: 'ken-burns',
      reelsShowSceneCaption: true,
      reelsShowPhotoCounter: true,
      reelsScenes: ['Oferta'],
      headline: 'Scania R450',
    },
    2
  );
  assert.equal(defaults.textAnim, 'dinamico');
  assert.equal(defaults.showReflections, true);
});

test('localSmartEngine powers Creative Studio, listing extraction, PromoKit, and Paid Ads without any AI key', () => {
  const pack = buildLocalCreativeStudioPack({
    objective: 'abaixo-fipe',
    title: 'Volvo FH 540 6x4 Globetrotter',
    brand: 'Volvo',
    model: 'FH 540',
    yearText: '2022/2023',
    priceText: 'R$ 740.000',
    fipeText: 'R$ 780.000',
    kmText: '180.000 km',
    traction: '6x4',
    bodyType: 'Cavalo Mecânico',
    cityState: 'Curitiba/PR',
    whatsapp: '(41) 99888-7766',
  });
  assert.equal(pack.model, 'motor-local');
  assert.ok(pack.kicker.length > 0);
  assert.ok(pack.headline.length > 0);
  assert.equal(pack.specChips.length, 4);
  assert.equal(pack.reelsScenes.length, 4);
  assert.ok(pack.captions.whatsapp.includes('Volvo'));

  const extracted = extractLocalListingFields(
    'Vendo Scania R450 2021/2022 6x2 cavalo mecânico com 210.000 km em Chapecó/SC por R$ 585.000. Contato (49) 99936-2681.'
  );
  assert.equal(extracted.marca, 'Scania');
  assert.equal(extracted.ano_fabricacao, 2021);
  assert.equal(extracted.ano_modelo, 2022);
  assert.equal(extracted.tracao, '6x2');
  assert.equal(extracted.preco, 585000);
  assert.equal(extracted.quilometragem, 210000);
  assert.equal(extracted.estado, 'SC');

  const promo = buildLocalPromoKitCaptions({
    tone: 'oferta',
    title: 'VW Constellation 17250 4x2',
    priceText: 'R$ 270.000',
    subtitle: 'Ano 2012 · Ijuí/RS · Tração 4x2',
    whatsapp: '(49) 99936-2681',
  });
  assert.equal(promo.model, 'motor-local');
  assert.ok(promo.whatsapp.readyToPaste.includes('270.000'));
  assert.ok(promo.instagram.readyToPaste.includes('#'));

  const ads = buildLocalPaidAdsCampaign({
    scope: 'veiculos',
    objective: 'leads_whatsapp',
    angle: 'abaixo_fipe',
    dailyBudgetBrl: 100,
    targetStates: ['SC', 'PR', 'RS'],
    campaignSlug: 'scania-r450-sul',
    portalUrl: 'https://caminhoesavenda.com',
    whatsapp: '(49) 99936-2681',
    vehicles: [
      {
        id: 'truck-1',
        titulo: 'Scania R450 Highline',
        marca: 'Scania',
        modelo: 'R450',
        ano: '2021/2022',
        preco: 580000,
        quilometragem: 240000,
        cidadeEstado: 'Chapecó/SC',
        tracao: '6x2',
      },
    ],
  });
  assert.equal(ads.model, 'motor-local');
  assert.ok(ads.metaAds.primaryText.includes('Scania'));
  assert.ok(ads.googleAds.headlines.length >= 3);
  assert.ok(ads.tiktokAds.caption.includes('Scania'));

  const desc = buildLocalTruckDescription('Mercedes Actros 2651 6x4 2022 revisado único dono');
  assert.ok(desc.length > 60);
});

test('dedupePosterSpecItems strips repeated Ano and Tração already shown in the title block and prevents filename year duplication', () => {
  const headlineParts = splitImpactHeadline('Ford Cargo 1317 4x2 – Ano 2006', ['Ano 2006']);
  const deduped = dedupePosterSpecItems(
    ['Ano 2006', 'Tração 4X2', 'Chassis', 'Sao jose do cedro/SC'],
    headlineParts
  );
  assert.equal(
    deduped.some((s) => /2006/i.test(s)),
    false,
    'Must not repeat Ano 2006 in right-side spec strip'
  );
  assert.equal(
    deduped.some((s) => /4x2/i.test(s)),
    false,
    'Must not repeat Tração 4X2 in right-side spec strip'
  );
  assert.ok(deduped.includes('Chassis'));
  assert.ok(deduped.includes('Sao jose do cedro/SC'));
  assert.ok(deduped.length >= 3);

  assert.deepEqual(splitBrandWordmark('Caminhões à Venda Oficial'), {
    line1: 'Caminhões',
    line2: 'à Venda Oficial',
  });

  const fname = buildCreativeFilename(
    { id: '1', titulo: 'Ford Cargo 1317 4x2 Ano 2006', ano_modelo: 2006 },
    'status-reels',
    'png'
  );
  assert.equal(fname, 'arte-status-reels-ford-cargo-1317-4x2-ano-2006.png');

  assert.equal(REELS_QUALITIES[0].id, 'fullhd');
  assert.equal(REELS_QUALITIES[0].width, 1080);
  assert.equal(REELS_QUALITIES[0].height, 1920);
  assert.ok(REELS_QUALITIES[0].bitrate >= 10_000_000);
  assert.equal(DEFAULT_BRAND_STICKER_LOGO_URL, '/assets/brand-logo-3d-sticker.png');
});

test('all Minimalist Premium themes have distinct metadata, clean spec filtering, and renderer exports', async () => {
  const minimalistModule = await import('./themes/minimalistPremiumRenderer');
  const emblemsModule = await import('./truckBrandEmblems');
  assert.equal(typeof minimalistModule.drawMinimalistPremiumPoster, 'function');
  assert.equal(typeof minimalistModule.hitTestMinimalistElement, 'function');
  assert.equal(typeof minimalistModule.selectMinimalistSpecs, 'function');

  // Clichés like Diesel S10, Revisado, Documentação OK must be stripped
  const filteredSpecs = minimalistModule.selectMinimalistSpecs(
    ['Diesel S10', 'Revisado', 'Documentação OK', '240.000 km', '6x2', 'Chapecó/SC', 'Cavalo Mecânico'],
    { brandLine: 'Scania', modelHighlight: 'R450 Highline', tractionSuffix: '6x2', yearLine: 'Ano 2022' },
    3
  );
  assert.equal(filteredSpecs.some((s) => /diesel|revisado|doc/i.test(s)), false);
  assert.deepEqual(filteredSpecs, ['240.000 km', 'Chapecó/SC', 'Cavalo Mecânico']);

  assert.equal(emblemsModule.detectTruckBrandKey('', 'VM 330 Silo'), 'volvo');
  assert.equal(emblemsModule.detectTruckBrandKey('', 'R450 Highline'), 'scania');
  assert.equal(emblemsModule.detectTruckBrandKey('', '17250 Tanque'), 'volkswagen');
  assert.equal(emblemsModule.detectTruckBrandKey('', 'Cargo 2429'), 'ford');
  assert.equal(emblemsModule.detectTruckBrandKey('', 'Tector 240E28'), 'iveco');
  assert.equal(emblemsModule.detectTruckBrandKey('', 'Actros 2651'), 'mercedes');
  assert.equal(emblemsModule.detectTruckBrandKey('', 'TGX 28.440'), 'man');

  const expectedIds = [
    'showroom-obsidian',
    'galeria-branca',
    'assinatura-grafite',
    'estudio-livre',
  ];
  assert.deepEqual(
    CREATIVE_THEMES.map((t) => t.id),
    expectedIds
  );
  assert.equal(new Set(CREATIVE_THEMES.map((t) => t.description)).size, 4);
  assert.deepEqual(
    CREATIVE_THEMES.filter((t) => t.isLight).map((t) => t.id),
    ['galeria-branca']
  );
});

test('parseSpecCardItem maps every truck implement (Tanque, Baú, Sider, Frigorífico, Carroceria, Caçamba, Chassi, Cavalo, Prancha, Munck) and Diesel to exact icons, and Diesel always appears in specs', () => {
  assert.equal(parseSpecCardItem('Tanque').icon, 'tank');
  assert.equal(parseSpecCardItem('Baú').icon, 'box');
  assert.equal(parseSpecCardItem('Baú Seco').icon, 'box');
  assert.equal(parseSpecCardItem('Sider').icon, 'sider');
  assert.equal(parseSpecCardItem('Baú Frigorífico').icon, 'reefer');
  assert.equal(parseSpecCardItem('Carroceria').icon, 'flatbed');
  assert.equal(parseSpecCardItem('Grade Baixa').icon, 'flatbed');
  assert.equal(parseSpecCardItem('Graneleira').icon, 'flatbed');
  assert.equal(parseSpecCardItem('Caçamba').icon, 'tipper');
  assert.equal(parseSpecCardItem('Basculante').icon, 'tipper');
  assert.equal(parseSpecCardItem('Chassi').icon, 'chassis');
  assert.equal(parseSpecCardItem('Cavalo Mecânico').icon, 'tractor');
  assert.equal(parseSpecCardItem('Prancha').icon, 'ramp');
  assert.equal(parseSpecCardItem('Munck').icon, 'crane');
  assert.equal(parseSpecCardItem('Diesel').icon, 'fuel');

  const cfg = buildDefaultCreativeConfig(SAMPLE_TRUCK);
  assert.equal(cfg.specItems[0], 'Cavalo Mecânico');
  assert.equal(cfg.specItems[1], 'Diesel');

  const headlineParts = splitImpactHeadline('Volkswagen 24.280 6x2 – Ano 2019', ['Ano 2019']);
  const deduped = dedupePosterSpecItems(
    ['Baú Sider', '240.000 km', 'Manual', 'Chapecó/SC'],
    headlineParts
  );
  assert.ok(deduped.includes('Baú Sider'));
  assert.ok(deduped.includes('Diesel'), 'Diesel must always be present in poster specs');
  assert.ok(deduped.includes('Chapecó/SC'));
  assert.equal(deduped.length, 4);
});

test('smartPhotoFraming locates off-center truck subjects and protects portrait thumbnails with studio-backdrop contain', () => {
  // Synthetic 40x30 RGBA grid: uniform blue sky top, uniform gray ground bottom,
  // and a bright high-contrast checkered truck cab block positioned in the right-lower quadrant
  const w = 40;
  const h = 30;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isSky = y < h / 2;
      data[idx] = isSky ? 120 : 95;
      data[idx + 1] = isSky ? 175 : 98;
      data[idx + 2] = isSky ? 235 : 102;
      data[idx + 3] = 255;

      // High-contrast vehicle mass centered around x=28..35 (nx ~ 0.78), y=16..24 (ny ~ 0.67)
      if (x >= 26 && x <= 35 && y >= 15 && y <= 24) {
        const checker = (x + y) % 2 === 0;
        data[idx] = checker ? 250 : 20;
        data[idx + 1] = checker ? 220 : 25;
        data[idx + 2] = checker ? 40 : 30;
      }
    }
  }

  const focus = computeFocusFromRgbaGrid(data, w, h);
  assert.equal(focus.analyzed, true);
  assert.ok(focus.focusX > 0.62, `Expected focusX shifted right toward subject, got ${focus.focusX}`);
  assert.ok(focus.focusY > 0.56, `Expected focusY shifted down toward subject, got ${focus.focusY}`);

  // Wide photo (1600x900) inside square thumbnail (300x300): ratioMismatch = 1.77 -> cover if hero,
  // or let's test cover mode with 1200x900 (4:3) into 330x210 (1.57:1): ratioMismatch = 1.18 -> cover
  const centeredCover = computeSmartCropRect(
    1200,
    900,
    330,
    210,
    { focusX: 0.7, focusY: 0.7, analyzed: true },
    { role: 'thumbnail' }
  );
  assert.equal(centeredCover.mode, 'cover');
  // Since focusY is 0.7 (lower in photo), sy must shift downward compared to symmetric center crop
  const symmetricSy = (900 - centeredCover.sh) / 2;
  assert.ok(
    centeredCover.sy > symmetricSy,
    `Expected sy (${centeredCover.sy}) > symmetricSy (${symmetricSy}) for lower-focused subject`
  );

  // Portrait truck photo (900x1600) inside wide golden thumbnail (330x204): ratioMismatch ~ 2.88 -> contain-backdrop
  const portraitThumb = computeSmartCropRect(
    900,
    1600,
    330,
    204,
    { focusX: 0.5, focusY: 0.5, analyzed: true },
    { role: 'thumbnail' }
  );
  assert.equal(portraitThumb.mode, 'contain-backdrop');
  assert.equal(portraitThumb.sx, 0);
  assert.equal(portraitThumb.sy, 0);
  assert.ok(portraitThumb.dx > 0, 'Portrait truck photo must be horizontally centered inside wide frame');

  // Explicit zoom-out (zoom < 0.995) switches to contain-backdrop and preserves pan offsets
  const zoomedOutHero = computeSmartCropRect(
    1200,
    900,
    1080,
    810,
    { focusX: 0.5, focusY: 0.5, analyzed: true },
    { role: 'hero', zoom: 0.78, nudgeX: 0.12, nudgeY: -0.08 }
  );
  assert.equal(zoomedOutHero.mode, 'contain-backdrop');
  assert.ok(zoomedOutHero.dw < 1080 && zoomedOutHero.dh < 810, 'Zoomed-out photo should sit cleanly inside frame');
  assert.ok(zoomedOutHero.dx > (1080 - zoomedOutHero.dw) / 2, 'Positive nudgeX shifts zoomed-out photo right');
  assert.ok(zoomedOutHero.dy < (810 - zoomedOutHero.dh) / 2, 'Negative nudgeY shifts zoomed-out photo up');
});

test('per-photo adjustment helpers track cover and secondary photos independently by URL', () => {
  const baseCfg = buildDefaultCreativeConfig(SAMPLE_TRUCK);
  const coverUrl = baseCfg.selectedPhotoUrls[0];
  const thirdUrl = baseCfg.selectedPhotoUrls[2];

  // Updating cover (index 0) syncs both photoAdjustments[coverUrl] and legacy photoZoom/offset fields
  const withCoverZoomOut = withUpdatedPhotoAdjustment(baseCfg, coverUrl, {
    zoom: 0.82,
    offsetX: -0.1,
    offsetY: 0.05,
  });
  assert.deepEqual(getPhotoAdjustment(withCoverZoomOut, coverUrl, 0), {
    zoom: 0.82,
    offsetX: -0.1,
    offsetY: 0.05,
  });
  assert.equal(withCoverZoomOut.photoZoom, 0.82);
  assert.equal(withCoverZoomOut.photoOffsetX, -0.1);
  assert.equal(withCoverZoomOut.photoOffsetY, 0.05);

  // Updating secondary photo (index 2) keeps cover fields intact and stores URL-keyed adjustment
  const withThirdZoomIn = withUpdatedPhotoAdjustment(withCoverZoomOut, thirdUrl, {
    zoom: 1.55,
    offsetX: 0.22,
    offsetY: -0.14,
  });
  assert.deepEqual(getPhotoAdjustment(withThirdZoomIn, thirdUrl, 2), {
    zoom: 1.55,
    offsetX: 0.22,
    offsetY: -0.14,
  });
  assert.equal(withThirdZoomIn.photoZoom, 0.82);
  assert.deepEqual(getPhotoAdjustment(withThirdZoomIn, coverUrl, 0), {
    zoom: 0.82,
    offsetX: -0.1,
    offsetY: 0.05,
  });
});
