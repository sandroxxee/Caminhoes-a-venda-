import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOCIAL_EXPORT_PRESETS,
  getSocialExportPreset,
  resolveSocialExportPresetForFormat,
  resolveEffectiveExportDimensions,
  computeAutoCropAdjustment,
  computeSafeZoneGeometry,
  buildSocialExportFilename,
} from './socialExportFormats';

test('SOCIAL_EXPORT_PRESETS exposes Instagram Stories, Instagram Reels, Feed Square, and LinkedIn with exact platform dimensions', () => {
  assert.deepEqual(
    SOCIAL_EXPORT_PRESETS.map((p) => p.id),
    ['instagram-stories', 'instagram-reels', 'feed-square', 'linkedin']
  );

  const stories = getSocialExportPreset('instagram-stories');
  assert.equal(stories.width, 1080);
  assert.equal(stories.height, 1920);
  assert.equal(stories.aspectLabel, '9:16');
  assert.equal(stories.recommendedPreviewMode, 'static');

  const reels = getSocialExportPreset('instagram-reels');
  assert.equal(reels.width, 1080);
  assert.equal(reels.height, 1920);
  assert.equal(reels.aspectLabel, '9:16');
  assert.equal(reels.recommendedPreviewMode, 'reels');

  const square = getSocialExportPreset('feed-square');
  assert.equal(square.width, 1080);
  assert.equal(square.height, 1080);
  assert.equal(square.aspectLabel, '1:1');

  const linkedin = getSocialExportPreset('linkedin');
  assert.equal(linkedin.width, 1200);
  assert.equal(linkedin.height, 627);
  assert.equal(linkedin.aspectLabel, '1.91:1');
});

test('computeSafeZoneGeometry computes pixel-exact caption and UI safe rectangles for every social preset', () => {
  // Instagram Reels: top 14%, bottom 35% (captions/audio), right 15% (action buttons), left 6%
  const reels = getSocialExportPreset('instagram-reels');
  const reelsGeom = computeSafeZoneGeometry(1080, 1920, reels);
  assert.equal(reelsGeom.safeRect.x, Math.round(1080 * 0.06));
  assert.equal(reelsGeom.safeRect.y, Math.round(1920 * 0.14));
  assert.equal(reelsGeom.safeRect.x + reelsGeom.safeRect.w, Math.round(1080 * 0.85));
  assert.equal(reelsGeom.safeRect.y + reelsGeom.safeRect.h, Math.round(1920 * 0.65));
  assert.equal(reelsGeom.dangerZones.length, 3);

  // Instagram Stories: top 14%, bottom 20% (reply bar), sides 6%
  const stories = getSocialExportPreset('instagram-stories');
  const storiesGeom = computeSafeZoneGeometry(1080, 1920, stories);
  assert.equal(storiesGeom.safeRect.y, Math.round(1920 * 0.14));
  assert.equal(storiesGeom.safeRect.y + storiesGeom.safeRect.h, Math.round(1920 * 0.80));
  assert.ok(
    storiesGeom.safeRect.h > reelsGeom.safeRect.h,
    'Stories safe area should be taller than Reels because Reels reserves 35% bottom for captions'
  );

  // Feed Square: 1:1 with 3:4 profile grid inner guide
  const square = getSocialExportPreset('feed-square');
  const squareGeom = computeSafeZoneGeometry(1080, 1080, square);
  assert.equal(squareGeom.safeRect.x, Math.round(1080 * 0.06));
  assert.equal(squareGeom.innerGuides.length, 1);
  assert.equal(squareGeom.innerGuides[0].id, 'square-grid-3-4');

  // LinkedIn: 1200x627 with bottom link/caption danger zone + mobile inner guide
  const linkedin = getSocialExportPreset('linkedin');
  const linkedinGeom = computeSafeZoneGeometry(1200, 627, linkedin);
  assert.equal(linkedinGeom.safeRect.x, Math.round(1200 * 0.05));
  assert.equal(linkedinGeom.safeRect.y, Math.round(627 * 0.07));
  assert.equal(linkedinGeom.innerGuides.length, 1);
  assert.equal(linkedinGeom.innerGuides[0].id, 'linkedin-mobile-safe');

  // All computed zones stay strictly inside canvas bounds
  for (const preset of SOCIAL_EXPORT_PRESETS) {
    const g = computeSafeZoneGeometry(preset.width, preset.height, preset);
    assert.ok(g.safeRect.x >= 0 && g.safeRect.y >= 0);
    assert.ok(g.safeRect.x + g.safeRect.w <= preset.width);
    assert.ok(g.safeRect.y + g.safeRect.h <= preset.height);
    for (const z of g.dangerZones) {
      assert.ok(z.x >= 0 && z.y >= 0);
      assert.ok(z.x + z.w <= preset.width + 1);
      assert.ok(z.y + z.h <= preset.height + 1);
    }
  }
});

