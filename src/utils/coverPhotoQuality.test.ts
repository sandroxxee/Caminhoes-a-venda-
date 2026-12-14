import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyOrientation,
  computePixelQualityMetrics,
  evaluateCoverPhotoMetrics,
  formatAspectRatioLabel,
  promoteTruckCoverImage,
  summarizeCoverQualityReports,
} from './coverPhotoQuality';
import type { TruckImage } from '../types';

test('evaluates high-resolution horizontal well-lit cover photo as excelente', () => {
  const report = evaluateCoverPhotoMetrics({
    width: 1600,
    height: 1200,
    galleryCount: 6,
    hasCustomCover: true,
    pixelMetrics: {
      avgLuminance: 132,
      contrastStdDev: 48,
      sharpnessIndex: 52,
    },
  });

  assert.equal(report.level, 'excelente');
  assert.equal(report.score, 100);
  assert.equal(report.aspectLabel, '4:3');
  assert.equal(report.orientation, 'horizontal');
  assert.equal(report.pixelAnalysisAvailable, true);
  assert.equal(report.recommendations.length, 0);
});

test('flags low-resolution portrait photo with concrete recommendations', () => {
  const report = evaluateCoverPhotoMetrics({
    width: 420,
    height: 760,
    galleryCount: 1,
    hasCustomCover: true,
    pixelMetrics: {
      avgLuminance: 36,
      contrastStdDev: 18,
      sharpnessIndex: 9,
    },
  });

  assert.equal(report.level, 'critica');
  assert.equal(report.orientation, 'vertical');
  assert.ok(report.score < 40);
  assert.ok(report.recommendations.some((r) => r.includes('1200')));
  assert.ok(report.recommendations.some((r) => r.includes('horizontal')));
  assert.ok(report.recommendations.some((r) => r.includes('iluminada')));
});

test('handles CORS-restricted external image honestly without fabricating pixel scores', () => {
  const report = evaluateCoverPhotoMetrics({
    width: 1280,
    height: 853,
    galleryCount: 5,
    hasCustomCover: true,
    crossOriginRestricted: true,
    pixelMetrics: null,
  });

  assert.equal(report.pixelAnalysisAvailable, false);
  assert.equal(report.level, 'excelente');
  assert.equal(report.aspectLabel, '3:2');
  const lightCheck = report.checks.find((c) => c.id === 'iluminacao');
  const sharpCheck = report.checks.find((c) => c.id === 'nitidez');
  assert.equal(lightCheck?.status, 'indisponivel');
  assert.equal(sharpCheck?.status, 'indisponivel');
});

test('marks missing or failed cover image as critica with zero score', () => {
  const missing = evaluateCoverPhotoMetrics({
    width: 0,
    height: 0,
    galleryCount: 0,
    hasCustomCover: false,
  });
  assert.equal(missing.level, 'critica');
  assert.equal(missing.score, 0);

  const failed = evaluateCoverPhotoMetrics({
    width: 0,
    height: 0,
    galleryCount: 2,
    hasCustomCover: true,
    loadFailed: true,
  });
  assert.equal(failed.level, 'critica');
  assert.equal(failed.loadFailed, true);
});

test('computePixelQualityMetrics distinguishes flat gray image from high-contrast sharp checkerboard', () => {
  const w = 16;
  const h = 16;
  const flat = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    flat[i * 4] = 120;
    flat[i * 4 + 1] = 120;
    flat[i * 4 + 2] = 120;
    flat[i * 4 + 3] = 255;
  }
  const flatMetrics = computePixelQualityMetrics(flat, w, h);
  assert.equal(Math.round(flatMetrics.avgLuminance), 120);
  assert.equal(flatMetrics.contrastStdDev, 0);
  assert.equal(flatMetrics.sharpnessIndex, 0);

  const sharp = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const val = (x + y) % 2 === 0 ? 220 : 40;
      const offset = (y * w + x) * 4;
      sharp[offset] = val;
      sharp[offset + 1] = val;
      sharp[offset + 2] = val;
      sharp[offset + 3] = 255;
    }
  }
  const sharpMetrics = computePixelQualityMetrics(sharp, w, h);
  assert.ok(sharpMetrics.contrastStdDev > 80);
  assert.ok(sharpMetrics.sharpnessIndex >= 90);
});

test('promoteTruckCoverImage moves target image to index 0 and updates principal/ordem immutably', () => {
  const original: TruckImage[] = [
    { id: 'img-1', image_url: '/a.jpg', principal: true, ordem: 0 },
    { id: 'img-2', image_url: '/b.jpg', principal: false, ordem: 1 },
    { id: 'img-3', image_url: '/c.jpg', principal: false, ordem: 2 },
  ];

  const promoted = promoteTruckCoverImage(original, 'img-3');
  assert.deepEqual(
    promoted.map((i) => ({ id: i.id, principal: i.principal, ordem: i.ordem })),
    [
      { id: 'img-3', principal: true, ordem: 0 },
      { id: 'img-1', principal: false, ordem: 1 },
      { id: 'img-2', principal: false, ordem: 2 },
    ]
  );
  // Original array remains untouched
  assert.equal(original[0].id, 'img-1');
  assert.equal(original[0].principal, true);
});

test('formatAspectRatioLabel, classifyOrientation, and summarizeCoverQualityReports work accurately', () => {
  assert.equal(formatAspectRatioLabel(1920, 1080), '16:9');
  assert.equal(formatAspectRatioLabel(1080, 1080), '1:1');
  assert.equal(classifyOrientation(1080, 1080), 'quadrada');
  assert.equal(classifyOrientation(720, 1280), 'vertical');

  const okReport = evaluateCoverPhotoMetrics({
    width: 1280,
    height: 960,
    galleryCount: 5,
    hasCustomCover: true,
    pixelMetrics: { avgLuminance: 130, contrastStdDev: 45, sharpnessIndex: 50 },
  });
  const badReport = evaluateCoverPhotoMetrics({
    width: 300,
    height: 500,
    galleryCount: 1,
    hasCustomCover: true,
  });

  const map = new Map([
    ['t1', okReport],
    ['t2', badReport],
  ]);
  const summary = summarizeCoverQualityReports(['t1', 't2', 't3'], map);
  assert.equal(summary.total, 3);
  assert.equal(summary.excelente, 1);
  assert.equal(summary.critica, 1);
  assert.equal(summary.pendentes, 1);
});
