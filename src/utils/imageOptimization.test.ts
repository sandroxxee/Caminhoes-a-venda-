import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TRUCK_FALLBACK_IMAGE,
  buildSupabaseTransformUrl,
  hasLocalWebpCounterpart,
  isHeroAssetPath,
  isSupabaseStoragePublicImage,
  normalizeSizesAttr,
  resolveImageSources,
} from './imageOptimization';

test('hasLocalWebpCounterpart identifies local raster vehicle assets only', () => {
  assert.equal(hasLocalWebpCounterpart('/src/assets/images/truck_actros_white_1794670547112.jpg'), true);
  assert.equal(hasLocalWebpCounterpart('/assets/images/truck.png'), true);
  assert.equal(hasLocalWebpCounterpart('/src/assets/images/truck.webp'), false);
  assert.equal(hasLocalWebpCounterpart('data:image/jpeg;base64,abc123'), false);
  assert.equal(hasLocalWebpCounterpart('blob:http://localhost:3000/123'), false);
  assert.equal(hasLocalWebpCounterpart('https://cdn.example.com/photo.jpg'), false);
  assert.equal(hasLocalWebpCounterpart(''), false);
});

test('isHeroAssetPath distinguishes wide hero/banner covers from listing photos', () => {
  assert.equal(isHeroAssetPath('/src/assets/images/hero_actros_highway_1794670548233.jpg'), true);
  assert.equal(isHeroAssetPath('/src/assets/images/showroom_tecnologico_premium_1795758806370.jpg'), true);
  assert.equal(isHeroAssetPath('/src/assets/images/caminhao_destaque_premium_1795757549838.jpg'), true);
  assert.equal(isHeroAssetPath('/src/assets/images/truck_scania_blue_1794670549072.jpg'), false);
});

test('resolveImageSources builds multi-breakpoint WebP srcSet for listing cards and hero covers', () => {
  const card = resolveImageSources('/src/assets/images/truck_scania_blue_1794670549072.jpg', {
    variant: 'card',
  });
  assert.equal(card.canUseWebpSource, true);
  assert.equal(card.webpSrc, '/src/assets/images/truck_scania_blue_1794670549072-480w.webp');
  assert.equal(card.ambientWebpSrc, '/src/assets/images/truck_scania_blue_1794670549072-320w.webp');
  assert.equal(
    card.webpSrcSet,
    '/src/assets/images/truck_scania_blue_1794670549072-320w.webp 320w, /src/assets/images/truck_scania_blue_1794670549072-480w.webp 480w, /src/assets/images/truck_scania_blue_1794670549072-768w.webp 768w, /src/assets/images/truck_scania_blue_1794670549072.webp 1024w'
  );
  assert.equal(card.fallbackSrc, '/src/assets/images/truck_scania_blue_1794670549072.jpg');

  const hero = resolveImageSources('/src/assets/images/hero_actros_highway_1794670548233.jpg', {
    variant: 'hero',
  });
  assert.equal(hero.canUseWebpSource, true);
  assert.equal(hero.ambientWebpSrc, '/src/assets/images/hero_actros_highway_1794670548233-640w.webp');
  assert.equal(
    hero.webpSrcSet,
    '/src/assets/images/hero_actros_highway_1794670548233-640w.webp 640w, /src/assets/images/hero_actros_highway_1794670548233-1024w.webp 1024w, /src/assets/images/hero_actros_highway_1794670548233.webp 1440w'
  );
  assert.equal(hero.sizes, '100vw');
});

test('resolveImageSources uses 320w/480w WebP thumbnails for thumb variant', () => {
  const thumb = resolveImageSources('/src/assets/images/truck_ford_cargo_white_1794670549348.jpg', {
    variant: 'thumb',
  });
  assert.equal(thumb.canUseWebpSource, true);
  assert.equal(thumb.webpSrc, '/src/assets/images/truck_ford_cargo_white_1794670549348-320w.webp');
  assert.equal(
    thumb.webpSrcSet,
    '/src/assets/images/truck_ford_cargo_white_1794670549348-320w.webp 320w, /src/assets/images/truck_ford_cargo_white_1794670549348-480w.webp 480w'
  );
});

