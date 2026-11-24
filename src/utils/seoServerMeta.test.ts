import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRobotsTxt,
  buildSitemapXml,
  injectTruckOpenGraphIntoHtml,
} from './seoServerMeta';

test('buildRobotsTxt includes public catalog allow rules, private disallow rules, and sitemap', () => {
  const txt = buildRobotsTxt('https://caminhoesavenda.com.br/');
  assert.match(txt, /Allow: \/caminhoes/);
  assert.match(txt, /Disallow: \/admin/);
  assert.match(txt, /Disallow: \/painel/);
  assert.match(txt, /Sitemap: https:\/\/caminhoesavenda\.com\.br\/sitemap\.xml/);
});

test('buildSitemapXml emits static routes and approved unsold trucks while excluding sold/pending ones', () => {
  const xml = buildSitemapXml(
    'https://caminhoesavenda.com.br',
    [
      {
        id: 'truck-1',
        status_publicacao: 'aprovado',
        vendido: false,
        updated_at: '2026-11-23T12:00:00.000Z',
        created_at: '2026-11-20T12:00:00.000Z',
      },
      {
        id: 'truck-sold',
        status_publicacao: 'aprovado',
        vendido: true,
        updated_at: '2026-11-23T12:00:00.000Z',
        created_at: '2026-11-20T12:00:00.000Z',
      },
      {
        id: 'truck-pending',
        status_publicacao: 'pendente',
        vendido: false,
        updated_at: '2026-11-23T12:00:00.000Z',
        created_at: '2026-11-20T12:00:00.000Z',
      },
    ],
    '2026-11-23T18:00:00.000Z'
  );

  assert.match(xml, /<loc>https:\/\/caminhoesavenda\.com\.br\/caminhoes<\/loc>/);
  assert.match(xml, /<loc>https:\/\/caminhoesavenda\.com\.br\/caminhoes\/truck-1<\/loc>/);
  assert.doesNotMatch(xml, /truck-sold/);
  assert.doesNotMatch(xml, /truck-pending/);
});

test('injectTruckOpenGraphIntoHtml replaces title, OG, and Twitter meta tags safely', () => {
  const sampleHtml = `<!doctype html>
<html>
  <head>
    <title>Default</title>
    <meta name="description" content="Default desc" />
    <meta property="og:title" content="Default OG" />
    <meta property="og:description" content="Default OG desc" />
    <meta property="og:image" content="/default.jpg" />
    <meta name="twitter:title" content="Default TW" />
  </head>
  <body></body>
</html>`;

  const result = injectTruckOpenGraphIntoHtml(
    sampleHtml,
    {
      id: 'truck-99',
      titulo: 'Scania R450 "Highline" <2022>',
      preco: 620000,
      ano_fabricacao: 2022,
      quilometragem: 185000,
      cidade: 'Curitiba',
      estado: 'PR',
      descricao: 'Único dono, revisado em concessionária.',
      imagens: [{ id: '1', image_url: '/img/scania.jpg', principal: true, ordem: 1 }],
    },
    'https://caminhoesavenda.com.br'
  );

  assert.match(result, /Scania R450 &quot;Highline&quot; &lt;2022&gt;/);
  assert.match(result, /property="og:image" content="https:\/\/caminhoesavenda\.com\.br\/img\/scania\.jpg"/);
  assert.match(result, /property="og:url" content="https:\/\/caminhoesavenda\.com\.br\/caminhoes\/truck-99"/);
  assert.match(result, /Curitiba\/PR/);
});
