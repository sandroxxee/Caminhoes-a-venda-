import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PORTAL_SEO_CONFIG,
  auditPortalSeoConfig,
  normalizePortalSeoConfig,
  renderVehicleSeoTemplate,
  validatePortalSeoConfig,
} from './seoConfig';
import {
  buildRobotsTxt,
  buildSitemapReport,
  injectTruckOpenGraphIntoHtml,
} from './seoServerMeta';
import { resolveRouteSeoMeta } from './dynamicSeo';

test('normalizePortalSeoConfig sanitizes paths, twitter handle, canonical origin, and priority', () => {
  const normalized = normalizePortalSeoConfig({
    siteName: '  Pesados Brasil  ',
    canonicalBaseUrl: 'https://pesadosbrasil.com.br/subpath/',
    twitterSite: 'pesados_br!!',
    sitemapVehiclePriority: '1.8',
    sitemapVehicleChangefreq: 'hourly',
    sitemapExtraPaths: [
      'https://pesadosbrasil.com.br/caminhoes?marca=Scania',
      'mapa?uf=PR',
      '/bad <script>',
      '/mapa?uf=PR',
    ],
    robotsExtraDisallow: ['/privado', 'rascunho'],
  });

  assert.equal(normalized.siteName, 'Pesados Brasil');
  assert.equal(normalized.canonicalBaseUrl, 'https://pesadosbrasil.com.br');
  assert.equal(normalized.twitterSite, '@pesados_br');
  assert.equal(normalized.sitemapVehiclePriority, '1.0');
  assert.equal(normalized.sitemapVehicleChangefreq, 'hourly');
  assert.deepEqual(normalized.sitemapExtraPaths, ['/caminhoes?marca=Scania', '/mapa?uf=PR']);
  assert.deepEqual(normalized.robotsExtraDisallow, ['/privado', '/rascunho']);
});

test('validatePortalSeoConfig rejects too-short title/description and invalid canonical URL', () => {
  const shortTitle = validatePortalSeoConfig({
    ...DEFAULT_PORTAL_SEO_CONFIG,
    homeTitle: 'Curto',
  });
  assert.equal(shortTitle.ok, false);

  const shortDesc = validatePortalSeoConfig({
    ...DEFAULT_PORTAL_SEO_CONFIG,
    homeDescription: 'Descrição muito curta',
  });
  assert.equal(shortDesc.ok, false);

  const badCanonical = validatePortalSeoConfig({
    ...DEFAULT_PORTAL_SEO_CONFIG,
    canonicalBaseUrl: 'javascript:alert(1)',
  });
  assert.equal(badCanonical.ok, false);

  const valid = validatePortalSeoConfig(DEFAULT_PORTAL_SEO_CONFIG);
  assert.equal(valid.ok, true);
});

test('renderVehicleSeoTemplate interpolates vehicle tokens and respects includeVehiclePriceInOg', () => {
  const truck = {
    titulo: 'Volvo FH 540 6x4',
    marca: 'Volvo',
    modelo: 'FH 540',
    preco: 780000,
    ano_fabricacao: 2023,
    ano_modelo: 2024,
    quilometragem: 142000,
    cidade: 'Curitiba',
    estado: 'pr',
    descricao: 'Único dono com revisões em concessionária.',
  };

  const withPrice = renderVehicleSeoTemplate(
    '{titulo} ({ano}) — {preco} em {cidade}/{uf} | {siteName}',
    truck,
    { siteName: 'Caminhões à Venda', includeVehiclePriceInOg: true },
    120
  );
  assert.match(withPrice, /Volvo FH 540 6x4 \(2023\/2024\)/);
  assert.match(withPrice, /R\$ 780\.000/);
  assert.match(withPrice, /Curitiba\/PR \| Caminhões à Venda/);

  const withoutPrice = renderVehicleSeoTemplate(
    '{titulo} — {preco}',
    truck,
    { siteName: 'Caminhões à Venda', includeVehiclePriceInOg: false },
    120
  );
  assert.equal(withoutPrice, 'Volvo FH 540 6x4 — Sob consulta');
});

