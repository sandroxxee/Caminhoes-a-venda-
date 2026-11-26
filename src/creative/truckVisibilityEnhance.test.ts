import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRUCK_VISIBILITY_MODES,
  PHOTO_ENHANCEMENT_PRESETS,
  ATTENTION_BADGE_PRESETS,
  getTruckVisibilityModeSpec,
  computeTruckPhotoFilterCss,
  getAttentionBadgeSpec,
  clampPhotoZoom,
  clampPhotoOffset,
  sanitizePhotoAdjustment,
  isCustomPhotoAdjustment,
} from './truckVisibilityEnhance';
import { CREATIVE_WORKSPACE_MODULES } from './creativeRegistry';

test('truckVisibilityEnhance modes expand clear vehicle area in foco-caminhao and add spotlight in impacto-oferta', () => {
  assert.equal(TRUCK_VISIBILITY_MODES.length, 3);
  const balanced = getTruckVisibilityModeSpec('equilibrado');
  const truckFocus = getTruckVisibilityModeSpec('foco-caminhao');
  const impact = getTruckVisibilityModeSpec('impacto-oferta');

  assert.ok(truckFocus.headerScale < balanced.headerScale);
  assert.ok(truckFocus.overlayScale < balanced.overlayScale);
  assert.ok(truckFocus.vignetteAlpha < balanced.vignetteAlpha);
  assert.ok(impact.spotlightStrength > balanced.spotlightStrength);
});

test('photo enhancement presets return valid CSS filters and safe framing clamps', () => {
  assert.equal(PHOTO_ENHANCEMENT_PRESETS.length, 4);
  assert.equal(computeTruckPhotoFilterCss('natural'), 'none');
  assert.match(computeTruckPhotoFilterCss('showroom'), /contrast\(/);
  assert.match(computeTruckPhotoFilterCss('vibrante'), /saturate\(/);
  assert.match(computeTruckPhotoFilterCss('hdr-pesado'), /contrast\(/);

  assert.equal(clampPhotoZoom(0.4), 0.65);
  assert.equal(clampPhotoZoom(2.8), 2.2);
  assert.equal(clampPhotoZoom(0.86), 0.86);
  assert.equal(clampPhotoZoom(1.2), 1.2);
  assert.equal(clampPhotoOffset(-0.9), -0.45);
  assert.equal(clampPhotoOffset(0.8), 0.45);
  assert.equal(clampPhotoOffset(0.1), 0.1);

  assert.deepEqual(sanitizePhotoAdjustment({ zoom: 0.2, offsetX: -1, offsetY: 0.12 }), {
    zoom: 0.65,
    offsetX: -0.45,
    offsetY: 0.12,
  });
  assert.equal(isCustomPhotoAdjustment({ zoom: 1, offsetX: 0, offsetY: 0 }), false);
  assert.equal(isCustomPhotoAdjustment({ zoom: 0.86, offsetX: 0, offsetY: 0 }), true);
  assert.equal(isCustomPhotoAdjustment({ zoom: 1, offsetX: 0.1, offsetY: 0 }), true);
});

test('attention badge presets and creative workspace registry stay modular and offline-ready', () => {
  assert.equal(ATTENTION_BADGE_PRESETS.length, 7);
  assert.equal(getAttentionBadgeSpec('baixou-preco').ribbonText, 'BAIXOU O PREÇO');
  assert.equal(getAttentionBadgeSpec('abaixo-fipe').ribbonText, 'ABAIXO DA FIPE');
  assert.equal(getAttentionBadgeSpec('none').ribbonText, '');

  assert.deepEqual(
    CREATIVE_WORKSPACE_MODULES.map((m) => m.id),
    ['artes-status', 'reels-animado', 'feirao-carrossel', 'video-studio-mp4', 'divulgacao-og']
  );
  assert.ok(CREATIVE_WORKSPACE_MODULES.every((m) => m.offlineReady));
});
