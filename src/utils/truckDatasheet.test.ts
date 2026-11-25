import assert from 'node:assert/strict';
import test from 'node:test';
import type { TruckItem } from '../types';
import {
  buildTruckDatasheetFilename,
  buildTruckDatasheetModel,
  buildTruckListingUrl,
  formatWhatsappDisplay,
  generateTruckQrCodeDataUrl,
  orderTruckPhotosForDatasheet,
} from './truckDatasheet';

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

test('buildTruckDatasheetModel computes specs, FIPE savings, photos and URLs accurately', () => {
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
  assert.equal(model.specRows.length, 6);
  assert.ok(model.specRows.some((row) => row[2] === 'Motor / Potência' && row[3] === 'OM 460 510cv'));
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

test('generateTruckQrCodeDataUrl produces valid base64 PNG QR code for listing URL', async () => {
  const url = buildTruckListingUrl(sampleTruck.id, 'https://caminhoesavenda.com');
  const qr = await generateTruckQrCodeDataUrl(url, 240);
  assert.ok(qr);
  assert.ok(qr.startsWith('data:image/png;base64,'));
  assert.ok(qr.length > 200);
});
