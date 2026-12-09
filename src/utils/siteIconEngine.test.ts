import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_SITE_ICON_KEYS,
  DEFAULT_SITE_SETTINGS,
  ICON_PACK_CATALOG,
  resolveIconRenderSpec,
  SITE_ICON_DEFINITIONS,
} from './siteAppearance';
import {
  getSiteIconDefinition,
  resolveCategoryIconKey,
  resolveHeaderIconToSiteIconKey,
  resolveMobileNavIconToSiteIconKey,
  resolveRouteIconKey,
} from './siteIconEngine';

test('resolveCategoryIconKey detects all Brazilian heavy-vehicle categories and common aliases', () => {
  assert.equal(resolveCategoryIconKey('caminhoes'), 'caminhoes');
  assert.equal(resolveCategoryIconKey('Cavalo Mecânico 6x2'), 'caminhoes');
  assert.equal(resolveCategoryIconKey('carretas'), 'carretas');
  assert.equal(resolveCategoryIconKey('Semirreboque Graneleiro 3 Eixos'), 'carretas');
  assert.equal(resolveCategoryIconKey('Bitrem Basculante'), 'carretas');
  assert.equal(resolveCategoryIconKey('agricola'), 'agricola');
  assert.equal(resolveCategoryIconKey('Trator John Deere 6125J'), 'agricola');
  assert.equal(resolveCategoryIconKey('Colheitadeira New Holland'), 'agricola');
  assert.equal(resolveCategoryIconKey('maquinas'), 'maquinas');
  assert.equal(resolveCategoryIconKey('Escavadeira Hidráulica CAT'), 'maquinas');
  assert.equal(resolveCategoryIconKey('onibus'), 'onibus');
  assert.equal(resolveCategoryIconKey('Ônibus Rodoviário Marcopolo'), 'onibus');
  assert.equal(resolveCategoryIconKey('utilitarios'), 'utilitarios');
  assert.equal(resolveCategoryIconKey('Furgão Mercedes Sprinter'), 'utilitarios');
  assert.equal(resolveCategoryIconKey('implementos'), 'implementos');
  assert.equal(resolveCategoryIconKey('Baú Frigorífico Alumínio'), 'implementos');
  assert.equal(resolveCategoryIconKey('pecas'), 'pecas');
  assert.equal(resolveCategoryIconKey('acessorios'), 'acessorios');
  assert.equal(resolveCategoryIconKey('servicos'), 'servicos');
  assert.equal(resolveCategoryIconKey(''), 'caminhoes');
});

test('resolveRouteIconKey assigns unique dedicated icons for Admin, Panel, and category routes', () => {
  assert.equal(resolveRouteIconKey('/'), 'home');
  assert.equal(resolveRouteIconKey('/caminhoes?categoria=carretas'), 'carretas');
  assert.equal(resolveRouteIconKey('/caminhoes?categoria=agricola'), 'agricola');
  assert.equal(resolveRouteIconKey('/caminhoes?categoria=onibus'), 'onibus');
  assert.equal(resolveRouteIconKey('/anunciar'), 'anunciar');
  assert.equal(resolveRouteIconKey('/mapa'), 'mapa');
  assert.equal(resolveRouteIconKey('/admin/pendentes'), 'moderacao');
  assert.equal(resolveRouteIconKey('/admin/pdfs'), 'pdfs');
  assert.equal(resolveRouteIconKey('/admin/carta-avaliacao'), 'avaliacao');
  assert.equal(resolveRouteIconKey('/admin/proposta-revendas'), 'proposta');
  assert.equal(resolveRouteIconKey('/admin/publicidade'), 'publicidade');
  assert.equal(resolveRouteIconKey('/admin/divulgacao'), 'megafone');
  assert.equal(resolveRouteIconKey('/admin/assistente'), 'ia');
  assert.equal(resolveRouteIconKey('/admin/seo'), 'seo');
  assert.equal(resolveRouteIconKey('/admin/guia-video'), 'guia-video');
  assert.equal(resolveRouteIconKey('/estudio-video'), 'video');
  assert.equal(resolveRouteIconKey('/painel'), 'painel');
  assert.equal(resolveRouteIconKey('/painel/artes'), 'artes');
  assert.equal(resolveRouteIconKey('/painel?aba=notificacoes'), 'notificacoes');
  assert.equal(resolveRouteIconKey('/painel/favoritos'), 'favoritos');
  assert.equal(resolveRouteIconKey('/painel/mensagens'), 'chat');
});

