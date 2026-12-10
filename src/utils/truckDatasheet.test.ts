import assert from 'node:assert/strict';
import test from 'node:test';
import type { TruckItem } from '../types';
import {
  applyTitleCase,
  buildTruckDatasheetFilename,
  buildTruckDatasheetModel,
  buildTruckListingUrl,
  buildWhatsappContactUrl,
  formatWhatsappDisplay,
  generateTruckQrCodeDataUrl,
  orderTruckPhotosForDatasheet,
  resolveDatasheetTypography,
  resolveTruckDatasheetContact,
  sanitizePdfText,
} from './truckDatasheet';
import { computePhotoShowcaseLayout } from './pdfDatasheetTheme';
import { computeOfertaPhotoSlots } from './pdfOfertaTheme';
import { buildTruckListingPdfDoc } from './pdfDocuments';

const sampleTruck: TruckItem = {
  id: 'truck-actros-2651',
  user_id: 'user-vendedor-1',
  titulo: 'Mercedes-Benz Actros 2651 6x4 Teto Alto',
  marca: 'Mercedes-Benz',
  modelo: 'Actros 2651',
  ano_fabricacao: 2021,
  ano_modelo: 2022,
  preco: 620000,
  preco_fipe: 685000,
  quilometragem: 248000,
  cidade: 'Curitiba',
  estado: 'PR',
  perfil: 'caminhoes',
  carroceria: 'Cavalo Mecânico',
  tracao: '6x4',
  motor: 'OM 460 510cv',
  cambio: 'Automatizado Powershift 3',
  combustivel: 'Diesel S10',
  cor: 'Branco',
  descricao: 'Único dono, revisado em concessionária, pneus Michelin novos.',
  whatsapp: '5541999887766',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 312,
  visualizacoes: 312,
  cliques_whatsapp: 18,
  created_at: '2026-01-10T10:00:00Z',
  updated_at: '2026-01-12T10:00:00Z',
  imagens: [
    { id: 'img-2', image_url: '/img/side.jpg', principal: false, ordem: 2 },
    { id: 'img-1', image_url: '/img/front.jpg', principal: true, ordem: 1 },
    { id: 'img-3', image_url: '/img/cabin.jpg', principal: false, ordem: 3 },
    { id: 'img-4', image_url: '/img/front.jpg', principal: false, ordem: 4 }, // duplicate
  ],
};

test('buildTruckListingUrl constructs canonical direct listing URL', () => {
  assert.equal(
    buildTruckListingUrl('truck-actros-2651', 'https://meuportal.com.br/'),
    'https://meuportal.com.br/caminhoes/truck-actros-2651'
  );
  assert.equal(
    buildTruckListingUrl('truck 1', 'https://meuportal.com.br'),
    'https://meuportal.com.br/caminhoes/truck%201'
  );
});

test('orderTruckPhotosForDatasheet puts principal photo first and deduplicates URLs', () => {
  const ordered = orderTruckPhotosForDatasheet(sampleTruck);
  assert.deepEqual(ordered, ['/img/front.jpg', '/img/side.jpg', '/img/cabin.jpg']);

  const subset = orderTruckPhotosForDatasheet(sampleTruck, ['/img/cabin.jpg', '/img/front.jpg']);
  assert.deepEqual(subset, ['/img/cabin.jpg', '/img/front.jpg']);
});

