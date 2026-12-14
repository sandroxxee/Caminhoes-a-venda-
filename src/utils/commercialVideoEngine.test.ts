import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyBrandPlaceholders,
  buildCommercialTimeline,
  buildFullCommercialVoiceoverScript,
  COMMERCIAL_FORMATS,
  COMMERCIAL_SCRIPTS,
  DEFAULT_COMMERCIAL_BRAND,
  DEFAULT_COMMERCIAL_SCENES,
  formatTimecodeMmSs,
  getCommercialFormatSpec,
  getCommercialScriptPreset,
  getCommercialTotalDurationSec,
  OFFICIAL_COMMERCIAL_MP4_URL,
  resolveCommercialSceneAtTime,
  REVENDAS_COMMERCIAL_SCENES,
} from './commercialVideoEngine';

test('commercial storyboard covers all 6 chapters with contiguous 48s timeline and valid assets', () => {
  assert.equal(DEFAULT_COMMERCIAL_SCENES.length, 6);
  assert.equal(getCommercialTotalDurationSec(DEFAULT_COMMERCIAL_SCENES), 48);

  let expectedStart = 0;
  for (const scene of DEFAULT_COMMERCIAL_SCENES) {
    assert.equal(scene.startSec, expectedStart);
    assert.equal(scene.endSec, expectedStart + scene.durationSec);
    expectedStart = scene.endSec;

    assert.ok(scene.headline.length >= 12, `Headline too short for ${scene.id}`);
    assert.ok(scene.narration.length >= 40, `Narration too short for ${scene.id}`);
    assert.ok(scene.systemRoute.startsWith('/'), `Invalid systemRoute for ${scene.id}`);

    const absImage = path.resolve(process.cwd(), scene.imageDiskPath);
    assert.ok(fs.existsSync(absImage), `Missing scene image on disk: ${scene.imageDiskPath}`);
  }
});

test('second commercial script (revendas-estoque-gira) has 6 contiguous scenes, verified images, distribution kit, and pre-rendered MP4s', () => {
  assert.equal(COMMERCIAL_SCRIPTS.length, 2);
  const preset = getCommercialScriptPreset('revendas-estoque-gira');
  assert.equal(preset.id, 'revendas-estoque-gira');
  assert.equal(REVENDAS_COMMERCIAL_SCENES.length, 6);
  assert.equal(getCommercialTotalDurationSec(preset.scenes), 48);

  let expectedStart = 0;
  for (const scene of preset.scenes) {
    assert.equal(scene.startSec, expectedStart);
    assert.equal(scene.endSec, expectedStart + scene.durationSec);
    expectedStart = scene.endSec;

    const absImage = path.resolve(process.cwd(), scene.imageDiskPath);
    assert.ok(fs.existsSync(absImage), `Missing Roteiro 2 scene image: ${scene.imageDiskPath}`);
  }

  for (const mp4Url of [preset.officialMp4Url, preset.officialReelsMp4Url]) {
    const absMp4 = path.resolve(process.cwd(), 'public', mp4Url.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(absMp4), `Expected rendered Roteiro 2 MP4 at ${absMp4}`);
    assert.ok(fs.statSync(absMp4).size > 50_000, `Expected MP4 > 50KB at ${absMp4}`);
  }

  const personalizedWhatsapp = applyBrandPlaceholders(preset.distributionKit.whatsappBroadcast, {
    ...DEFAULT_COMMERCIAL_BRAND,
    brandName: 'Revenda Sul Pesados',
    websiteDisplay: 'sulpesados.com.br',
    whatsappDisplay: '(41) 98888-7777',
  });
  assert.ok(personalizedWhatsapp.includes('Revenda Sul Pesados'));
  assert.ok(personalizedWhatsapp.includes('sulpesados.com.br'));
  assert.ok(personalizedWhatsapp.includes('(41) 98888-7777'));
  assert.equal(preset.distributionKit.storiesFrames.length, 4);
});

test('commercial narration uses authentic road/pátio tone and covers core system pillars', () => {
  const fullScript = buildFullCommercialVoiceoverScript(
    DEFAULT_COMMERCIAL_SCENES,
    DEFAULT_COMMERCIAL_BRAND
  ).toLowerCase();

  // Authentic tone markers
  assert.ok(fullScript.includes('lida'), 'Script should carry the "conhece a lida" voice');
  assert.ok(fullScript.includes('pátio'), 'Script should reference real pátio workflow');
  assert.ok(fullScript.includes('aperto de mão'), 'Script should close with negotiation/deal voice');

  // Core platform pillars represented naturally
  assert.ok(fullScript.includes('implemento'));
  assert.ok(fullScript.includes('vídeo'));
  assert.ok(fullScript.includes('marketing') || fullScript.includes('divulgação'));
  assert.ok(fullScript.includes('dossiê'));
  assert.ok(fullScript.includes('contrato'));
  assert.ok(fullScript.includes('pedágio'));
});

test('resolveCommercialSceneAtTime clamps boundaries and computes valid fade alpha', () => {
  const start = resolveCommercialSceneAtTime(DEFAULT_COMMERCIAL_SCENES, 0);
  assert.equal(start.sceneIndex, 0);
  assert.equal(start.scene.id, 'a-lida-real');
  assert.ok(start.fadeAlpha >= 0.05 && start.fadeAlpha <= 1);

  const mid = resolveCommercialSceneAtTime(DEFAULT_COMMERCIAL_SCENES, 20);
  assert.equal(mid.sceneIndex, 2);
  assert.equal(mid.scene.id, 'visual-que-convence');
  assert.equal(mid.fadeAlpha, 1);

  const end = resolveCommercialSceneAtTime(DEFAULT_COMMERCIAL_SCENES, 999);
  assert.equal(end.sceneIndex, 5);
  assert.equal(end.scene.id, 'fechamento-lida');
});

test('buildCommercialTimeline applies custom overrides cleanly and clamps scene durations', () => {
  const custom = buildCommercialTimeline([
    { id: 'a-lida-real', headline: 'Pátio forte gira todo dia.', durationSec: 6 },
    { id: 'fechamento-lida', durationSec: 99 },
  ]);

  assert.equal(custom[0].headline, 'Pátio forte gira todo dia.');
  assert.equal(custom[0].durationSec, 6);
  assert.equal(custom[1].startSec, 6);
  assert.equal(custom[5].durationSec, 14);
});

test('commercial formats and timecode formatter return valid specs', () => {
  assert.equal(COMMERCIAL_FORMATS.length, 3);
  assert.deepEqual(
    { w: getCommercialFormatSpec('16:9').width, h: getCommercialFormatSpec('16:9').height },
    { w: 1280, h: 720 }
  );
  assert.deepEqual(
    { w: getCommercialFormatSpec('9:16').width, h: getCommercialFormatSpec('9:16').height },
    { w: 720, h: 1280 }
  );
  assert.equal(formatTimecodeMmSs(0), '00:00');
  assert.equal(formatTimecodeMmSs(48), '00:48');
  assert.equal(formatTimecodeMmSs(125), '02:05');
});

test('official pre-rendered commercial MP4 file exists and is non-empty', () => {
  const diskPath = path.resolve(process.cwd(), 'public', OFFICIAL_COMMERCIAL_MP4_URL.replace(/^\/+/, ''));
  assert.ok(fs.existsSync(diskPath), `Expected rendered commercial MP4 at ${diskPath}`);
  const stat = fs.statSync(diskPath);
  assert.ok(stat.size > 50_000, `Expected MP4 > 50KB, got ${stat.size} bytes`);
});
