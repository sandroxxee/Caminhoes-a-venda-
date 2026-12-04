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
  sanitizePdfText,
} from './truckDatasheet';
import { computePhotoShowcaseLayout } from './pdfDatasheetTheme';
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

  // Verify raw PDF bytes do NOT contain any direct listing URL or clickable URI link to /caminhoes/
  const rawPdfText = Buffer.from(built.doc.output('arraybuffer')).toString('latin1');
  assert.ok(!rawPdfText.includes('/caminhoes/truck-actros-2651'));
  assert.ok(!rawPdfText.includes('caminhoesavenda.com/caminhoes'));
});
