import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateFacebookAdUrl,
  sanitizeFacebookMediaUrl,
  decodeHtmlEntities,
  extractFacebookHtmlMetadata,
  cleanFacebookPostText,
  splitBatchFacebookPosts,
  parseFacebookListingText,
  validateScreenshotDataUrl,
  buildTruckPayloadFromFacebookAd,
} from './facebookAdExtractor';

test('validateFacebookAdUrl accepts valid Facebook Marketplace, Group, Post, and Share URLs', () => {
  const marketplace = validateFacebookAdUrl('https://www.facebook.com/marketplace/item/123456789012345/?ref=search');
  assert.equal(marketplace.ok, true);
  assert.equal(marketplace.kind, 'marketplace');
  assert.equal(marketplace.hostname, 'www.facebook.com');

  const group = validateFacebookAdUrl('http://m.facebook.com/groups/caminhoesbrasil/posts/987654321/');
  assert.equal(group.ok, true);
  assert.equal(group.kind, 'group');
  assert.ok(group.normalizedUrl?.startsWith('https://m.facebook.com/'));

  const bare = validateFacebookAdUrl('facebook.com/share/p/abc123/');
  assert.equal(bare.ok, true);
  assert.equal(bare.kind, 'share');
});

test('validateFacebookAdUrl blocks SSRF, private IPs, credentials, custom ports, and non-Facebook hosts', () => {
  const blockedUrls = [
    'http://127.0.0.1:3000/api/health',
    'http://169.254.169.254/latest/meta-data/',
    'http://localhost:8080/marketplace/item/1',
    'https://evil.com/facebook.com/marketplace/item/123',
    'https://facebook.com.evil.com/marketplace/item/123',
    'https://user:pass@www.facebook.com/marketplace/item/123',
    'https://www.facebook.com:8443/marketplace/item/123',
    'javascript:alert(1)',
    'file:///etc/passwd',
  ];

  for (const url of blockedUrls) {
    const res = validateFacebookAdUrl(url);
    assert.equal(res.ok, false, `Expected ${url} to be rejected`);
  }
});

test('sanitizeFacebookMediaUrl allows valid HTTPS image URLs and rejects unsafe schemes or Facebook icons', () => {
  assert.equal(
    sanitizeFacebookMediaUrl('https://scontent.fgru1-1.fna.fbcdn.net/v/t39.30808-6/truck.jpg?oe=123&amp;oh=456'),
    'https://scontent.fgru1-1.fna.fbcdn.net/v/t39.30808-6/truck.jpg?oe=123&oh=456'
  );
  assert.equal(sanitizeFacebookMediaUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeFacebookMediaUrl('data:image/png;base64,AAA'), null);
  assert.equal(sanitizeFacebookMediaUrl('http://127.0.0.1/truck.jpg'), null);
  assert.equal(sanitizeFacebookMediaUrl('https://www.facebook.com/images/fb_icon_325x325.png'), null);
});

