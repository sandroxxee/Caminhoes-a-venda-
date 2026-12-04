import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  injectResponsiveHeroPreload,
  isHeroImageAsset,
  preprocessImagesToWebp,
  resolveWebpVariants,
  shouldProcessImagePath,
} from '../../scripts/viteWebpPreprocessPlugin';

test('shouldProcessImagePath accepts local PNG/JPEG images and skips WebP, PWA icons, and aistudio uploads', () => {
  assert.equal(shouldProcessImagePath('/app/src/assets/images/truck_scania.jpg'), true);
  assert.equal(shouldProcessImagePath('/app/src/assets/images/banner.png'), true);
  assert.equal(shouldProcessImagePath('/app/src/assets/images/truck_scania.webp'), false);
  assert.equal(shouldProcessImagePath('/app/dist/pwa-192x192.png'), false);
  assert.equal(shouldProcessImagePath('/app/dist/apple-touch-icon.png'), false);
  assert.equal(shouldProcessImagePath('/app/public/assets/aistudio/upload.png'), false);
});

test('resolveWebpVariants aligns hero and listing breakpoint ladders with OptimizedImage srcSet contract', () => {
  assert.equal(isHeroImageAsset('/src/assets/images/hero_actros_highway_1794670548233.jpg'), true);
  assert.equal(isHeroImageAsset('/src/assets/images/showroom_tecnologico_premium_1795758806370.jpg'), true);
  assert.equal(isHeroImageAsset('/src/assets/images/truck_scania_blue_1794670549072.jpg'), false);

  const heroVariants = resolveWebpVariants('/src/assets/images/hero_actros_highway_1794670548233.jpg');
  assert.deepEqual(heroVariants, [
    { suffix: '-640w', maxWidth: 640, quality: 76 },
    { suffix: '-1024w', maxWidth: 1024, quality: 80 },
    { suffix: '', maxWidth: 1440, quality: 82 },
  ]);

  const listingVariants = resolveWebpVariants('/src/assets/images/truck_scania_blue_1794670549072.jpg');
  assert.deepEqual(listingVariants, [
    { suffix: '-320w', maxWidth: 320, quality: 72 },
    { suffix: '-480w', maxWidth: 480, quality: 76 },
    { suffix: '-768w', maxWidth: 768, quality: 80 },
    { suffix: '', maxWidth: 1024, quality: 82 },
  ]);

  const singleOnly = resolveWebpVariants('/dist/assets/banner.jpg', {
    includeResponsiveSmall: false,
  });
  assert.equal(singleOnly.length, 1);
  assert.equal(singleOnly[0].suffix, '');
});

test('injectResponsiveHeroPreload injects multi-breakpoint hero imagesrcset and normalizes Vite-hashed hrefs', () => {
  const html = `
    <head>
      <link
        rel="preload"
        as="image"
        href="/src/assets/images/hero_actros_highway_1794670548233.webp"
        type="image/webp"
        fetchpriority="high"
      />
    </head>
  `;

  const enhanced = injectResponsiveHeroPreload(html);
  assert.match(
    enhanced,
    /imagesrcset="\/src\/assets\/images\/hero_actros_highway_1794670548233-640w\.webp 640w, \/src\/assets\/images\/hero_actros_highway_1794670548233-1024w\.webp 1024w, \/src\/assets\/images\/hero_actros_highway_1794670548233\.webp 1440w"/
  );
  assert.match(enhanced, /imagesizes="100vw"/);

  // Calling twice must be idempotent
  assert.equal(injectResponsiveHeroPreload(enhanced), enhanced);

  // Also handles Vite-hashed asset URLs emitted during production builds
  const hashedHtml = `<link rel="preload" as="image" href="/assets/hero_actros_highway_1794670548233-CP3F5okw.webp" type="image/webp" fetchpriority="high" />`;
  const normalizedHashed = injectResponsiveHeroPreload(hashedHtml);
  assert.match(normalizedHashed, /href="\/src\/assets\/images\/hero_actros_highway_1794670548233\.webp"/);
  assert.match(
    normalizedHashed,
    /imagesrcset="\/src\/assets\/images\/hero_actros_highway_1794670548233-640w\.webp 640w, \/src\/assets\/images\/hero_actros_highway_1794670548233-1024w\.webp 1024w, \/src\/assets\/images\/hero_actros_highway_1794670548233\.webp 1440w"/
  );
});