test('buildTruckDatasheetModel computes specs, icons, FIPE savings and editable fields accurately', () => {
  const model = buildTruckDatasheetModel(
    sampleTruck,
    { phone: '(11) 99999-0001', email: 'contato@caminhoesavenda.com' },
    {
      baseUrl: 'https://caminhoesavenda.com',
      sellerName: 'Paraná Pesados Ltda',
    }
  );

  assert.equal(model.listingUrl, 'https://caminhoesavenda.com/caminhoes/truck-actros-2651');
  assert.equal(model.primaryPhoto, '/img/front.jpg');
  assert.deepEqual(model.galleryPhotos, ['/img/side.jpg', '/img/cabin.jpg']);
  assert.equal(model.statusLabel, 'DISPONÍVEL');
  assert.equal(model.fipeSavingsAmount, 65000);
  assert.equal(model.fipeDiscountPercent, 9);
  assert.equal(model.sellerDisplayName, 'Paraná Pesados Ltda');
  assert.equal(model.sellerDisplayPhone, '(41) 99988-7766');
  assert.equal(model.whatsappContactUrl, 'https://wa.me/5541999887766');
  assert.equal(model.headerTitle, 'Ficha Técnica do Veículo');
  assert.equal(model.vehicleTitle, sampleTruck.titulo);
  assert.equal(model.vehicleDescription, sampleTruck.descricao);
  assert.deepEqual(model.typography, {
    fontFamily: 'site',
    fontScale: 'padrao',
    titleCase: 'normal',
    themeMode: 'claro',
  });
  assert.equal(model.specRows.length, 6);
  assert.equal(model.specItems.length, 12);
  assert.equal(model.quickHighlights.length, 4);
  assert.ok(model.badgeItems.some((b) => b.icon === 'shieldCheck' && b.label === 'Cadastro Conferido'));
  assert.ok(model.specItems.some((item) => item.icon === 'zap' && item.value === 'OM 460 510cv'));
});

test('buildTruckDatasheetModel applies custom typography, dark theme and editable PDF texts', () => {
  const model = buildTruckDatasheetModel(
    sampleTruck,
    { phone: '(11) 99999-0001', email: 'contato@caminhoesavenda.com' },
    {
      customHeaderTitle: 'Proposta de Frota',
      customTitle: 'Actros 2651 Pronto para Rodar',
      customDescription: 'Manutenção preventiva em dia com laudo cautelar.',
      fontFamily: 'times',
      fontScale: 'grande',
      titleCase: 'maiusculas',
      themeMode: 'escuro',
    }
  );

  assert.equal(model.headerTitle, 'PROPOSTA DE FROTA');
  assert.equal(model.vehicleTitle, 'ACTROS 2651 PRONTO PARA RODAR');
  assert.equal(model.vehicleDescription, 'Manutenção preventiva em dia com laudo cautelar.');
  assert.deepEqual(model.typography, {
    fontFamily: 'times',
    fontScale: 'grande',
    titleCase: 'maiusculas',
    themeMode: 'escuro',
  });
  assert.equal(
    model.filename,
    'ficha-tecnica-actros-2651-pronto-para-rodar-truck-actros-2651.pdf'
  );
});

test('sanitizePdfText strips emojis and normalizes punctuation while preserving Portuguese accents', () => {
  const raw = '🚛 Caminhão “Actros” — revisão ok ✅ • ótimo estado… 🔥';
  const clean = sanitizePdfText(raw);
  assert.equal(clean, 'Caminhão "Actros" - revisão ok - ótimo estado...');
});

test('resolveDatasheetTypography and applyTitleCase handle defaults and uppercase pt-BR', () => {
  assert.deepEqual(resolveDatasheetTypography(), {
    fontFamily: 'site',
    fontScale: 'padrao',
    titleCase: 'normal',
    themeMode: 'claro',
  });
  assert.deepEqual(
    resolveDatasheetTypography({
      fontFamily: 'courier',
      fontScale: 'compacta',
      titleCase: 'maiusculas',
      themeMode: 'escuro',
    }),
    {
      fontFamily: 'courier',
      fontScale: 'compacta',
      titleCase: 'maiusculas',
      themeMode: 'escuro',
    }
  );
  assert.equal(applyTitleCase('Especificações Técnicas', 'maiusculas'), 'ESPECIFICAÇÕES TÉCNICAS');
  assert.equal(applyTitleCase('Especificações Técnicas', 'normal'), 'Especificações Técnicas');
});

test('computePhotoShowcaseLayout produces natural photographic bounds within content width for 1..5 photos', () => {
  const margin = 14;
  const contentW = 182;

  for (let count = 1; count <= 5; count++) {
    const layout = computePhotoShowcaseLayout(count, margin, 60, contentW, 70);
    assert.equal(layout.slots.length, count);
    assert.ok(layout.totalHeight > 50 && layout.totalHeight <= 76);

    for (const slot of layout.slots) {
      assert.ok(slot.x >= margin - 0.01);
      assert.ok(slot.x + slot.w <= margin + contentW + 0.1);
      assert.ok(slot.aspectRatio >= 0.95 && slot.aspectRatio <= 2.15);
    }

    if (count === 1) {
      assert.ok(layout.highlightPanel !== null);
    } else {
      assert.equal(layout.highlightPanel, null);
    }
  }
});

