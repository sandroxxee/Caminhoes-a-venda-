import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREMIUM_THEMES,
  computeMinimalistLayoutMetrics,
  getPremiumTheme,
  type PremiumTheme,
} from './minimalistLayoutEngine';

test('PREMIUM_THEMES defines 4 distinct Minimalist Premium themes with zero legacy flyer themes', () => {
  assert.equal(PREMIUM_THEMES.length, 4);
  const ids = PREMIUM_THEMES.map((t) => t.id);
  assert.deepEqual(ids, [
    'showroom-obsidian',
    'galeria-branca',
    'assinatura-grafite',
    'estudio-livre',
  ]);

  // Ensure removed legacy themes are never returned
  for (const legacy of ['supremo-concessionaria', 'concessionaria-ouro', 'vitrine-clara', 'anuncio-oficial']) {
    assert.equal(ids.includes(legacy as PremiumTheme['id']), false);
    assert.equal(getPremiumTheme(legacy).id, 'showroom-obsidian');
  }

  // Distinct layout modes and explicit light/dark contrast tokens
  assert.equal(new Set(PREMIUM_THEMES.map((t) => t.layoutMode)).size, 4);
  for (const theme of PREMIUM_THEMES) {
    assert.ok(theme.palette.canvasBg.startsWith('#'));
    assert.ok(theme.palette.inkPrimary.startsWith('#'));
    assert.notEqual(theme.palette.canvasBg.toLowerCase(), theme.palette.inkPrimary.toLowerCase());
    assert.ok(theme.spacing.outerMarginRatio >= 0.05, `${theme.id} must reserve generous negative space`);
  }
});

test('computeMinimalistLayoutMetrics maintains generous margins and non-overlapping bands across all formats', () => {
  const formats = [
    { w: 1080, h: 1920, expected: 'vertical' },
    { w: 1080, h: 1350, expected: 'portrait' },
    { w: 1080, h: 1080, expected: 'square' },
    { w: 1200, h: 675, expected: 'wide' },
  ] as const;

  for (const theme of PREMIUM_THEMES) {
    for (const fmt of formats) {
      const m = computeMinimalistLayoutMetrics(fmt.w, fmt.h, theme);
      assert.equal(m.aspectKind, fmt.expected);
      assert.ok(m.safePadding >= 32, `${theme.id} ${fmt.expected} padding should preserve negative space`);
      assert.ok(m.typography.headlineSize > m.typography.metaSize * 2);
      assert.ok(m.photoRect.w > 0 && m.photoRect.h > 0);
      assert.ok(m.footerRect.y + m.footerRect.h <= fmt.h);

      // In framed / docked layouts, content never overlaps the photo region
      if (theme.layoutMode === 'gallery-frame' || theme.layoutMode === 'architectural-dock') {
        if (fmt.expected === 'wide') {
          assert.ok(m.contentRect.x >= m.photoRect.x + m.photoRect.w);
        } else {
          assert.ok(m.contentRect.y >= m.photoRect.y + m.photoRect.h);
        }
      }
    }
  }
});
