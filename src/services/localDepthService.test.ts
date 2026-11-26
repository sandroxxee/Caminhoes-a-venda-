import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAndSmoothDepthBuffer,
  buildHeuristicDepthMapFromRgba,
  computeDepthParallaxCameraState,
  computeDepthLayerDrawRect,
  computeNonProportional3dSubjectBaseRect,
  clearDepthMapCache,
  getCachedDepthMap,
  setCachedDepthMap,
  getDepthMapCacheStats,
} from './localDepthService';

test('computeNonProportional3dSubjectBaseRect keeps 100% of wide truck photos visible in 9:16 Reels without clipping sides', () => {
  // 16:9 horizontal truck photo (1600x900) inside a 9:16 vertical Reels stage (1080x1320)
  const res = computeNonProportional3dSubjectBaseRect(1600, 900, 1080, 1320, {
    aspectFillMode: 'depth-3d-smart',
    userZoom: 1,
    userOffsetX: 0,
    userOffsetY: 0,
  });
  assert.equal(res.isNonProportional, true);
  // Width must fit inside stageW with slight overscan (~1.03 * 1080 = 1112.4) rather than huge cover zoom (~2346px)
  assert.ok(
    res.width <= 1080 * 1.15 && res.width >= 1080 * 0.95,
    `Expected full truck width preserved near stage width, got width=${res.width}`
  );
  assert.ok(
    res.height < 1320 * 0.75,
    `Expected subject height to leave room for 3D ambient sky & floor shadow, got height=${res.height}`
  );

  // When aspectFillMode is cover-crop, it should not trigger non-proportional contain stage
  const cropRes = computeNonProportional3dSubjectBaseRect(1600, 900, 1080, 1320, {
    aspectFillMode: 'cover-crop',
  });
  assert.equal(cropRes.isNonProportional, false);
});

test('normalizeAndSmoothDepthBuffer normalizes raw depth values into [0..1] and smooths sharp spikes', () => {
  const w = 12;
  const h = 12;
  const raw = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      raw[y * w + x] = y * 10 + x;
    }
  }
  const centerIdx = 6 * w + 6;
  raw[centerIdx] = 500;

  const smoothed = normalizeAndSmoothDepthBuffer(raw, w, h, 2);
  assert.equal(smoothed.length, w * h);

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < smoothed.length; i++) {
    if (smoothed[i] < min) min = smoothed[i];
    if (smoothed[i] > max) max = smoothed[i];
  }
  assert.ok(min >= 0 && min <= 0.1, `Expected min near 0, got ${min}`);
  assert.ok(max >= 0.35 && max <= 1.0, `Expected max in (0.35..1], got ${max}`);

  assert.ok(
    smoothed[6 * w + 5] > smoothed[1 * w + 1],
    'Smoothing must distribute local depth energy across neighboring pixels'
  );
});

test('buildHeuristicDepthMapFromRgba assigns higher foreground depth to high-contrast central truck subject', () => {
  const w = 32;
  const h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 100;
      rgba[idx + 1] = 140;
      rgba[idx + 2] = 200;
      rgba[idx + 3] = 255;

      if (x >= 10 && x <= 22 && y >= 12 && y <= 24) {
        const edge = (x + y) % 2 === 0;
        rgba[idx] = edge ? 250 : 25;
        rgba[idx + 1] = edge ? 210 : 30;
        rgba[idx + 2] = edge ? 40 : 35;
      }
    }
  }

  const depthData = buildHeuristicDepthMapFromRgba(rgba, w, h);
  assert.equal(depthData.fromNeuralModel, false);
  const topCornerDepth = depthData.values[2 * w + 2];
  const centerSubjectDepth = depthData.values[18 * w + 16];
  assert.ok(
    centerSubjectDepth > topCornerDepth + 0.2,
    `Expected foreground subject depth (${centerSubjectDepth}) > sky corner depth (${topCornerDepth})`
  );
});