test('buildWhatsappContactUrl creates WhatsApp-only contact link without listing URLs', () => {
  const wa = buildWhatsappContactUrl('(41) 99988-7766');
  assert.equal(wa, 'https://wa.me/5541999887766');
  assert.ok(!wa?.includes('/caminhoes/'));
  assert.equal(buildWhatsappContactUrl('5541999887766'), 'https://wa.me/5541999887766');
  assert.equal(buildWhatsappContactUrl('123'), null);
  assert.equal(buildWhatsappContactUrl(''), null);
});

test('buildTruckDatasheetFilename generates clean slugged PDF filename', () => {
  assert.equal(
    buildTruckDatasheetFilename(sampleTruck),
    'ficha-tecnica-mercedes-benz-actros-2651-6x4-teto-alto-truck-actros-2651.pdf'
  );
});

test('formatWhatsappDisplay formats Brazilian phone numbers cleanly', () => {
  assert.equal(formatWhatsappDisplay('5541999887766'), '(41) 99988-7766');
  assert.equal(formatWhatsappDisplay('19988776655'), '(19) 98877-6655');
});

test('generateTruckQrCodeDataUrl produces valid base64 PNG QR code for WhatsApp contact URL', async () => {
  const waUrl = buildWhatsappContactUrl(sampleTruck.whatsapp);
  assert.ok(waUrl);
  const qr = await generateTruckQrCodeDataUrl(waUrl, 200);
  assert.ok(qr);
  assert.ok(qr.startsWith('data:image/png;base64,'));
  assert.ok(qr.length > 200);
});

test('buildTruckListingPdfDoc embeds official site fonts, fits standard listing on 1 page and omits listing links', async () => {
  const built = await buildTruckListingPdfDoc(
    sampleTruck,
    { phone: '(11) 99999-0001', email: 'contato@caminhoesavenda.com' },
    {
      sellerName: 'Paraná Pesados Ltda',
      fontFamily: 'site',
      themeMode: 'claro',
      includeWhatsappQr: true,
      customNotes: 'Aceita caminhão na troca mediante avaliação presencial.',
    }
  );

  assert.equal(built.isSiteFontEmbedded, true);
  assert.equal(built.pageCount, 1);

  // Verify raw PDF bytes do NOT contain any direct listing URL, clickable URI link, or raw announcement ID
  const rawPdfText = Buffer.from(built.doc.output('arraybuffer')).toString('latin1');
  assert.ok(!rawPdfText.includes('/caminhoes/truck-actros-2651'));
  assert.ok(!rawPdfText.includes('caminhoesavenda.com/caminhoes'));
  assert.ok(!rawPdfText.includes('REF. #'));
  assert.ok(!rawPdfText.includes('truck-actros-2651'));
});

test('Oferta HD layout computes exact 1+4 bento photo slots and 12 automotive commercial specs', async () => {
  const model = buildTruckDatasheetModel(
    {
      ...sampleTruck,
      descricao: 'Completo com ar-condicionado digital, direção eletro-hidráulica e suspensão pneumática.',
    },
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' }
  );

  assert.equal(model.layoutStyle, 'oferta');
  assert.equal(model.ofertaSpecItems.length, 12);
  assert.ok(model.ofertaSpecItems.some((s) => s.label === 'AR-CONDICIONADO' && s.value === 'Sim (Equipado)'));
  assert.ok(model.ofertaSpecItems.some((s) => s.label === 'DIREÇÃO' && s.value === 'Eletro-hidráulica'));
  assert.ok(model.ofertaSpecItems.some((s) => s.label === 'SUSPENSÃO' && s.value === 'Pneumática (Ar)'));

  for (let count = 1; count <= 5; count++) {
    const slots = computeOfertaPhotoSlots(count);
    assert.equal(slots.length, count);
    assert.equal(slots[0].role, 'hero');
    for (const s of slots) {
      assert.ok(s.w > 20 && s.h > 20);
      assert.ok(s.x >= 7 && s.x + s.w <= 203);
    }
  }

  // Also ensure Classic Editorial mode continues to generate cleanly on 1 page with zero IDs
  const classicBuilt = await buildTruckListingPdfDoc(
    sampleTruck,
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' },
    { layoutStyle: 'classico', themeMode: 'claro', fontFamily: 'site' }
  );
  assert.equal(classicBuilt.isSiteFontEmbedded, true);
  assert.equal(classicBuilt.pageCount, 1);
  const classicBytes = Buffer.from(classicBuilt.doc.output('arraybuffer')).toString('latin1');
  assert.ok(!classicBytes.includes('REF. #'));
  assert.ok(!classicBytes.includes('truck-actros-2651'));
});

