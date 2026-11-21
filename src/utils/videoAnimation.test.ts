import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseImageDataUrl,
  validateAnimateVideoRequest,
  buildTruckVideoPrompt,
  buildDualMotionCinemaPrompt,
  getAiResolutionDimensionsLabel,
  classifyGeminiVideoError,
  VIDEO_MOTION_PRESETS,
} from './videoAnimation';

const SAMPLE_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const SAMPLE_PNG_DATA_URL = `data:image/png;base64,${SAMPLE_BASE64}`;
const SAMPLE_JPG_DATA_URL = `data:image/jpg;base64,${SAMPLE_BASE64}`;

test('parseImageDataUrl extracts valid PNG and normalizes image/jpg to image/jpeg', () => {
  const png = parseImageDataUrl(SAMPLE_PNG_DATA_URL);
  assert.ok(png);
  assert.equal(png.mimeType, 'image/png');
  assert.equal(png.base64Data, SAMPLE_BASE64);

  const jpg = parseImageDataUrl(SAMPLE_JPG_DATA_URL);
  assert.ok(jpg);
  assert.equal(jpg.mimeType, 'image/jpeg');
});

test('parseImageDataUrl rejects non-image or malformed data URLs', () => {
  assert.equal(parseImageDataUrl('https://example.com/truck.jpg'), null);
  assert.equal(parseImageDataUrl('data:application/pdf;base64,JVBERi0xLjQK'), null);
  assert.equal(parseImageDataUrl('data:image/png;base64,abc'), null);
});

test('validateAnimateVideoRequest accepts 16:9 and 9:16 with resolution and extra reference photos', () => {
  const landscape = validateAnimateVideoRequest({
    imageDataUrl: SAMPLE_PNG_DATA_URL,
    extraImageDataUrls: [SAMPLE_JPG_DATA_URL],
    aspectRatio: '16:9',
    duration: '5s',
    prompt: 'Câmera lenta destacando o caminhão na rodovia',
  });
  assert.equal(landscape.ok, true);
  if (landscape.ok) {
    assert.equal(landscape.value.aspectRatio, '16:9');
    assert.equal(landscape.value.duration, '5s');
    assert.equal(landscape.value.resolution, '1080p');
    assert.equal(landscape.value.mimeType, 'image/png');
    assert.equal(landscape.value.extraImages.length, 1);
  }

  const portrait = validateAnimateVideoRequest({
    imageDataUrl: SAMPLE_JPG_DATA_URL,
    aspectRatio: '9:16',
    duration: '10s',
    resolution: '4k',
    prompt: 'Vídeo vertical para Reels',
  });
  assert.equal(portrait.ok, true);
  if (portrait.ok) {
    assert.equal(portrait.value.aspectRatio, '9:16');
    assert.equal(portrait.value.duration, '10s');
    assert.equal(portrait.value.resolution, '4k');
    assert.equal(portrait.value.mimeType, 'image/jpeg');
  }
});

test('validateAnimateVideoRequest rejects missing image, invalid aspect ratio, duration, or resolution', () => {
  const noImage = validateAnimateVideoRequest({ aspectRatio: '16:9' });
  assert.equal(noImage.ok, false);

  const badRatio = validateAnimateVideoRequest({
    imageDataUrl: SAMPLE_PNG_DATA_URL,
    aspectRatio: '4:3',
  });
  assert.equal(badRatio.ok, false);

  const badDuration = validateAnimateVideoRequest({
    imageDataUrl: SAMPLE_PNG_DATA_URL,
    aspectRatio: '16:9',
    duration: '30s',
  });
  assert.equal(badDuration.ok, false);

  const badResolution = validateAnimateVideoRequest({
    imageDataUrl: SAMPLE_PNG_DATA_URL,
    aspectRatio: '16:9',
    resolution: '8k',
  });
  assert.equal(badResolution.ok, false);
});

test('buildTruckVideoPrompt prefers user text and falls back to selected preset', () => {
  assert.equal(
    buildTruckVideoPrompt('  Faróis ligando no pátio  ', 'orbit-showcase'),
    'Faróis ligando no pátio'
  );
  assert.equal(
    buildTruckVideoPrompt('   ', 'orbit-showcase'),
    VIDEO_MOTION_PRESETS.find((p) => p.id === 'orbit-showcase')?.prompt
  );
  assert.equal(
    buildTruckVideoPrompt('', 'unknown-id'),
    VIDEO_MOTION_PRESETS[0].prompt
  );
});

test('buildDualMotionCinemaPrompt enforces reflections, image quality, and simultaneous subject + camera motion', () => {
  const enhanced = buildDualMotionCinemaPrompt({
    basePrompt: 'Caminhão rodando na estrada',
    extraPhotosCount: 2,
  });
  assert.match(enhanced, /Caminhão rodando na estrada/);
  assert.match(enhanced, /movimento real e simultâneo/i);
  assert.match(enhanced, /Reflexos fotorrealistas/i);
  assert.match(enhanced, /3 reference photos/i);
});

test('getAiResolutionDimensionsLabel returns accurate 720p, 1080p, and 4k dimensions', () => {
  assert.equal(getAiResolutionDimensionsLabel('16:9', '1080p'), '1920×1080');
  assert.equal(getAiResolutionDimensionsLabel('9:16', '1080p'), '1080×1920');
  assert.equal(getAiResolutionDimensionsLabel('16:9', '4k'), '3840×2160');
  assert.equal(getAiResolutionDimensionsLabel('9:16', '720p'), '720×1280');
});

test('classifyGeminiVideoError maps 403, 429, 404 and missing key cleanly', () => {
  assert.match(classifyGeminiVideoError(400, 'Chave GEMINI_API_KEY não configurada'), /Settings > Secrets/);
  assert.match(classifyGeminiVideoError(403, 'PERMISSION_DENIED'), /Permissão negada/);
  assert.match(classifyGeminiVideoError(429, 'RESOURCE_EXHAUSTED'), /cota|chave paga/i);
  assert.match(classifyGeminiVideoError(404, 'NOT_FOUND'), /gemini-omni-1\.2-flash/);
});
