import test from 'node:test';
import assert from 'node:assert/strict';
import type { TruckItem } from '../types';
import {
  resolveRouteSeoMeta,
  injectRouteSeoIntoHtml,
} from './dynamicSeo';

const SAMPLE_TRUCK: TruckItem = {
  id: 'truck-1',
  user_id: 'u1',
  titulo: 'Mercedes-Benz Actros 2651',
  marca: 'Mercedes-Benz',
  modelo: 'Actros 2651',
  ano_fabricacao: 2020,
  ano_modelo: 2020,
  preco: 330000,
  preco_fipe: 350000,
  quilometragem: 320000,
  cidade: 'Curitiba',
  estado: 'PR',
  perfil: 'caminhoes',
  tracao: '6x4',
  cambio: 'Automático',
  descricao: 'Único dono, revisado em concessionária.',
  whatsapp: '41999990000',
  status: 'aprovado',
  status_publicacao: 'aprovado',
  status_negociacao: 'disponivel',
  vendido: false,
  reservado: false,
  destaque: true,
  verificado: true,
  abaixo_fipe: true,
  views: 100,
  visualizacoes: 100,
  cliques_whatsapp: 10,
  created_at: '2026-10-01T10:00:00.000Z',
  updated_at: '2026-10-02T10:00:00.000Z',
  imagens: [{ id: 'i1', image_url: '/img/actros.jpg', principal: true, ordem: 1 }],
};

test('resolveRouteSeoMeta generates WebSite metadata for Home route', () => {
  const meta = resolveRouteSeoMeta('/', { origin: 'https://caminhoesavenda.com.br' });
  assert.equal(meta.path, '/');
  assert.equal(meta.robots, 'index, follow');
  assert.equal(meta.canonicalUrl, 'https://caminhoesavenda.com.br/');
  assert.match(meta.title, /Caminhões à Venda/);
  assert.ok(meta.description.length >= 90 && meta.description.length <= 160);
  assert.equal(meta.jsonLd['@type'], 'WebSite');
});

test('resolveRouteSeoMeta dynamically enriches catalog listings with query filters', () => {
  const meta = resolveRouteSeoMeta('/caminhoes?marca=Scania&uf=sp&abaixoFipe=true', {
    origin: 'https://caminhoesavenda.com.br',
  });
  assert.equal(meta.path, '/caminhoes');
  assert.equal(meta.robots, 'index, follow');
  assert.match(meta.title, /Scania/);
  assert.match(meta.title, /em SP/);
  assert.match(meta.description, /Scania/);
  assert.match(meta.canonicalUrl, /marca=Scania/);
  assert.match(meta.canonicalUrl, /uf=sp/);
  assert.equal(meta.jsonLd['@type'], 'CollectionPage');
});

test('resolveRouteSeoMeta emits Vehicle JSON-LD and product OG metadata on detail page', () => {
  const meta = resolveRouteSeoMeta('/caminhoes/truck-1', {
    origin: 'https://caminhoesavenda.com.br',
    trucks: [SAMPLE_TRUCK],
  });
  assert.equal(meta.ogType, 'product');
  assert.equal(meta.robots, 'index, follow');
  assert.match(meta.title, /Mercedes-Benz Actros 2651 2020\/2020/);
  assert.match(meta.description, /Curitiba\/PR/);
  assert.equal(meta.imageUrl, 'https://caminhoesavenda.com.br/img/actros.jpg');
  assert.equal(meta.jsonLd['@type'], 'Vehicle');
});

test('resolveRouteSeoMeta supports secondary public routes (map, revendas, planos, institutional)', () => {
  const mapa = resolveRouteSeoMeta('/mapa?uf=mg', { origin: 'https://caminhoesavenda.com.br' });
  assert.match(mapa.title, /MG/);
  assert.equal(mapa.robots, 'index, follow');

  const revendas = resolveRouteSeoMeta('/parcerias/revendas');
  assert.match(revendas.title, /Revendas/);
  assert.equal(revendas.robots, 'index, follow');

  const planos = resolveRouteSeoMeta('/planos');
  assert.equal(planos.jsonLd['@type'], 'OfferCatalog');

  const priv = resolveRouteSeoMeta('/institucional/privacidade');
  assert.equal(priv.ogType, 'article');
  assert.match(priv.title, /Privacidade/);
});

test('resolveRouteSeoMeta marks private auth, user panel, and admin routes as noindex, nofollow', () => {
  for (const route of ['/login', '/cadastro', '/painel', '/painel/anuncios', '/admin', '/admin/pendentes']) {
    const meta = resolveRouteSeoMeta(route, { origin: 'https://caminhoesavenda.com.br' });
    assert.equal(meta.robots, 'noindex, nofollow', `Expected noindex on ${route}`);
    assert.ok(meta.title.includes('Caminhões à Venda'));
  }
});

test('injectRouteSeoIntoHtml rewrites title, meta tags, canonical link, and JSON-LD cleanly', () => {
  const baseHtml = `<!doctype html>
<html lang="pt-BR">
  <head>
    <title>Old</title>
    <meta name="description" content="Old desc" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="/" />
    <meta property="og:title" content="Old" />
    <meta property="og:description" content="Old" />
    <meta property="og:url" content="/" />
    <script id="dynamic-seo-jsonld" type="application/ld+json">{}</script>
  </head>
  <body></body>
</html>`;

  const html = injectRouteSeoIntoHtml(baseHtml, '/carretas?uf=RS', {
    origin: 'https://caminhoesavenda.com.br',
  });

  assert.match(html, /<title>Carretas em RS \| Caminhões à Venda<\/title>/);
  assert.match(html, /<meta name="robots" content="index, follow" \/>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/caminhoesavenda\.com\.br\/carretas\?uf=RS" \/>/);
  assert.match(html, /"@type":"CollectionPage"/);
});