test('Mobile image export presets compute exact pixel dimensions and asset filenames', async () => {
  const {
    DATASHEET_IMAGE_SIZE_PRESETS,
    computeExportPixelDimensions,
    buildDatasheetAssetFilename,
  } = await import('./truckDatasheetImage');

  assert.equal(DATASHEET_IMAGE_SIZE_PRESETS.length, 4);
  assert.deepEqual(computeExportPixelDimensions('stories_9_16', 'hd'), { width: 1080, height: 1920 });
  assert.deepEqual(computeExportPixelDimensions('stories_9_16', 'leve'), { width: 810, height: 1440 });
  assert.deepEqual(computeExportPixelDimensions('feed_4_5', 'ultra'), { width: 1620, height: 2025 });
  assert.deepEqual(computeExportPixelDimensions('quadrado_1_1', 'hd'), { width: 1080, height: 1080 });
  assert.equal(
    buildDatasheetAssetFilename('ficha-tecnica-actros.pdf', 'image_png', 'stories_9_16'),
    'ficha-tecnica-actros-stories_9_16.png'
  );
  assert.equal(
    buildDatasheetAssetFilename('ficha-tecnica-actros.pdf', 'image_jpg', 'feed_4_5'),
    'ficha-tecnica-actros-feed_4_5.jpg'
  );
  assert.equal(
    buildDatasheetAssetFilename('ficha-tecnica-actros.pdf', 'pdf_mobile', 'stories_9_16'),
    'ficha-tecnica-actros-mobile-stories_9_16.pdf'
  );
  assert.equal(
    buildDatasheetAssetFilename('ficha-tecnica-actros.pdf', 'pdf_a4', 'a4_portrait'),
    'ficha-tecnica-actros.pdf'
  );
});

test('Universal Visual Announcement (vitrine) adapts specs neutrally for trucks and trailers and generates clean 1-page PDF', async () => {
  const truckModel = buildTruckDatasheetModel(
    sampleTruck,
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' },
    { layoutStyle: 'vitrine' }
  );

  assert.equal(truckModel.layoutStyle, 'vitrine');
  assert.equal(truckModel.brandMonogram, 'MB');
  assert.equal(truckModel.universalSpecItems.length, 9);
  assert.ok(truckModel.universalSpecItems.some((s) => s.label === 'Marca / Modelo'));
  assert.ok(truckModel.universalSpecItems.some((s) => s.label === 'Motor / Potência' && s.value === 'OM 460 510cv'));

  const trailerTruck: TruckItem = {
    ...sampleTruck,
    id: 'carreta-randon-ls-2023',
    titulo: 'Carreta Randon Graneleira 3 Eixos LS 2023',
    marca: 'Randon',
    modelo: 'Graneleira LS',
    perfil: 'carretas',
    carroceria: 'Graneleiro',
    tracao: '3 Eixos',
    quilometragem: 0,
    motor: '',
    cambio: '',
    combustivel: '',
  };

  const trailerModel = buildTruckDatasheetModel(
    trailerTruck,
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' },
    { layoutStyle: 'vitrine' }
  );

  assert.equal(trailerModel.brandMonogram, 'RA');
  assert.equal(trailerModel.universalSpecItems.length, 9);
  assert.ok(trailerModel.universalSpecItems.some((s) => s.label === 'Implemento / Tipo' && s.value === 'Graneleiro'));
  assert.ok(trailerModel.universalSpecItems.some((s) => s.label === 'Configuração / Eixos' && s.value === '3 Eixos'));

  const vitrinePdf = await buildTruckListingPdfDoc(
    sampleTruck,
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' },
    { layoutStyle: 'vitrine', fontFamily: 'site' }
  );

  assert.equal(vitrinePdf.pageCount, 1);
  assert.ok(vitrinePdf.filename.startsWith('anuncio-visual-'));
  const rawBytes = Buffer.from(vitrinePdf.doc.output('arraybuffer')).toString('latin1');
  assert.ok(!rawBytes.includes('/caminhoes/truck-actros-2651'));
  assert.ok(!rawBytes.includes('REF. #'));
  assert.ok(!rawBytes.includes('truck-actros-2651'));
});

