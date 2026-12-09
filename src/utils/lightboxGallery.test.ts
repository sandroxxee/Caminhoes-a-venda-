import test from 'node:test';
import assert from 'node:assert/strict';
import {
  wrapGalleryIndex,
  clampZoomLevel,
  nextZoomToggle,
  detectSwipeAction,
  resolveLightboxKeyAction,
  normalizeGalleryImages,
  calculateTouchDistance,
  calculateTouchMidpoint,
  calculatePinchZoom,
  clampPanOffset,
  calculateFocalZoomPan,
  applySwipeRubberBand,
  resolveFluidSwipeDecision,
  shouldDismissOnVerticalSwipe,
  isDoubleTapGesture,
} from './lightboxGallery';

test('wrapGalleryIndex wraps negative and overflow indices safely', () => {
  assert.equal(wrapGalleryIndex(0, 5), 0);
  assert.equal(wrapGalleryIndex(5, 5), 0);
  assert.equal(wrapGalleryIndex(-1, 5), 4);
  assert.equal(wrapGalleryIndex(-6, 5), 4);
  assert.equal(wrapGalleryIndex(2, 0), 0);
});

test('clampZoomLevel and nextZoomToggle keep zoom within safe bounds', () => {
  assert.equal(clampZoomLevel(0.2), 1);
  assert.equal(clampZoomLevel(5.5), 3);
  assert.equal(clampZoomLevel(1.75), 1.75);
  assert.equal(clampZoomLevel(Number.NaN), 1);

  assert.equal(nextZoomToggle(1), 2);
  assert.equal(nextZoomToggle(2), 2.75);
  assert.equal(nextZoomToggle(2.75), 1);
});

test('detectSwipeAction recognizes horizontal swipes and ignores vertical or tiny drags', () => {
  assert.equal(detectSwipeAction(-80, 10), 'next');
  assert.equal(detectSwipeAction(80, -12), 'prev');
  assert.equal(detectSwipeAction(-20, 0), null);
  assert.equal(detectSwipeAction(-70, 90), null);
});

test('resolveLightboxKeyAction maps keyboard controls accurately', () => {
  assert.equal(resolveLightboxKeyAction('Escape'), 'close');
  assert.equal(resolveLightboxKeyAction('ArrowLeft'), 'prev');
  assert.equal(resolveLightboxKeyAction('ArrowRight'), 'next');
  assert.equal(resolveLightboxKeyAction('+'), 'zoom-in');
  assert.equal(resolveLightboxKeyAction('='), 'zoom-in');
  assert.equal(resolveLightboxKeyAction('-'), 'zoom-out');
  assert.equal(resolveLightboxKeyAction('0'), 'zoom-reset');
  assert.equal(resolveLightboxKeyAction('Enter'), null);
});

test('normalizeGalleryImages filters empty entries and provides fallback when empty', () => {
  const normalized = normalizeGalleryImages(
    [
      { id: '1', image_url: 'https://example.supabase.co/storage/v1/object/public/trucks/a.jpg' },
      { id: '2', image_url: '' },
      { id: '3', image_url: '  https://example.supabase.co/storage/v1/object/public/trucks/b.jpg  ' },
    ],
    'Scania R450'
  );
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].alt, 'Scania R450 — foto 1');
  assert.equal(normalized[1].url, 'https://example.supabase.co/storage/v1/object/public/trucks/b.jpg');

  const fallback = normalizeGalleryImages([], 'Volvo FH 540');
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].alt, 'Volvo FH 540');
});

test('pinch-to-zoom distance, midpoint, scale, and focal pan calculations remain accurate and bounded', () => {
  assert.equal(calculateTouchDistance({ x: 0, y: 0 }, { x: 30, y: 40 }), 50);
  assert.deepEqual(calculateTouchMidpoint({ x: 100, y: 200 }, { x: 200, y: 260 }), { x: 150, y: 230 });

  assert.equal(calculatePinchZoom(1, 100, 220), 2.2);
  assert.equal(calculatePinchZoom(1, 100, 600), 4); // clamped to DEFAULT_PINCH_MAX_ZOOM
  assert.equal(calculatePinchZoom(2, 100, 20), 1); // clamped to DEFAULT_MIN_ZOOM
  assert.equal(calculatePinchZoom(1.5, 0, 120), 1.5); // guards zero initial distance

  assert.deepEqual(clampPanOffset({ x: 500, y: -500 }, 2, 400, 300), { x: 200, y: -150 });
  assert.deepEqual(clampPanOffset({ x: 80, y: 40 }, 1, 400, 300), { x: 0, y: 0 });

  // Pinching centered to the right of stage center shifts pan left so that spot stays under the fingers
  const focalPan = calculateFocalZoomPan({
    initialPan: { x: 0, y: 0 },
    initialZoom: 1,
    nextZoom: 2,
    focalOffsetFromCenter: { x: 60, y: -30 },
    stageWidth: 400,
    stageHeight: 300,
  });
  assert.deepEqual(focalPan, { x: -60, y: 30 });
});

test('fluid swipe decision handles distance thresholds, fast flicks, rubber-band damping, and vertical dismiss', () => {
  // Distance threshold pass
  assert.equal(
    resolveFluidSwipeDecision({ deltaX: -95, deltaY: 10, durationMs: 420, stageWidth: 360, total: 3 }),
    'next'
  );
  // Fast flick pass with shorter distance
  assert.equal(
    resolveFluidSwipeDecision({ deltaX: 36, deltaY: 5, durationMs: 60, stageWidth: 360, total: 3 }),
    'prev'
  );
  // Slow short drag snaps back
  assert.equal(
    resolveFluidSwipeDecision({ deltaX: -28, deltaY: 4, durationMs: 320, stageWidth: 360, total: 3 }),
    null
  );
  // Single photo never advances
  assert.equal(
    resolveFluidSwipeDecision({ deltaX: -140, deltaY: 0, durationMs: 120, stageWidth: 360, total: 1 }),
    null
  );

  // Rubber-band damping caps resistance cleanly
  const damped = applySwipeRubberBand(160, true, 72);
  assert.ok(damped > 0 && damped < 72);
  assert.equal(applySwipeRubberBand(-85, false), -85);

  // Downward dismiss threshold & flick
  assert.equal(shouldDismissOnVerticalSwipe(125, 12, 350), true);
  assert.equal(shouldDismissOnVerticalSwipe(70, 5, 90), true);
  assert.equal(shouldDismissOnVerticalSwipe(-130, 0, 200), false);
  assert.equal(shouldDismissOnVerticalSwipe(45, 50, 150), false);
});

test('isDoubleTapGesture detects quick close taps and ignores slow or distant taps', () => {
  assert.equal(
    isDoubleTapGesture({ x: 180, y: 240, time: 1000 }, { x: 188, y: 246, time: 1180 }),
    true
  );
  assert.equal(
    isDoubleTapGesture({ x: 180, y: 240, time: 1000 }, { x: 182, y: 242, time: 1450 }),
    false
  );
  assert.equal(
    isDoubleTapGesture({ x: 180, y: 240, time: 1000 }, { x: 260, y: 240, time: 1120 }),
    false
  );
  assert.equal(isDoubleTapGesture(null, { x: 180, y: 240, time: 1000 }), false);
});