test('extractFacebookHtmlMetadata parses Open Graph and JSON-LD vehicle listings cleanly', () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Volvo FH 540 6x4 2022 - Marketplace | Facebook</title>
        <meta property="og:title" content="Volvo FH 540 6x4 2022 I-Shift | Facebook" />
        <meta property="og:description" content="R$ 740.000 · Curitiba/PR · 210.000 km · Cavalo mecânico único dono. WhatsApp (41) 99877-6655" />
        <meta property="og:image" content="https://scontent.fgru1.fna.fbcdn.net/v/fh540.jpg?a=1&amp;b=2" />
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "Product",
            "name": "Volvo FH 540 6x4 2022",
            "image": ["https://scontent.fgru1.fna.fbcdn.net/v/fh540-2.jpg"],
            "offers": {
              "@type": "Offer",
              "price": "740000",
              "priceCurrency": "BRL"
            }
          }
        </script>
      </head>
      <body></body>
    </html>
  `;

  const meta = extractFacebookHtmlMetadata(html, 'https://www.facebook.com/marketplace/item/555');
  assert.equal(meta.loginWall, false);
  assert.equal(meta.title, 'Volvo FH 540 6x4 2022 I-Shift');
  assert.equal(meta.priceHint, 740000);
  assert.equal(meta.images.length, 2);
  assert.equal(meta.images[0], 'https://scontent.fgru1.fna.fbcdn.net/v/fh540.jpg?a=1&b=2');
});

test('extractFacebookHtmlMetadata detects Facebook login walls', () => {
  const loginHtml = `
    <html>
      <head><title>Entrar no Facebook</title></head>
      <body><form id="login_form"><input name="email" /></form></body>
    </html>
  `;
  const meta = extractFacebookHtmlMetadata(loginHtml, 'https://www.facebook.com/login/?next=marketplace');
  assert.equal(meta.loginWall, true);
});

test('cleanFacebookPostText removes Facebook UI noise while keeping vehicle data', () => {
  const noisy = `
    Marketplace
    Publicado há 3 h
    Scania R450 Highline 6x2 2021/2022
    R$ 685.000
    Curitiba, PR
    Localização aproximada
    290.000 km, câmbio Opticruise, diesel S10, pneus novos.
    WhatsApp (41) 99988-7766
    Enviar mensagem ao vendedor
    Olá, ainda está disponível?
    Curtir
    Comentar
    Compartilhar
  `;

  const cleaned = cleanFacebookPostText(noisy);
  assert.ok(cleaned.includes('Scania R450 Highline 6x2 2021/2022'));
  assert.ok(cleaned.includes('R$ 685.000'));
  assert.ok(cleaned.includes('(41) 99988-7766'));
  assert.ok(!/enviar mensagem/i.test(cleaned));
  assert.ok(!/^curtir$/im.test(cleaned));
  assert.ok(!/localização aproximada/i.test(cleaned));
});

test('splitBatchFacebookPosts separates multiple Facebook posts pasted together', () => {
  const batch = `
    Scania R450 6x2 2021/2022 R$ 680.000 Curitiba/PR 280.000 km WhatsApp (41) 99911-2233
    Curtir
    Comentar
    Compartilhar
    Volvo FH 540 6x4 2020/2021 R$ 620.000 Campinas/SP 350.000 km WhatsApp (19) 98822-3344
  `;

  const chunks = splitBatchFacebookPosts(batch);
  assert.equal(chunks.length, 2);
  assert.ok(chunks[0].includes('Scania R450'));
  assert.ok(chunks[1].includes('Volvo FH 540'));
});

test('parseFacebookListingText extracts structured fields and builds Truck payload', () => {
  const ad = parseFacebookListingText(
    `
      Anunciado há 2 h
      Mercedes-Benz Actros 2651 6x4 2022/2023
      R$ 720.000
      Câmbio automatizado, 185.000 km, diesel S10, cavalo mecânico.
      Cidade: Ribeirão Preto/SP. Tratar WhatsApp (16) 99123-4567
      Curtir · Comentar · Compartilhar
    `,
    {
      sourceMode: 'text',
      images: ['https://scontent.fgru1.fna.fbcdn.net/v/actros.jpg'],
    }
  );

  assert.equal(ad.fields.marca, 'Mercedes-Benz');
  assert.equal(ad.fields.preco, 720000);
  assert.equal(ad.fields.anoFabricacao, 2022);
  assert.equal(ad.fields.anoModelo, 2023);
  assert.equal(ad.fields.estado, 'SP');
  assert.equal(ad.fields.tracao, '6x4');
  assert.equal(ad.completeness, 'alta');

  const payload = buildTruckPayloadFromFacebookAd(ad, {
    userId: 'u-revenda',
    defaultWhatsapp: '5511999998888',
    approveDirectly: true,
  });
  assert.equal(payload.marca, 'Mercedes-Benz');
  assert.equal(payload.preco, 720000);
  assert.equal(payload.status, 'Ativo');
  assert.equal(payload.imagens[0].image_url, 'https://scontent.fgru1.fna.fbcdn.net/v/actros.jpg');
});

test('validateScreenshotDataUrl accepts valid PNG/JPEG/WebP data URLs and blocks invalid formats', () => {
  const tinyPngBase64 = 'A'.repeat(120);
  const okRes = validateScreenshotDataUrl(`data:image/png;base64,${tinyPngBase64}`);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.mimeType, 'image/png');

  const badMime = validateScreenshotDataUrl(`data:image/svg+xml;base64,${tinyPngBase64}`);
  assert.equal(badMime.ok, false);

  const badPrefix = validateScreenshotDataUrl('https://evil.com/img.png');
  assert.equal(badPrefix.ok, false);
});

test('decodeHtmlEntities decodes named and numeric entities safely', () => {
  assert.equal(decodeHtmlEntities('Caminh&atilde;o &amp; Carreta &#8211; R&#36; 500.000'), 'Caminh&atilde;o & Carreta – R$ 500.000');
});
