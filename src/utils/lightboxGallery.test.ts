import test from 'node:test';
import assert from 'node:assert/strict';
import {
  wrapGalleryIndex,
  clampZoomLevel,
  nextZoomToggle,
  detectSwipeAction,
  resolveLightboxKeyAction,
  normalizeGalleryImages,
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