test('preprocessImagesToWebp generates all listing and hero breakpoint WebPs and reuses manifest/SHA-1 cache', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-webp-bp-'));
  const imgDir = path.join(tmpRoot, 'images');
  const cacheDir = path.join(tmpRoot, 'cache');

  try {
    await fs.mkdir(imgDir, { recursive: true });
    const sampleSrc = path.resolve(
      process.cwd(),
      'src/assets/images/caminhao_destaque_premium_1795757549838.jpg'
    );
    await fs.copyFile(sampleSrc, path.join(imgDir, 'sample_truck.jpg'));
    await fs.copyFile(sampleSrc, path.join(imgDir, 'hero_sample.jpg'));

    const firstRun = await preprocessImagesToWebp({
      directories: [{ dir: imgDir, includeResponsiveSmall: true }],
      cacheDir,
    });

    assert.equal(firstRun.scannedSources, 2);
    assert.notEqual(firstRun.encoder, 'none');
    // 4 listing breakpoints + 3 hero breakpoints = 7 WebP outputs
    assert.equal(firstRun.generatedFiles, 7);

    const w320 = await fs.readFile(path.join(imgDir, 'sample_truck-320w.webp'));
    const w480 = await fs.readFile(path.join(imgDir, 'sample_truck-480w.webp'));
    const w768 = await fs.readFile(path.join(imgDir, 'sample_truck-768w.webp'));
    const fullListing = await fs.readFile(path.join(imgDir, 'sample_truck.webp'));
    const hero640 = await fs.readFile(path.join(imgDir, 'hero_sample-640w.webp'));
    const hero1024 = await fs.readFile(path.join(imgDir, 'hero_sample-1024w.webp'));

    for (const buf of [w320, w480, w768, fullListing, hero640, hero1024]) {
      assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF');
      assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP');
    }
    assert.ok(w320.length < w480.length);
    assert.ok(w480.length < w768.length);
    assert.ok(hero640.length < hero1024.length);

    // Second run with existing up-to-date outputs should skip everything via Tier 1 zero-read manifest
    const upToDateRun = await preprocessImagesToWebp({
      directories: [{ dir: imgDir, includeResponsiveSmall: true }],
      cacheDir,
    });
    assert.equal(upToDateRun.generatedFiles, 0);
    assert.equal(upToDateRun.skippedUpToDate, 7);
    assert.ok(upToDateRun.durationMs >= 0);

    // Cold cache (cleared manifest/cacheDir) should adopt valid existing WebP files on disk (Tier 2)
    // without re-encoding all 7 outputs
    const coldCacheDir = path.join(tmpRoot, 'cold-cache');
    const adoptedRun = await preprocessImagesToWebp({
      directories: [{ dir: imgDir, includeResponsiveSmall: true }],
      cacheDir: coldCacheDir,
    });
    assert.equal(adoptedRun.generatedFiles, 0);
    assert.equal(adoptedRun.adoptedExisting, 7);
    assert.equal(adoptedRun.skippedUpToDate, 7);

    // Deleting one output restores it directly from SHA-1 disk cache
    await fs.unlink(path.join(imgDir, 'sample_truck-320w.webp'));
    const cachedRun = await preprocessImagesToWebp({
      directories: [{ dir: imgDir, includeResponsiveSmall: true }],
      cacheDir,
    });
    assert.equal(cachedRun.generatedFiles, 1);
    assert.equal(cachedRun.cacheHits, 1);
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});