test('Brazilian brand intelligence detects all major national truck & trailer brands and strips duplicate brand/year from titles', async () => {
  const { detectTruckBrandKey, buildSmartVehicleTitleParts } = await import('./truckBrandEmblems');

  // Explicit + typo + model-code detection across Brazilian market
  assert.equal(detectTruckBrandKey('Mercedes-Benz', 'Actros 2651'), 'mercedes');
  assert.equal(detectTruckBrandKey('Volkswagem', '17.250'), 'volkswagen');
  assert.equal(detectTruckBrandKey('', 'FH 540 6x4'), 'volvo');
  assert.equal(detectTruckBrandKey('', 'R450 Highline'), 'scania');
  assert.equal(detectTruckBrandKey('Ford', 'Cargo 1119'), 'ford');
  assert.equal(detectTruckBrandKey('', 'Tector 240E28'), 'iveco');
  assert.equal(detectTruckBrandKey('DAF', 'XF 530'), 'daf');
  assert.equal(detectTruckBrandKey('MAN', 'TGX 28.440'), 'man');
  assert.equal(detectTruckBrandKey('Agrale', 'A10000'), 'agrale');
  assert.equal(detectTruckBrandKey('Hyundai', 'HR Baú'), 'hyundai');
  assert.equal(detectTruckBrandKey('Foton', 'Aumark S 1217'), 'foton');
  assert.equal(detectTruckBrandKey('Sinotruk', 'Howo A7'), 'sinotruk');
  assert.equal(detectTruckBrandKey('Shacman', 'X3000'), 'shacman');
  assert.equal(detectTruckBrandKey('Randon', 'Graneleira 3 Eixos'), 'randon');
  assert.equal(detectTruckBrandKey('Facchini', 'Basculante'), 'facchini');
  assert.equal(detectTruckBrandKey('Guerra', 'Sider'), 'guerra');
  assert.equal(detectTruckBrandKey('Librelato', 'Baú Frigorífico'), 'librelato');
  assert.equal(detectTruckBrandKey('Noma', 'Graneleira Titanium'), 'noma');
  assert.equal(detectTruckBrandKey('Caterpillar', '320D'), 'caterpillar');

  // Case 1: Brand + Year embedded in title must NOT repeat brand or year
  const vw = buildSmartVehicleTitleParts({
    marca: 'Volkswagen',
    modelo: '17.250',
    titulo: 'Volkswagen 17.250 4x2 2012',
    ano_fabricacao: 2012,
    ano_modelo: 2012,
  });
  assert.equal(vw.brandKey, 'volkswagen');
  assert.equal(vw.modelTitle, '17.250 4x2');
  assert.equal(vw.yearLabel, 'Ano 2012');

  // Case 2: Double year in title ("2014 | Ano 2014") collapses cleanly to single year
  const ford = buildSmartVehicleTitleParts({
    marca: 'Ford',
    modelo: 'Cargo 1119',
    titulo: 'Ford Cargo 1119 4x2 2014 | Ano 2014',
    ano_fabricacao: 2014,
    ano_modelo: 2014,
  });
  assert.equal(ford.brandKey, 'ford');
  assert.equal(ford.modelTitle, 'Cargo 1119 4x2');
  assert.equal(ford.yearLabel, 'Ano 2014');

  // Case 3: Year pair (2021/2022) stripped from modelTitle and rendered once in yearLabel
  const actros = buildSmartVehicleTitleParts({
    marca: 'Mercedes-Benz',
    modelo: 'Actros 2651',
    titulo: 'Mercedes-Benz Actros 2651 6x4 Teto Alto 2021/2022',
    ano_fabricacao: 2021,
    ano_modelo: 2022,
  });
  assert.equal(actros.brandKey, 'mercedes');
  assert.equal(actros.modelTitle, 'Actros 2651 6x4 Teto Alto');
  assert.equal(actros.yearLabel, 'Ano 2021/2022');

  // Case 4: 4-digit classic model code (Mercedes 1938) is strictly protected while real year (2002) is stripped
  const mb1938 = buildSmartVehicleTitleParts({
    marca: 'Mercedes-Benz',
    modelo: '1938 S',
    titulo: 'Mercedes-Benz 1938 S 6x2 2002',
    ano_fabricacao: 2002,
    ano_modelo: 2002,
  });
  assert.equal(mb1938.brandKey, 'mercedes');
  assert.equal(mb1938.modelTitle, '1938 S 6x2');
  assert.equal(mb1938.yearLabel, 'Ano 2002');
});

