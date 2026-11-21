import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRect,
  isValidRegion,
  createPlatePresetRegion,
  moveRegion,
  hitTestRegion,
  regionToPixelRect,
  pixelateRgbaBuffer,
  computeExportDimensions,
} from './imageBlur';

test('normalizeRect handles drag in any direction and clamps inside bounds', () => {
  const rect = normalizeRect(300, 200, 100, 50, 400, 400);
  assert.equal(rect.x, 0.25);
  assert.equal(rect.y, 0.125);
  assert.equal(rect.width, 0.5);
  assert.equal(rect.height, 0.375);

  const clamped = normalizeRect(-50, -20, 500, 600, 400, 400);
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 0);
  assert.equal(clamped.width, 1);
  assert.equal(clamped.height, 1);
});

test('isValidRegion rejects tiny accidental clicks and accepts real selections', () => {
  assert.equal(isValidRegion({ width: 0.005, height: 0.005 }), false);
  assert.equal(isValidRegion({ width: 0.12, height: 0.05 }), true);
});

test('createPlatePresetRegion places a valid license-plate proportioned box inside the image', () => {
  const first = createPlatePresetRegion(0);
  const second = createPlatePresetRegion(1);
  assert.equal(first.label, 'Placa');
  assert.ok(first.x >= 0 && first.x + first.width <= 1);
  assert.ok(first.y >= 0 && first.y + first.height <= 1);
  assert.notEqual(first.y, second.y);
});

test('moveRegion clamps dragged region so it never leaves canvas bounds', () => {
  const plate = createPlatePresetRegion(0);
  const movedRight = moveRegion(plate, 5, 5);
  assert.ok(movedRight.x + movedRight.width <= 1.0001);
  assert.ok(movedRight.y + movedRight.height <= 1.0001);

  const movedLeft = moveRegion(plate, -5, -5);
  assert.equal(movedLeft.x, 0);
  assert.equal(movedLeft.y, 0);
});

test('hitTestRegion finds the topmost region containing a point', () => {
  const r1 = { id: 'a', x: 0.1, y: 0.1, width: 0.3, height: 0.3 };
  const r2 = { id: 'b', x: 0.2, y: 0.2, width: 0.3, height: 0.3 };
  assert.equal(hitTestRegion([r1, r2], 0.25, 0.25)?.id, 'b');
  assert.equal(hitTestRegion([r1, r2], 0.12, 0.12)?.id, 'a');
  assert.equal(hitTestRegion([r1, r2], 0.9, 0.9), null);
});

test('regionToPixelRect converts normalized box to integer pixel bounds', () => {
  const px = regionToPixelRect({ x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, 1000, 800);
  assert.deepEqual(px, { x: 250, y: 400, width: 500, height: 200 });
});

test('pixelateRgbaBuffer averages pixels inside each block', () => {
  // 2x2 image: top-left red (200,0,0,255), others black (0,0,0,255) -> average is (50,0,0,255)
  const buf = new Uint8ClampedArray([
    200, 0, 0, 255, 0, 0, 0, 255,
    0, 0, 0, 255, 0, 0, 0, 255,
  ]);
  const out = pixelateRgbaBuffer(buf, 2, 2, 2);
  for (let i = 0; i < 4; i++) {
    assert.equal(out[i * 4], 50);
    assert.equal(out[i * 4 + 1], 0);
    assert.equal(out[i * 4 + 2], 0);
    assert.equal(out[i * 4 + 3], 255);
  }
});

test('computeExportDimensions downscales huge photos while preserving aspect ratio', () => {
  assert.deepEqual(computeExportDimensions(2800, 1400, 1400), { width: 1400, height: 700 });
  assert.deepEqual(computeExportDimensions(1000, 600, 1400), { width: 1000, height: 600 });
});
