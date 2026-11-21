import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalPromoKitCaptions,
  validatePromoKitAiRequest,
  formatCompletePromoKitBundleText,
  buildPromoKitTextFilename,
} from './promoKit';

test('buildLocalPromoKitCaptions generates distinct channel-formatted copy for Facebook, Instagram and WhatsApp', () => {
  const kit = buildLocalPromoKitCaptions(
    {
      title: 'Mercedes-Benz Actros 2651',
      priceText: 'R$ 680.000',
      subtitle: '2023 · 85.000 km · São Paulo - SP',
      badge: 'REVISADO',
      whatsapp: '(11) 4002-8922',
      highlight: 'Pneus Michelin novos e único dono',
      listingUrl: 'https://caminhoesavenda.com.br/caminhoes/1',
    },
    'oferta'
  );

  assert.equal(kit.source, 'padrao');
  // Facebook includes bullets, link, highlight and hashtags
  assert.match(kit.facebook.readyToPaste, /OPORTUNIDADE DISPONÍVEL/i);
  assert.match(kit.facebook.readyToPaste, /• Modelo:/);
  assert.match(kit.facebook.readyToPaste, /Pneus Michelin novos/);
  assert.match(kit.facebook.readyToPaste, /#CaminhoesAVenda/);

  // Instagram includes Direct CTA & rich hashtags, no raw http URL clutter
  assert.match(kit.instagram.readyToPaste, /Direct/i);
  assert.ok(kit.instagram.hashtags.length >= 6);
  assert.equal(kit.instagram.readyToPaste.includes('https://'), false);

  // WhatsApp uses *bold* formatting, video mention, no hashtag spam
  assert.match(kit.whatsapp.readyToPaste, /\*OFERTA DISPONÍVEL:/);
  assert.match(kit.whatsapp.readyToPaste, /\*Valor:\* R\$ 680\.000/);
  assert.equal(kit.whatsapp.hashtags.length, 0);
});

test('validatePromoKitAiRequest enforces required fields, valid tone and safe imageDataUrl', () => {
  const ok = validatePromoKitAiRequest({
    tone: 'premium',
    title: 'Scania R450 Highline',
    priceText: 'R$ 590.000',
    imageDataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.tone, 'premium');
    assert.equal(ok.data.title, 'Scania R450 Highline');
  }

  assert.equal(validatePromoKitAiRequest({ tone: 'direto', title: '   ' }).ok, false);
  assert.equal(validatePromoKitAiRequest({ tone: 'agressivo', title: 'Volvo FH' }).ok, false);
  assert.equal(
    validatePromoKitAiRequest({
      tone: 'direto',
      title: 'Volvo FH',
      imageDataUrl: 'javascript:alert(1)',
    }).ok,
    false
  );
});

test('formatCompletePromoKitBundleText and buildPromoKitTextFilename group video + all 3 channels cleanly', () => {
  const kit = buildLocalPromoKitCaptions({
    title: 'Volvo FH 540 6x4',
    priceText: 'R$ 740.000',
  });

  const bundle = formatCompletePromoKitBundleText(kit, {
    filename: 'facebook-4x5-1080x1350-volvo-fh-540.mp4',
    resolutionLabel: '1080×1350',
    aspectRatio: '4:5',
    duration: '8s',
  });

  assert.match(bundle, /facebook-4x5-1080x1350-volvo-fh-540\.mp4/);
  assert.match(bundle, /\[1\] FACEBOOK/);
  assert.match(bundle, /\[2\] INSTAGRAM/);
  assert.match(bundle, /\[3\] WHATSAPP/);

  const filename = buildPromoKitTextFilename('Volvo FH 540 (6x4) — 2023');
  assert.equal(filename, 'pacote-divulgacao-volvo-fh-540-6x4-2023-legendas.txt');
});