test('resolveTruckDatasheetContact prioritizes truck WhatsApp and partnerStore over portal admin profile', () => {
  const adminProfile = {
    id: 'user-admin-1',
    role: 'admin' as const,
    nome: 'Carlos Administrador',
    empresa_nome: 'Caminhões à Venda Oficial',
    telefone: '(11) 99999-0001',
    whatsapp: '5511999990001',
  };

  // Case 1: Listing posted by admin with its own real WhatsApp must NOT show (11) 99999-0001 or admin brand
  const adContact = resolveTruckDatasheetContact({
    truck: { whatsapp: '5549999362681', telefone: undefined, revenda_id: undefined },
    sellerProfile: adminProfile,
    siteSettings: { phone: '(11) 99999-9999' },
  });
  assert.equal(adContact.sellerPhone, '(49) 99936-2681');
  assert.equal(adContact.sellerName, '');
  assert.equal(adContact.source, 'truck');

  // Case 2: Linked partner dealership wins over admin profile and fills store name
  const partnerContact = resolveTruckDatasheetContact({
    truck: { whatsapp: '', telefone: '', revenda_id: 'rev-1' },
    partnerStore: {
      nome: 'Paraná Caminhões & Carretas',
      telefone: '(41) 3333-4444',
      whatsapp: '5541999887766',
    },
    sellerProfile: adminProfile,
    siteSettings: { phone: '(11) 99999-9999' },
  });
  assert.equal(partnerContact.sellerPhone, '(41) 99988-7766');
  assert.equal(partnerContact.sellerName, 'Paraná Caminhões & Carretas');
  assert.equal(partnerContact.source, 'partner');

  // Case 3: Genuine dealer/seller profile retains its store name and provides fallback phone
  const dealerContact = resolveTruckDatasheetContact({
    truck: { whatsapp: '', telefone: '', revenda_id: undefined },
    sellerProfile: {
      id: 'user-revenda-1',
      role: 'revenda',
      nome: 'Paraná Caminhões',
      empresa_nome: 'Paraná Caminhões & Carretas',
      telefone: '(41) 3333-4444',
      whatsapp: '5541999887766',
    },
    siteSettings: { phone: '(11) 99999-9999' },
  });
  assert.equal(dealerContact.sellerPhone, '(41) 99988-7766');
  assert.equal(dealerContact.sellerName, 'Paraná Caminhões & Carretas');
  assert.equal(dealerContact.source, 'seller');

  // Case 4: Falls back to siteSettings.phone when listing/partner/seller phones are empty
  const siteFallback = resolveTruckDatasheetContact({
    truck: { whatsapp: '', telefone: '', revenda_id: undefined },
    sellerProfile: null,
    siteSettings: { phone: '(11) 99999-9999' },
  });
  assert.equal(siteFallback.sellerPhone, '(11) 99999-9999');
  assert.equal(siteFallback.source, 'site');
});

test('orderTruckPhotosForDatasheet supports selecting 3 photos cleanly (1 hero + 2 extras)', () => {
  const ordered3 = orderTruckPhotosForDatasheet(sampleTruck, undefined, 3);
  assert.equal(ordered3.length, 3);
  assert.deepEqual(ordered3, ['/img/front.jpg', '/img/side.jpg', '/img/cabin.jpg']);
});

