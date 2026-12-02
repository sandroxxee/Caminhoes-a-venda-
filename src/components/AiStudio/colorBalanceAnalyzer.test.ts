import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeImageColorBalance,
  computeWhiteBalanceSafeChannelScale,
} from './colorBalanceAnalyzer';

function makeSolidPatch(
  width: number,
  height: number,
  paint: (x: number, y: number) => [number, number, number]
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      const i = (y * width + x) * 4;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 255;
    }
  }
  return buf;
}

test('analyzeImageColorBalance extracts dominant colors and detects neutral white truck cab highlights', () => {
  // 40% white truck cab, 35% dark asphalt, 25% green foliage
  const pixels = makeSolidPatch(40, 40, (_x, y) => {
    if (y < 16) return [236, 238, 240];
    if (y < 30) return [38, 42, 48];
    return [46, 118, 54];
  });

  const profile = analyzeImageColorBalance(pixels, 40, 40);

  assert.equal(profile.hasNeutralCabHighlights, true);
  assert.ok(profile.dominantColors.length >= 3);
  assert.ok(profile.dominantColors[0].ratio >= 0.35);
  assert.ok(profile.warmthDamping < 0.6);
  assert.ok(profile.wbGains.r >= 0.94 && profile.wbGains.r <= 1.06);
  assert.ok(profile.wbGains.b >= 0.94 && profile.wbGains.b <= 1.06);
});

test('computeWhiteBalanceSafeChannelScale damps warm/cool shifts to preserve neutral cab whites', () => {
  const pixels = makeSolidPatch(30, 30, () => [235, 235, 236]);
  const profile = analyzeImageColorBalance(pixels, 30, 30);

  const preserved = computeWhiteBalanceSafeChannelScale(0.35, profile, true);
  const unpreserved = computeWhiteBalanceSafeChannelScale(0.35, profile, false);

  // Preserved white balance keeps R/B closer to 1.0 than unpreserved warm shift
  assert.ok(Math.abs(preserved.r - preserved.b) < Math.abs(unpreserved.r - unpreserved.b));
});