test('resolveImageSources optimizes Supabase Storage public raster images while keeping fallbackSrc', () => {
  const raw =
    'https://tvkqoeyhsynvehrpvtmx.supabase.co/storage/v1/object/public/truck-images/trucks/demo.jpg';

  assert.equal(isSupabaseStoragePublicImage(raw), true);
  assert.equal(isSupabaseStoragePublicImage('https://example.com/demo.jpg'), false);
  assert.equal(
    isSupabaseStoragePublicImage(
      'https://tvkqoeyhsynvehrpvtmx.supabase.co/storage/v1/object/public/truck-images/logo.svg'
    ),
    false
  );

  const transformed = buildSupabaseTransformUrl(raw, { width: 480, quality: 75 });
  assert.equal(
    transformed,
    'https://tvkqoeyhsynvehrpvtmx.supabase.co/storage/v1/render/image/public/truck-images/trucks/demo.jpg?width=480&quality=75&resize=contain'
  );

  const card = resolveImageSources(raw, { variant: 'card' });
  assert.equal(card.canUseWebpSource, false);
  assert.equal(card.fallbackSrc, raw);
  assert.ok(card.optimizedSrc?.includes('/storage/v1/render/image/public/'));
  assert.ok(card.optimizedSrc?.includes('resize=contain'));
  assert.ok(card.optimizedSrcSet?.includes('320w'));
  assert.ok(card.optimizedSrcSet?.includes('480w'));
  assert.ok(card.optimizedSrcSet?.includes('768w'));
  assert.ok(!card.optimizedSrcSet?.includes('resize=cover'));

  const thumb = resolveImageSources(raw, { variant: 'thumb' });
  assert.ok(thumb.optimizedSrc?.includes('width=240'));
  assert.ok(thumb.optimizedSrc?.includes('resize=contain'));
  assert.ok(thumb.optimizedSrcSet?.includes('240w'));

  const detail = resolveImageSources(raw, { variant: 'detail' });
  assert.ok(detail.optimizedSrc?.includes('resize=contain'));
  assert.ok(detail.optimizedSrcSet?.includes('640w'));
  assert.ok(detail.optimizedSrcSet?.includes('960w'));
  assert.ok(detail.optimizedSrcSet?.includes('1440w'));
});

test('resolveImageSources falls back safely for data URLs and empty src', () => {
  const dataImg = resolveImageSources('data:image/jpeg;base64,/9j/4AAQSkZJRg==');
  assert.equal(dataImg.canUseWebpSource, false);
  assert.equal(dataImg.webpSrc, null);
  assert.equal(dataImg.fallbackSrc, 'data:image/jpeg;base64,/9j/4AAQSkZJRg==');

  const emptyImg = resolveImageSources('');
  assert.equal(emptyImg.canUseWebpSource, true);
  assert.equal(emptyImg.fallbackSrc, DEFAULT_TRUCK_FALLBACK_IMAGE);
});

test('normalizeSizesAttr respects custom sizes or defaults by variant', () => {
  assert.equal(normalizeSizesAttr('50vw', 'card'), '50vw');
  assert.match(normalizeSizesAttr(undefined, 'thumb'), /128px/);
  assert.equal(normalizeSizesAttr(undefined, 'hero'), '100vw');
});

test('getIntrinsicDimensionsForVariant and buildNativeSvgPlaceholder return zero-CLS SVG placeholders', async () => {
  const { getIntrinsicDimensionsForVariant, buildNativeSvgPlaceholder } = await import('./imageOptimization');

  assert.deepEqual(getIntrinsicDimensionsForVariant('card'), { width: 640, height: 480 });
  assert.deepEqual(getIntrinsicDimensionsForVariant('thumb'), { width: 240, height: 180 });
  assert.deepEqual(getIntrinsicDimensionsForVariant('hero'), { width: 1440, height: 810 });

  const cardPlaceholder = buildNativeSvgPlaceholder('card');
  assert.equal(cardPlaceholder.startsWith('data:image/svg+xml;charset=utf-8,'), true);
  assert.equal(decodeURIComponent(cardPlaceholder).includes('viewBox="0 0 640 480"'), true);
  assert.equal(decodeURIComponent(cardPlaceholder).includes('<script'), false);
});

test('resolveLazyLoadingConfig marks above-the-fold cards eager and offscreen cards native lazy with cv-auto', async () => {
  const { resolveLazyLoadingConfig } = await import('./imageOptimization');

  const firstCard = resolveLazyLoadingConfig({ index: 0, eagerAboveFoldCount: 4 });
  assert.equal(firstCard.loading, 'eager');
  assert.equal(firstCard.fetchPriority, 'high');
  assert.equal(firstCard.applyCvAuto, false);

  const belowFoldCard = resolveLazyLoadingConfig({ index: 4, eagerAboveFoldCount: 4 });
  assert.equal(belowFoldCard.loading, 'lazy');
  assert.equal(belowFoldCard.fetchPriority, 'low');
  assert.equal(belowFoldCard.decoding, 'async');
  assert.equal(belowFoldCard.applyCvAuto, true);

  const explicitPriority = resolveLazyLoadingConfig({ priority: true, index: 12 });
  assert.equal(explicitPriority.loading, 'eager');
  assert.equal(explicitPriority.applyCvAuto, false);
});

test('resolveImageSources emits 640w/1024w/1440w WebP breakpoints for public portal hero cover preset', () => {
  const fromPng = resolveImageSources(
    '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7.png',
    { variant: 'hero' }
  );
  assert.equal(fromPng.canUseWebpSource, true);
  assert.equal(
    fromPng.ambientWebpSrc,
    '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7-640w.webp'
  );
  assert.equal(
    fromPng.webpSrcSet,
    '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7-640w.webp 640w, /assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7-1024w.webp 1024w, /assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7.webp 1440w'
  );

  const fromWebp = resolveImageSources(
    '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7.webp',
    { variant: 'hero' }
  );
  assert.equal(fromWebp.canUseWebpSource, true);
  assert.equal(fromWebp.webpSrcSet, fromPng.webpSrcSet);
  assert.equal(
    fromWebp.fallbackSrc,
    '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7.webp'
  );
});


