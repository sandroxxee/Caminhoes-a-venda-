import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCAL_VIDEO_ENGINES,
  getColorGradeFilter,
  detectHighlightAnchors,
  computeParallaxLayers,
  buildSoundtrackSchedule,
} from './localVideoEngines';

test('LOCAL_VIDEO_ENGINES exposes 4 distinct zero-API engines', () => {
  assert.equal(LOCAL_VIDEO_ENGINES.length, 4);
  const ids = new Set(LOCAL_VIDEO_ENGINES.map((e) => e.id));
  assert.equal(ids.size, 4);
  assert.ok(ids.has('parallax-3d'));
  assert.ok(ids.has('showroom-led'));
  assert.ok(ids.has('highway-speed'));
  assert.ok(ids.has('editorial-clean'));
});

test('getColorGradeFilter maps each grade preset to a valid CSS filter', () => {
  assert.ok(getColorGradeFilter('natural').includes('contrast'));
  assert.ok(getColorGradeFilter('golden-hour').includes('sepia'));
  assert.ok(getColorGradeFilter('night-pro').includes('brightness'));
});

test('detectHighlightAnchors finds bright headlight spots separated in vehicle zone', () => {
  const width = 40;
  const height = 40;
  const rgba = new Uint8ClampedArray(width * height * 4);
  // Dark background
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 20;
    rgba[i + 1] = 20;
    rgba[i + 2] = 25;
    rgba[i + 3] = 255;
  }
  // Place two bright headlight pixels at (12, 24) and (28, 24)
  const setBright = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    rgba[idx] = 255;
    rgba[idx + 1] = 250;
    rgba[idx + 2] = 240;
    rgba[idx + 3] = 255;
  };
  setBright(12, 24);
  setBright(28, 24);

  const anchors = detectHighlightAnchors(rgba, width, height, 3);
  assert.equal(anchors.length, 2);
  assert.ok(Math.abs(anchors[0].x - 0.3) < 0.05 || Math.abs(anchors[0].x - 0.7) < 0.05);
  assert.ok(anchors[0].intensity > 0.8);
});

test('computeParallaxLayers separates background and foreground pan/scale safely', () => {
  const start = computeParallaxLayers(0);
  const end = computeParallaxLayers(1);
  assert.ok(start.bgScale >= 1.08 && start.fgScale >= 1.08);
  assert.ok(end.fgScale > start.fgScale);
  assert.notEqual(start.bgPanX, start.fgPanX);
});

test('buildSoundtrackSchedule produces timed notes for commercial-beat and cinema-epic, empty for none', () => {
  assert.equal(buildSoundtrackSchedule('none', 5).length, 0);
  const beat = buildSoundtrackSchedule('commercial-beat', 5);
  assert.ok(beat.length > 10);
  assert.ok(beat.every((n) => n.timeSec >= 0 && n.timeSec < 5));

  const epic = buildSoundtrackSchedule('cinema-epic', 8);
  assert.ok(epic.some((n) => n.type === 'pad'));
  assert.ok(epic.some((n) => n.type === 'kick'));
});
