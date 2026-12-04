import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem } from '../types';
import {
  SHARE_CARD_ASPECTS,
  formatSharePriceBRL,
  buildSmartHashtags,
  buildQuickPhotoCaption,
  buildSmartSocialCopy,
  buildWhatsAppShareUrl,
  buildFacebookSharerUrl,
  buildShareCardFilename,
  validateSocialCopyAiRequest,
} from './smartShare';

const SAMPLE_TRUCK: TruckItem = {
  id: 'truck-1',
  user_id: 'u1',
  perfil: 'caminhoes',
  titulo: 'Mercedes-Benz Actros 2651 6x4',
  marca: 'Mercedes-Benz',
  modelo: 'Actros 2651',
  ano_fabricacao: 2023,
  ano_modelo: 2023,
  preco: 680000,
  preco_fipe: 710000,
  quilometragem: 85000,
  cidade: 'São Paulo',
  estado: 'SP',
  motor: '510 cv',
  cambio: 'Automático',
  combustivel: 'Diesel',
  tracao: '6x4',
  carroceria: 'Cavalo Mecânico',
  cor: 'Branco',
  descricao: 'Revisado em concessionária.',
  telefone: '(11) 4002-8922',
  whatsapp: '5511940028922',
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  vendido: false,
  reservado: false,
  status: 'disponivel',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  views: 420,
  visualizacoes: 420,
  cliques_whatsapp: 18,
  created_at: '2026-01-10T12:00:00.000Z',
  updated_at: '2026-01-10T12:00:00.000Z',
  imagens: [],
};

test('builds distinct channel-native social copies for WhatsApp, Facebook and Instagram', () => {
  const url = 'https://caminhoesavenda.com/caminhoes/truck-1';

  const wa = buildSmartSocialCopy(SAMPLE_TRUCK, {
    channel: 'whatsapp',
    tone: 'direto',
    listingUrl: url,
  });
  assert.match(wa.caption, /\*Ano:\* 2023\/2023/);
  assert.match(wa.caption, /R\$\s*680\.000/);
  assert.ok(wa.caption.includes(url));

  const fb = buildSmartSocialCopy(SAMPLE_TRUCK, {
    channel: 'facebook',
    tone: 'oferta',
    listingUrl: url,
  });
  assert.match(fb.hook, /ABAIXO DA FIPE/i);
  assert.ok(fb.hashtags.length >= 4 && fb.hashtags.length <= 6);
  assert.ok(fb.fullPostText.includes('#MercedesBenz'));

  const ig = buildSmartSocialCopy(SAMPLE_TRUCK, {
    channel: 'instagram',
    tone: 'curto-foto',
    listingUrl: url,
    customHighlight: 'Pneus Michelin novos',
  });
  assert.ok(ig.caption.includes('Pneus Michelin novos'));
  assert.ok(ig.hashtags.length >= 6);
});

test('builds concise quick photo description including specs and highlight', () => {
  const quick = buildQuickPhotoCaption(SAMPLE_TRUCK, 'Único dono');
  assert.match(quick, /Mercedes-Benz Actros 2651 6x4/);
  assert.match(quick, /2023\/2023/);
  assert.match(quick, /85\.000 km/);
  assert.match(quick, /Único dono/);
  assert.equal(formatSharePriceBRL(680000).replace(/\u00a0/g, ' '), 'R$ 680.000');
});

test('generates valid WhatsApp, Facebook sharer URLs and clean PNG filenames', () => {
  const waUrl = buildWhatsAppShareUrl('Oferta Actros', '(11) 94002-8922');
  assert.ok(waUrl.startsWith('https://wa.me/5511940028922?text='));

  const waOpenUrl = buildWhatsAppShareUrl('Oferta Actros');
  assert.ok(waOpenUrl.startsWith('https://wa.me/?text='));

  const fbUrl = buildFacebookSharerUrl('https://portal.com/caminhoes/1', 'Actros 2651');
  assert.ok(fbUrl.startsWith('https://www.facebook.com/sharer/sharer.php?'));
  assert.ok(fbUrl.includes('quote=Actros+2651'));

  const filename = buildShareCardFilename(SAMPLE_TRUCK, 'instagram', '4:5');
  assert.equal(filename, 'arte-instagram-mercedes-benz-actros-2651-4x5.png');
  assert.equal(SHARE_CARD_ASPECTS['4:5'].height, 1350);
  assert.equal(buildSmartHashtags(SAMPLE_TRUCK, 'instagram').includes('#CaminhoesSP'), true);
});

test('validates AI social copy payloads strictly and rejects invalid channel or malformed photo', () => {
  const valid = validateSocialCopyAiRequest({
    channel: 'facebook',
    tone: 'oferta',
    titulo: 'Scania R450 2022',
    imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  });
  assert.equal(valid.ok, true);

  const badChannel = validateSocialCopyAiRequest({
    channel: 'orkut',
    tone: 'oferta',
    titulo: 'Scania R450',
  });
  assert.equal(badChannel.ok, false);

  const badImage = validateSocialCopyAiRequest({
    channel: 'instagram',
    tone: 'curto-foto',
    titulo: 'Scania R450',
    imageDataUrl: 'javascript:alert(1)',
  });
  assert.equal(badImage.ok, false);
});

test('builds structured non-repeating dealership specs for multi-photo share cards', async () => {
  const { buildShareCardSpecItems } = await import('./smartShare');
  const items = buildShareCardSpecItems(SAMPLE_TRUCK);
  assert.ok(items.includes('Cavalo Mecânico'));
  assert.ok(items.includes('Diesel'));
  assert.ok(items.includes('São Paulo/SP'));
  assert.equal(new Set(items).size, items.length);
});

test('buildTruckCleanSlug and findTruckBySlugOrId generate and resolve clean no-hyphen URLs (e.g. fordcargo1119avendasc)', async () => {
  const {
    buildTruckCleanSlug,
    buildTruckListingPath,
    buildTruckListingUrl,
    findTruckBySlugOrId,
  } = await import('./smartShare');

  const fordCargo: TruckItem = {
    ...SAMPLE_TRUCK,
    id: 'ford-cargo-1119-1794670547112',
    titulo: 'Ford Cargo 1119',
    marca: 'Ford',
    modelo: 'Cargo 1119',
    estado: 'SC',
  };

  assert.equal(buildTruckCleanSlug(fordCargo), 'fordcargo1119avendasc');
  assert.equal(buildTruckListingPath(fordCargo), '/caminhoes/fordcargo1119avendasc');
  assert.equal(
    buildTruckListingUrl(fordCargo, 'https://caminhoesavenda.com'),
    'https://caminhoesavenda.com/caminhoes/fordcargo1119avendasc'
  );

  const catalog = [SAMPLE_TRUCK, fordCargo];
  assert.equal(findTruckBySlugOrId(catalog, 'fordcargo1119avendasc')?.id, fordCargo.id);
  assert.equal(findTruckBySlugOrId(catalog, 'ford-cargo-1119-1794670547112')?.id, fordCargo.id);
  assert.equal(findTruckBySlugOrId(catalog, 'mercedesbenzactros26516x4avendasp')?.id, SAMPLE_TRUCK.id);
});