test('resolveHeaderIconToSiteIconKey and resolveMobileNavIconToSiteIconKey bridge nav keys to SiteIconKey catalog', () => {
  assert.equal(resolveHeaderIconToSiteIconKey('home'), 'home');
  assert.equal(resolveHeaderIconToSiteIconKey('truck'), 'caminhoes');
  assert.equal(resolveHeaderIconToSiteIconKey('store'), 'revendas');
  assert.equal(resolveHeaderIconToSiteIconKey('login'), 'entrar');
  assert.equal(resolveHeaderIconToSiteIconKey('signup'), 'cadastro');
  assert.equal(resolveHeaderIconToSiteIconKey('clock'), 'ultimo');
  assert.equal(resolveHeaderIconToSiteIconKey('panel'), 'painel');
  assert.equal(resolveHeaderIconToSiteIconKey('notifications'), 'notificacoes');
  assert.equal(resolveHeaderIconToSiteIconKey('map'), 'mapa');
  assert.equal(resolveHeaderIconToSiteIconKey('messages'), 'chat');
  assert.equal(resolveHeaderIconToSiteIconKey('favorites'), 'favoritos');
  assert.equal(resolveHeaderIconToSiteIconKey('admin'), 'admin');

  assert.equal(resolveMobileNavIconToSiteIconKey('home'), 'home');
  assert.equal(resolveMobileNavIconToSiteIconKey('catalog'), 'caminhoes');
  assert.equal(resolveMobileNavIconToSiteIconKey('search'), 'busca');
  assert.equal(resolveMobileNavIconToSiteIconKey('publish'), 'anunciar');
  assert.equal(resolveMobileNavIconToSiteIconKey('favorites'), 'favoritos');
  assert.equal(resolveMobileNavIconToSiteIconKey('admin'), 'painel');
  assert.equal(resolveMobileNavIconToSiteIconKey('pending'), 'moderacao');
  assert.equal(resolveMobileNavIconToSiteIconKey('account'), 'usuario');
});

test('all SiteIconKey entries resolve cleanly across 3D Realista, Studio 3D, Lucide, Iconify, and custom override modes', () => {
  const solarPack = ICON_PACK_CATALOG.find((p) => p.id === 'solar-duotone')!;
  const studioKeys = ['pdfs', 'avaliacao', 'proposta', 'publicidade', 'mapa', 'video', 'notificacoes'] as const;

  assert.equal(DEFAULT_SITE_SETTINGS.activeIconPackId, '3d-realista');

  for (const key of ALL_SITE_ICON_KEYS) {
    const def = getSiteIconDefinition(key);
    assert.equal(def.key, key);
    assert.ok(def.label.length > 0);
    assert.ok(def.lucideName.length > 0);
    assert.ok(def.iconifyMaps.solar.length > 0);
    assert.equal(def.realista3dSrc, `/assets/icons3d-realista/${key}.webp`);

    const spec3d = resolveIconRenderSpec(key, DEFAULT_SITE_SETTINGS);
    assert.equal(spec3d.kind, '3d-local');
    assert.equal(spec3d.src, `/assets/icons3d-realista/${key}.webp`);

    const specOficial = resolveIconRenderSpec(key, {
      ...DEFAULT_SITE_SETTINGS,
      activeIconPackId: '3d-oficial',
    });
    if ((studioKeys as readonly string[]).includes(key)) {
      assert.equal(specOficial.kind, '3d-studio-svg');
    } else {
      assert.equal(specOficial.kind, '3d-local');
    }

    const specLucide = resolveIconRenderSpec(key, {
      ...DEFAULT_SITE_SETTINGS,
      activeIconPackId: 'lucide-minimal',
    });
    assert.equal(specLucide.kind, 'lucide');

    const specIconify = resolveIconRenderSpec(key, {
      ...DEFAULT_SITE_SETTINGS,
      activeIconPackId: 'solar-duotone',
      installedIconPacks: [...DEFAULT_SITE_SETTINGS.installedIconPacks, solarPack],
    });
    assert.equal(specIconify.kind, 'iconify');
  }

  // Per-slot custom upload overrides 3D realista pack too
  const customPdfSpec = resolveIconRenderSpec('pdfs', {
    ...DEFAULT_SITE_SETTINGS,
    customIconOverrides: {
      pdfs: 'https://cdn.example.com/custom-pdf.png',
    },
  });
  assert.equal(customPdfSpec.kind, 'custom-image');
  assert.equal(SITE_ICON_DEFINITIONS.pdfs.studio3dVectorKey, 'pdfs');
});
