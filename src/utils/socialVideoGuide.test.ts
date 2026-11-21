import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOCIAL_VIDEO_PROFILES,
  VIDEO_TROUBLESHOOTING_ITEMS,
  getSocialPlatformProfile,
  filterTroubleshootingItems,
  getSafeZonePixelMetrics,
  estimateExportSizeMb,
  getOptimalExportConfig,
  evaluateVideoExportConfig,
  buildStudioPresetRoute,
} from './socialVideoGuide';

test('contains profiles for Facebook, Instagram, WhatsApp, TikTok and YouTube', () => {
  const ids = SOCIAL_VIDEO_PROFILES.map((p) => p.id);
  assert.deepEqual(ids, ['facebook', 'instagram', 'whatsapp', 'tiktok', 'youtube']);
  const fb = getSocialPlatformProfile('facebook');
  assert.equal(fb.id, 'facebook');
  assert.match(fb.frameRate, /30 fps CFR/i);
  assert.match(fb.container, /MP4/i);
});

test('optimal export config evaluates as otimizado with zero errors or warnings on every platform', () => {
  for (const profile of SOCIAL_VIDEO_PROFILES) {
    const optimal = getOptimalExportConfig(profile.id);
    const result = evaluateVideoExportConfig(optimal);
    assert.equal(result.verdict, 'otimizado', `Expected otimizado for ${profile.id}`);
    assert.equal(result.errorCount, 0);
    assert.equal(result.warnCount, 0);
    assert.ok(result.estimatedSizeMb > 0);
  }
});

test('flags WebM + VFR on Facebook as incompativel and cites 241-minute / CFR risks', () => {
  const result = evaluateVideoExportConfig({
    platformId: 'facebook',
    container: 'webm-vp9',
    resolution: '1080p',
    fps: 30,
    frameRateMode: 'vfr',
    durationSec: 8,
    hasFaststart: false,
    pixelFormat: 'yuv444p-10bit',
    audioCodec: 'opus',
  });

  assert.equal(result.verdict, 'incompativel');
  assert.ok(result.errorCount >= 4);
  assert.ok(result.checks.some((c) => c.id === 'container' && c.severity === 'erro' && /241/.test(c.detail)));
  assert.ok(result.checks.some((c) => c.id === 'fps-mode' && c.severity === 'erro' && /CFR/.test(c.detail)));
  assert.ok(result.checks.some((c) => c.id === 'pixel-format' && c.severity === 'erro'));
  assert.ok(result.checks.some((c) => c.id === 'audio' && c.severity === 'erro'));
});

test('flags WhatsApp video exceeding 16 MB direct send limit as erro', () => {
  const result = evaluateVideoExportConfig({
    platformId: 'whatsapp',
    container: 'mp4-h264',
    resolution: '4k',
    fps: 30,
    frameRateMode: 'cfr',
    durationSec: 25,
    hasFaststart: true,
    pixelFormat: 'yuv420p',
    audioCodec: 'aac-128',
  });

  assert.equal(result.verdict, 'incompativel');
  assert.ok(result.estimatedSizeMb > 16);
  assert.ok(result.checks.some((c) => c.id === 'filesize' && c.severity === 'erro'));
});

test('computes Facebook 9:16 safe-zone pixel dimensions accurately', () => {
  const metrics = getSafeZonePixelMetrics('facebook', '9:16');
  assert.equal(metrics.width, 1080);
  assert.equal(metrics.height, 1920);
  assert.equal(metrics.topPx, 269); // 14% of 1920
  assert.equal(metrics.bottomPx, 672); // 35% of 1920
  assert.equal(metrics.sidePx, 65); // 6% of 1080
  assert.equal(metrics.safeWidth, 950);
  assert.equal(metrics.safeHeight, 979);

  const landscape = getSafeZonePixelMetrics('youtube', '16:9');
  assert.equal(landscape.width, 1920);
  assert.equal(landscape.height, 1080);
  assert.ok(landscape.safeWidth > 1600);
});

test('filters troubleshooting items by category and keyword', () => {
  assert.equal(filterTroubleshootingItems('todos').length, VIDEO_TROUBLESHOOTING_ITEMS.length);
  const fbOnly = filterTroubleshootingItems('facebook');
  assert.ok(fbOnly.length >= 2);
  assert.ok(fbOnly.every((item) => item.category === 'facebook'));

  const search241 = filterTroubleshootingItems('todos', '241 minutos');
  assert.equal(search241.length, 1);
  assert.equal(search241[0].id, 'fb-241-min');
});

test('estimates size proportionally and builds valid studio preset URLs', () => {
  const short720 = estimateExportSizeMb('720p', 5, 30, 'aac-128');
  const long1080 = estimateExportSizeMb('1080p', 30, 60, 'aac-128');
  assert.ok(long1080.estimatedSizeMb > short720.estimatedSizeMb * 5);

  const fbRoute = buildStudioPresetRoute(getSocialPlatformProfile('facebook').studioPreset);
  assert.equal(fbRoute, '/animar-video?aspect=9%3A16&res=1080p&dur=8s');
});