test('computeDepthParallaxCameraState and computeDepthLayerDrawRect enforce overscan safety and greater foreground displacement', () => {
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    const cam = computeDepthParallaxCameraState(progress, 1);
    assert.ok(cam.overscanScale >= 1.12, `Expected overscan >= 1.12, got ${cam.overscanScale}`);
    assert.ok(Math.abs(cam.orbitX) <= 1.01);
    assert.ok(Math.abs(cam.orbitY) <= 1.01);

    // Check 9:16 and 16:9 stages for zero empty borders across background (0), midground (0.5), and foreground (1.0)
    for (const stage of [
      { w: 1080, h: 1920 },
      { w: 1920, h: 1080 },
    ]) {
      for (const weight of [0, 0.5, 1]) {
        const rect = computeDepthLayerDrawRect(1600, 1200, stage.w, stage.h, cam, weight);
        assert.ok(rect.x <= 0.01, `Left border must stay covered (x=${rect.x})`);
        assert.ok(rect.y <= 0.01, `Top border must stay covered (y=${rect.y})`);
        assert.ok(
          rect.x + rect.width >= stage.w - 0.01,
          `Right border must stay covered (x+w=${rect.x + rect.width})`
        );
        assert.ok(
          rect.y + rect.height >= stage.h - 0.01,
          `Bottom border must stay covered (y+h=${rect.y + rect.height})`
        );
      }
    }
  }

  // Verify closer areas (depthWeight = 1) shift more than background (depthWeight = 0) when camera orbits
  const camStart = computeDepthParallaxCameraState(0, 1);
  const camEnd = computeDepthParallaxCameraState(1, 1);

  const bgStart = computeDepthLayerDrawRect(1600, 1200, 1080, 1920, camStart, 0);
  const bgEnd = computeDepthLayerDrawRect(1600, 1200, 1080, 1920, camEnd, 0);
  const fgStart = computeDepthLayerDrawRect(1600, 1200, 1080, 1920, camStart, 1);
  const fgEnd = computeDepthLayerDrawRect(1600, 1200, 1080, 1920, camEnd, 1);

  const bgCenterStart = bgStart.x + bgStart.width / 2;
  const bgCenterEnd = bgEnd.x + bgEnd.width / 2;
  const fgCenterStart = fgStart.x + fgStart.width / 2;
  const fgCenterEnd = fgEnd.x + fgEnd.width / 2;

  const bgShiftX = Math.abs(bgCenterEnd - bgCenterStart);
  const fgShiftX = Math.abs(fgCenterEnd - fgCenterStart);

  assert.ok(
    fgShiftX > bgShiftX * 3.0,
    `Foreground horizontal parallax shift (${fgShiftX.toFixed(2)}px) must exceed background shift (${bgShiftX.toFixed(2)}px)`
  );

  clearDepthMapCache();
  assert.equal(getCachedDepthMap('non-existent'), null);
});

test('in-memory depth map LRU cache stores, promotes on read, and evicts oldest entry at capacity', () => {
  clearDepthMapCache();

  const sampleDepth = {
    width: 4,
    height: 4,
    values: new Float32Array(16).fill(0.5),
    fromNeuralModel: true,
  };

  for (let i = 0; i < 24; i++) {
    setCachedDepthMap(`https://example.com/truck-${i}.jpg`, sampleDepth);
  }
  assert.equal(getDepthMapCacheStats().depthMapCount, 24);

  // Access truck-0 to promote it as most recently used
  assert.ok(getCachedDepthMap('https://example.com/truck-0.jpg'));

  // Insert 25th entry -> truck-1 (now oldest) should be evicted while truck-0 remains cached
  setCachedDepthMap('https://example.com/truck-24.jpg', sampleDepth);
  assert.equal(getDepthMapCacheStats().depthMapCount, 24);
  assert.ok(getCachedDepthMap('https://example.com/truck-0.jpg'), 'Promoted entry must remain in cache');
  assert.equal(getCachedDepthMap('https://example.com/truck-1.jpg'), null, 'Oldest unaccessed entry must be evicted');

  clearDepthMapCache();
  assert.equal(getDepthMapCacheStats().depthMapCount, 0);
});

