import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OG_CARD_WIDTH,
  OG_CARD_HEIGHT,
  OG_CARD_TEMPLATES,
  formatOgKm,
  buildOpenGraphCardFilename,
  buildTruckOpenGraphMeta,
  formatOpenGraphMetaHtml,
} from './openGraphCard';
import { INITIAL_TRUCKS } from '../data/mockData';

test('OG card constants enforce standard 1200x630 dimensions and selectable styles (Premium, Oferta do Dia, Minimalista, Foto Cheia)', () => {
  assert.equal(OG_CARD_WIDTH, 1200);
  assert.equal(OG_CARD_HEIGHT, 630);
  assert.equal(OG_CARD_TEMPLATES.length, 4);
  const ids = OG_CARD_TEMPLATES.map((t) => t.id);
  assert.ok(ids.includes('estilo-premium'));
  assert.ok(ids.includes('oferta-do-dia'));
  assert.ok(ids.includes('estilo-minimalista'));
  assert.ok(ids.includes('fullbleed-cinema'));
});

test('formatOgKm formats mileage cleanly and handles zero km vehicles', () => {
  assert.equal(formatOgKm(280000), '280.000 km');
  assert.equal(formatOgKm(0), '0 km');
});

test('buildOpenGraphCardFilename normalizes accents and produces safe filenames', () => {
  const filename = buildOpenGraphCardFilename(
    { id: 't1', titulo: 'Caminhão Scania R540 6x4 Traçado', ano_modelo: 2023 },
    'oferta-do-dia'
  );
  assert.equal(filename, 'og-caminhao-scania-r540-6x4-tracado-2023-oferta-do-dia.png');
});

test('buildTruckOpenGraphMeta constructs complete OG, Twitter summary_large_image, and Vehicle JSON-LD', () => {
  const truck = INITIAL_TRUCKS[0];
  const meta = buildTruckOpenGraphMeta(truck, {
    baseUrl: 'https://caminhoesavenda.com/',
    siteName: 'Caminhões à Venda',
  });

  assert.equal(meta.imageWidth, 1200);
  assert.equal(meta.imageHeight, 630);
  assert.equal(meta.twitterCard, 'summary_large_image');
  assert.equal(meta.url, `https://caminhoesavenda.com/caminhoes/${encodeURIComponent(truck.id)}`);
  assert.ok(meta.title.includes(truck.titulo));
  assert.ok(meta.description.length <= 160);
  assert.equal(meta.jsonLd['@type'], 'Vehicle');
});

test('formatOpenGraphMetaHtml escapes quotes/brackets and outputs standard OG + Twitter tags', () => {
  const truck = {
    ...INITIAL_TRUCKS[0],
    titulo: 'Volvo FH 540 "Globetrotter" <Top>',
  };
  const meta = buildTruckOpenGraphMeta(truck, { baseUrl: 'https://portal.test' });
  const html = formatOpenGraphMetaHtml(meta);

  assert.ok(html.includes('property="og:image:width" content="1200"'));
  assert.ok(html.includes('property="og:image:height" content="630"'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(html.includes('Volvo FH 540 &quot;Globetrotter&quot; &lt;Top&gt;'));
  assert.ok(html.includes('<script type="application/ld+json">'));
});