test('computeAutoCropAdjustment applies preset safe-area framing by default while preserving manual user overrides', () => {
  const reels = getSocialExportPreset('instagram-reels');
  const neutral = { zoom: 1, offsetX: 0, offsetY: 0 };

  const autoApplied = computeAutoCropAdjustment(reels, neutral, true);
  assert.equal(autoApplied.offsetY, reels.autoCrop.offsetY);
  assert.equal(autoApplied.offsetX, reels.autoCrop.offsetX);
  assert.ok(autoApplied.offsetY < 0, 'Reels auto-crop lifts subject above bottom caption zone');

  const disabled = computeAutoCropAdjustment(reels, neutral, false);
  assert.deepEqual(disabled, neutral);

  const manual = { zoom: 1.35, offsetX: 0.12, offsetY: 0.08 };
  const preserved = computeAutoCropAdjustment(reels, manual, true);
  assert.deepEqual(preserved, manual);
});

test('resolveEffectiveExportDimensions distinguishes LinkedIn 1200x627 from legacy 16:9 and maps formats cleanly', () => {
  const linkedinDims = resolveEffectiveExportDimensions('whatsapp-wide', 'linkedin');
  assert.equal(linkedinDims.width, 1200);
  assert.equal(linkedinDims.height, 627);
  assert.equal(linkedinDims.aspectLabel, '1.91:1');

  const wideLegacyDims = resolveEffectiveExportDimensions('whatsapp-wide', undefined);
  assert.equal(wideLegacyDims.width, 1200);
  assert.equal(wideLegacyDims.height, 675);

  const portraitLegacyDims = resolveEffectiveExportDimensions('insta-portrait', undefined);
  assert.equal(portraitLegacyDims.width, 1080);
  assert.equal(portraitLegacyDims.height, 1350);

  assert.equal(
    resolveSocialExportPresetForFormat('status-reels', 'instagram-stories').id,
    'instagram-stories'
  );
  assert.equal(resolveSocialExportPresetForFormat('insta-square').id, 'feed-square');
  assert.equal(resolveSocialExportPresetForFormat('whatsapp-wide').id, 'linkedin');
});

test('buildSocialExportFilename generates clean platform-scoped filenames without duplicate year', () => {
  const linkedin = getSocialExportPreset('linkedin');
  assert.equal(
    buildSocialExportFilename(
      { id: '1', titulo: 'Scania R450 Highline 6x2', ano_modelo: 2022 },
      linkedin,
      'png'
    ),
    'arte-linkedin-scania-r450-highline-6x2-2022.png'
  );
  assert.equal(
    buildSocialExportFilename(
      { id: '2', titulo: 'Volvo FH 540 2023', ano_modelo: 2023 },
      getSocialExportPreset('instagram-stories'),
      'png'
    ),
    'arte-instagram-stories-volvo-fh-540-2023.png'
  );
});