test('buildSitemapReport emits Google Image Sitemap tags, custom paths, and respects toggles', () => {
  const report = buildSitemapReport(
    'https://caminhoesavenda.com.br',
    [
      {
        id: 'trk-scania',
        titulo: 'Scania R450 Highline',
        cidade: 'Londrina',
        estado: 'PR',
        status_publicacao: 'aprovado',
        vendido: false,
        updated_at: '2026-12-01T10:00:00.000Z',
        created_at: '2026-11-28T10:00:00.000Z',
        imagens: [
          { id: '1', image_url: '/img/scania-1.jpg', principal: true, ordem: 1 },
          { id: '2', image_url: 'data:image/png;base64,AAA', principal: false, ordem: 2 },
          { id: '3', image_url: 'https://cdn.example.com/scania-2.jpg', principal: false, ordem: 3 },
        ],
      },
      {
        id: 'trk-sold',
        titulo: 'Volvo FH Vendido',
        status_publicacao: 'aprovado',
        vendido: true,
        updated_at: '2026-12-01T10:00:00.000Z',
        created_at: '2026-11-28T10:00:00.000Z',
      },
    ],
    '2026-12-09T00:00:00.000Z',
    {
      ...DEFAULT_PORTAL_SEO_CONFIG,
      sitemapIncludeImageTags: true,
      sitemapIncludeSoldVehicles: false,
      sitemapVehicleChangefreq: 'hourly',
      sitemapVehiclePriority: '0.9',
      sitemapExtraPaths: ['/caminhoes?marca=Scania'],
    }
  );

  assert.equal(report.vehicleCount, 1);
  assert.equal(report.customCount, 1);
  assert.equal(report.imageTagCount, 2); // data: URI excluded
  assert.match(report.xml, /xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1"/);
  assert.match(report.xml, /<image:loc>https:\/\/caminhoesavenda\.com\.br\/img\/scania-1\.jpg<\/image:loc>/);
  assert.match(report.xml, /<image:loc>https:\/\/cdn\.example\.com\/scania-2\.jpg<\/image:loc>/);
  assert.match(report.xml, /<loc>https:\/\/caminhoesavenda\.com\.br\/caminhoes\?marca=Scania<\/loc>/);
  assert.match(report.xml, /<changefreq>hourly<\/changefreq>/);
  assert.match(report.xml, /<priority>0\.9<\/priority>/);
  assert.doesNotMatch(report.xml, /trk-sold/);
});

test('buildRobotsTxt enforces global Disallow when robotsIndexEnabled is false and appends extra rules', () => {
  const blocked = buildRobotsTxt('https://caminhoesavenda.com.br', {
    ...DEFAULT_PORTAL_SEO_CONFIG,
    robotsIndexEnabled: false,
  });
  assert.match(blocked, /Disallow: \//);
  assert.doesNotMatch(blocked, /Allow: \/caminhoes/);

  const custom = buildRobotsTxt('https://caminhoesavenda.com.br', {
    ...DEFAULT_PORTAL_SEO_CONFIG,
    robotsIndexEnabled: true,
    robotsExtraDisallow: ['/interno-beta'],
  });
  assert.match(custom, /Disallow: \/interno-beta/);
  assert.match(custom, /Allow: \/caminhoes/);
});

test('injectTruckOpenGraphIntoHtml and resolveRouteSeoMeta honor custom PortalSeoConfig', () => {
  const customCfg = normalizePortalSeoConfig({
    ...DEFAULT_PORTAL_SEO_CONFIG,
    siteName: 'Frota Pesada BR',
    canonicalBaseUrl: 'https://frotapesada.com.br',
    twitterSite: '@frotapesadabr',
    googleSiteVerification: 'google-verif-123',
    bingSiteVerification: 'bing-verif-456',
    vehicleTitleTemplate: 'Comprar {titulo} em {cidade}/{uf} — {preco} | {siteName}',
  });

  const html = `<!doctype html><html><head><title>Old</title></head><body></body></html>`;
  const injected = injectTruckOpenGraphIntoHtml(
    html,
    {
      id: 'trk-500',
      titulo: 'Mercedes Actros 2651',
      preco: 690000,
      ano_fabricacao: 2022,
      quilometragem: 120000,
      cidade: 'Joinville',
      estado: 'SC',
      descricao: 'Caminhão revisado pronto para rodar.',
      imagens: [{ id: '1', image_url: '/img/actros.jpg', principal: true, ordem: 1 }],
    },
    'http://localhost:3000',
    customCfg
  );

  assert.match(injected, /<title>Comprar Mercedes Actros 2651 em Joinville\/SC/);
  assert.match(injected, /rel="canonical" href="https:\/\/frotapesada\.com\.br\/caminhoes\/trk-500"/);
  assert.match(injected, /name="twitter:site" content="@frotapesadabr"/);
  assert.match(injected, /name="google-site-verification" content="google-verif-123"/);
  assert.match(injected, /name="msvalidate\.01" content="bing-verif-456"/);

  const homeMeta = resolveRouteSeoMeta('/', {
    origin: 'http://localhost:3000',
    seoConfig: customCfg,
  });
  assert.equal(homeMeta.canonicalUrl, 'https://frotapesada.com.br/');
  assert.equal(homeMeta.twitterSite, '@frotapesadabr');
  assert.equal(homeMeta.googleSiteVerification, 'google-verif-123');

  const audit = auditPortalSeoConfig(DEFAULT_PORTAL_SEO_CONFIG, 12);
  assert.equal(audit.score, 100);
});
