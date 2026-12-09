import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { auditAndOptimizeStaticWebpAssets } from '../../scripts/auditAndOptimizeWebpAssets.ts';
import { OFFICIAL_BRAND_LOGO_PATH } from './pdfOfertaTheme.ts';
import { HERO_COVER_PRESETS } from './siteAppearance.ts';

test('all raster images in src/assets/images and public/ have valid WebP counterparts and pass 4G size budgets', async () => {
  const report = await auditAndOptimizeStaticWebpAssets({
    rootDir: process.cwd(),
    generateMissing: false,
  });

  assert.equal(report.srcAssetsSourceCount, 26);
  assert.deepEqual(report.srcAssetsMissingBreakpoints, []);
  assert.equal(report.publicIntentionalPngCount, 4);
  assert.deepEqual(report.publicMissingWebp, []);
  assert.deepEqual(report.oversizedWebpWarnings, []);
});

test('runtime hero presets and official brand sticker logo resolve to existing optimized WebP assets', async () => {
  assert.equal(OFFICIAL_BRAND_LOGO_PATH, '/assets/brand-logo-3d-sticker.webp');
  const logoStat = await fs.stat(path.join(process.cwd(), 'public', OFFICIAL_BRAND_LOGO_PATH));
  assert.ok(logoStat.size > 1000 && logoStat.size < 150 * 1024);

  const portalPreset = HERO_COVER_PRESETS.find((p) => p.id === 'arte-portal-3-caminhoes');
  assert.ok(portalPreset);
  assert.equal(
    portalPreset.url,
    '/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7.webp'
  );
  const mobilePresetStat = await fs.stat(
    path.join(
      process.cwd(),
      'public/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7-640w.webp'
    )
  );
  assert.ok(mobilePresetStat.size > 1000 && mobilePresetStat.size < 100 * 1024);
});