test('buildTruckDatasheetModel leaves KM blank and never outputs "Zero km / Novo" when quilometragem is 0', () => {
  const noKmTruck: TruckItem = {
    ...sampleTruck,
    titulo: 'Volkswagen 8150 Delivery 3/4 2010',
    marca: 'Volkswagen',
    modelo: '8150 Delivery',
    ano_fabricacao: 2010,
    ano_modelo: 2010,
    quilometragem: 0,
    descricao: 'Suspensão pneumática, plataforma.',
  };

  const model = buildTruckDatasheetModel(
    noKmTruck,
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' },
    { layoutStyle: 'vitrine' }
  );

  assert.equal(model.universalSpecItems.length, 9);
  assert.ok(!model.universalSpecItems.some((s) => s.label === 'Quilometragem'));
  assert.ok(!model.universalSpecItems.some((s) => /zero km/i.test(s.value)));
  assert.ok(model.universalSpecItems.some((s) => s.label === 'Localização' && s.value === 'Curitiba/PR'));

  const kmSpecItem = model.specItems.find((s) => s.label === 'Quilometragem');
  assert.equal(kmSpecItem?.value, '');

  const kmOfertaItem = model.ofertaSpecItems.find((s) => s.label === 'QUILOMETRAGEM');
  assert.equal(kmOfertaItem?.value, '');

  assert.equal(model.quickHighlights.length, 4);
  assert.ok(!model.quickHighlights.some((s) => /zero km/i.test(s.value)));
});

test('buildTruckDatasheetModel and buildTruckListingPdfDoc support layoutStyle "oportunidade3d" with optional price/badges', async () => {
  const model = buildTruckDatasheetModel(
    sampleTruck,
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' },
    {
      layoutStyle: 'oportunidade3d',
      includePrice: false,
      includeYearBadge: true,
      includeSpecsBadges: true,
      includeOpportunityBadge: true,
      customHeroHighlightTop: 'Oportunidade de Negócio em Mãos',
    }
  );

  assert.equal(model.layoutStyle, 'oportunidade3d');

  const pdfResult = await buildTruckListingPdfDoc(
    sampleTruck,
    { phone: '(49) 99936-2681', email: 'contato@caminhoesavenda.com' },
    {
      layoutStyle: 'oportunidade3d',
      includePrice: false,
    }
  );
  assert.equal(pdfResult.pageCount, 1);
});

test('buildLocalSticker3DPlan parses natural-language commands into 3D sticker fields and PT/EN master prompts', async () => {
  const { buildLocalSticker3DPlan } = await import('./sticker3dPromptEngine');

  const scaniaPlan = buildLocalSticker3DPlan(
    {
      marca: 'Scania',
      modelo: 'T 113 H 360',
      ano_fabricacao: 1996,
      ano_modelo: 1996,
      preco: 178000,
    },
    'Estilo Scania 113H Bicuda Clássico, mecânica ok trabalhando, valor R$ 178.000,00'
  );

  assert.equal(scaniaPlan.stickers.brandLine, 'SCANIA');
  assert.equal(scaniaPlan.stickers.modelLine, 'T 113 H 360');
  assert.equal(scaniaPlan.stickers.modelTag, 'BICUDA · CLÁSSICO');
  assert.equal(scaniaPlan.stickers.pill1, 'ANO: 1996 / 1996');
  assert.equal(scaniaPlan.stickers.includePrice, true);
  assert.ok(scaniaPlan.masterPromptPt.includes('SCANIA T 113 H 360'));
  assert.ok(scaniaPlan.masterPromptEn.includes('3D die-cut embossed vinyl stickers'));
  assert.ok(scaniaPlan.howToGuide.includes('Oportunidade 3D'));

  const noPricePlan = buildLocalSticker3DPlan(
    {
      marca: 'Volvo',
      modelo: 'FH 540',
      ano_fabricacao: 2022,
      ano_modelo: 2023,
    },
    'Deixe sem valor numérico, só sob consulta e luz quente pôr do sol'
  );
  assert.equal(noPricePlan.stickers.includePrice, false);
  assert.equal(noPricePlan.stickers.photoFilterPreset, 'warm_sunset');
});

