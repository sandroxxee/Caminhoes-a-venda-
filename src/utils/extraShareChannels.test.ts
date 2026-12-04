import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShowcaseShareUrl,
  buildTelegramBroadcastText,
  buildTelegramShareUrl,
  buildLinkedInB2BPost,
  buildLinkedInShareUrl,
  buildTwitterXThread,
  buildTwitterXShareUrl,
  buildSmsBroadcastMessage,
  buildSmsDeepLink,
  buildSmsBulkCsv,
  buildClassifiedsPasteText,
  buildPartnerCatalogJson,
  buildPartnerCatalogXml,
  buildPrintableShowcaseHtml,
} from './extraShareChannels';
import { INITIAL_TRUCKS } from '../data/mockData';

import { buildTruckCleanSlug } from './smartShare';

test('buildShowcaseShareUrl returns direct clean truck link for 1 vehicle and curated ?ids= link for multiple', () => {
  const single = buildShowcaseShareUrl(INITIAL_TRUCKS.slice(0, 1), 'https://portal.test/');
  assert.equal(single, `https://portal.test/caminhoes/${buildTruckCleanSlug(INITIAL_TRUCKS[0])}`);

  const batch = buildShowcaseShareUrl(INITIAL_TRUCKS.slice(0, 3), 'https://portal.test');
  assert.ok(batch.startsWith('https://portal.test/caminhoes?ids='));
  assert.ok(batch.includes(INITIAL_TRUCKS[0].id));
  assert.ok(batch.includes(INITIAL_TRUCKS[2].id));
});

test('Telegram broadcast builder generates clean group copy and valid t.me share deep-link', () => {
  const sample = INITIAL_TRUCKS.slice(0, 2);
  const text = buildTelegramBroadcastText(sample, 'Feirão Rodoviário', '(11) 4002-8922', 'https://portal.test');
  assert.ok(text.includes('FEIRÃO RODOVIÁRIO'));
  assert.ok(text.includes(sample[0].titulo));
  assert.ok(text.includes(`https://portal.test/caminhoes/${buildTruckCleanSlug(sample[0])}`));

  const url = buildTelegramShareUrl('https://portal.test/caminhoes?ids=1,2', text);
  assert.ok(url.startsWith('https://t.me/share/url?url='));
  assert.ok(url.includes('text='));
});

test('LinkedIn B2B post targets fleet buyers with total valuation and valid share-offsite URL', () => {
  const sample = INITIAL_TRUCKS.slice(0, 2);
  const post = buildLinkedInB2BPost(sample, 'Renovação de Frota', '(11) 4002-8922', 'https://portal.test');
  assert.ok(post.includes('#GestaoDeFrotas'));
  assert.ok(post.includes(sample[0].titulo));
  assert.ok(post.includes('Vitrine') || post.includes('vitrine'));

  const liUrl = buildLinkedInShareUrl('https://portal.test/caminhoes?ids=1,2');
  assert.equal(
    liUrl,
    'https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fportal.test%2Fcaminhoes%3Fids%3D1%2C2'
  );
});

test('Twitter/X thread enforces <= 280 chars per tweet and generates intent URL', () => {
  const sample = INITIAL_TRUCKS.slice(0, 3);
  const thread = buildTwitterXThread(sample, 'Oportunidades da Semana', 'https://portal.test');
  assert.equal(thread.tweetCount, 4);
  for (const tw of thread.tweets) {
    assert.ok(tw.length <= 280, `Tweet exceeded 280 chars: ${tw.length}`);
  }
  assert.ok(thread.firstTweet.startsWith('1/4'));

  const shareUrl = buildTwitterXShareUrl(thread.firstTweet);
  assert.ok(shareUrl.startsWith('https://twitter.com/intent/tweet?text='));
});

test('SMS payload computes characters/segments accurately and exports E.164 bulk CSV', () => {
  const sample = INITIAL_TRUCKS.slice(0, 2);
  const sms = buildSmsBroadcastMessage(sample, '(11) 4002-8922', 'https://portal.test');
  assert.equal(sms.chars, sms.text.length);
  assert.ok(sms.segments >= 1);
  assert.ok(sms.text.includes('+ 1 oferta'));

  const link = buildSmsDeepLink('(41) 99988-7766', sms.text);
  assert.ok(link.startsWith('sms:+5541999887766?body='));

  const csv = buildSmsBulkCsv(
    [
      { id: 'r1', nome: 'Carlos, Frota', email: '', whatsapp: '(41) 99988-7766', origem: 'Comprador' },
      { id: 'r2', nome: 'Sem Fone', email: 'a@b.com', whatsapp: '', origem: 'Comprador' },
    ],
    sms.text
  );
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].includes('"Carlos, Frota"'));
  assert.ok(lines[1].includes('+5541999887766'));
});

test('External classifieds copy, JSON feed, XML feed, and printable QR sheet escape special characters safely', () => {
  const sample = [
    {
      ...INITIAL_TRUCKS[0],
      titulo: 'Scania R540 <Highline> & "Top"',
    },
  ];

  const olx = buildClassifiedsPasteText(sample, '(11) 4002-8922', 'olx');
  assert.ok(olx.includes('OLX Autos'));
  assert.ok(olx.includes('Ficha Técnica:'));

  const jsonRaw = buildPartnerCatalogJson(sample, 'Lote Parceiros', 'https://portal.test');
  const parsed = JSON.parse(jsonRaw);
  assert.equal(parsed.total_veiculos, 1);
  assert.equal(parsed.veiculos[0].id, sample[0].id);

  const xml = buildPartnerCatalogXml(sample, 'Lote <XML> & Parceiros', 'https://portal.test');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('Scania R540 &lt;Highline&gt; &amp; &quot;Top&quot;'));

  const html = buildPrintableShowcaseHtml(
    sample,
    'Vitrine <Pátio>',
    '(11) 4002-8922',
    'contato@portal.test',
    'https://portal.test/caminhoes/1',
    '<svg></svg>'
  );
  assert.ok(html.includes('Vitrine &lt;Pátio&gt;'));
  assert.ok(html.includes('<svg></svg>'));
});
