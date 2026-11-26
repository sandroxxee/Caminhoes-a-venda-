import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FONT_DISPLAY_HEAVY,
  FONT_BODY,
  FONT_MONO,
  classifyCanvasAspect,
  normalizeSpecLabelForSlot,
  buildFontString,
  fitTextSize,
  fitTextWithEllipsis,
  wrapBalancedTwoLines,
  computeProportionalColWidths,
  allocateHorizontalSlot,
  computeVerticalStageBudget,
  resolveSpecIconLabel,
} from './canvasThemePrimitives';

function createMockCtx(charWidthFactor = 0.56): CanvasRenderingContext2D {
  let fontPx = 16;
  return {
    set font(value: string) {
      const m = value.match(/(\d+(?:\.\d+)?)px/);
      if (m) fontPx = Number(m[1]);
    },
    get font() {
      return `${fontPx}px sans-serif`;
    },
    measureText(text: string) {
      return { width: text.length * fontPx * charWidthFactor } as TextMetrics;
    },
  } as unknown as CanvasRenderingContext2D;
}

test('font stacks prioritize loaded Google Fonts in index.html', () => {
  assert.ok(FONT_DISPLAY_HEAVY.startsWith('"Outfit"'));
  assert.ok(FONT_BODY.startsWith('"Plus Jakarta Sans"'));
  assert.ok(FONT_MONO.startsWith('"JetBrains Mono"'));
});

test('classifyCanvasAspect distinguishes all 4 studio aspect ratios cleanly', () => {
  assert.equal(classifyCanvasAspect(1080, 1920), 'vertical');
  assert.equal(classifyCanvasAspect(1080, 1350), 'portrait');
  assert.equal(classifyCanvasAspect(1080, 1080), 'square');
  assert.equal(classifyCanvasAspect(1200, 675), 'wide');
});

test('normalizeSpecLabelForSlot strips redundant Ano prefix in ANO slot', () => {
  assert.equal(normalizeSpecLabelForSlot('Ano 2012', 'ANO'), '2012');
  assert.equal(normalizeSpecLabelForSlot('ano 2021/2022', 'ANO'), '2021/2022');
  assert.equal(normalizeSpecLabelForSlot('2019', 'ANO'), '2019');
  assert.equal(normalizeSpecLabelForSlot('Cavalo mecânico', 'MODELO'), 'Cavalo mecânico');
});

test('buildFontString emits crisp rounded pixel values with optional italic', () => {
  assert.equal(buildFontString(23.44, 900, FONT_DISPLAY_HEAVY, true), `italic 900 23.4px ${FONT_DISPLAY_HEAVY}`);
  assert.equal(buildFontString(3, 700, FONT_BODY, false), `700 8px ${FONT_BODY}`);
});

test('fitTextSize and fitTextWithEllipsis prevent overflow on narrow widths', () => {
  const ctx = createMockCtx(0.6);
  const shrunk = fitTextSize(ctx, 'São José do Cedro/SC', 160, 28, 12, 800, false, FONT_BODY);
  assert.ok(shrunk < 28 && shrunk >= 12);

  const clipped = fitTextWithEllipsis(
    ctx,
    'Mercedes-Benz Actros 2651 6x4 Top Line Extra Long Spec',
    120,
    18,
    12,
    800,
    false,
    FONT_BODY
  );
  assert.equal(clipped.fontSize, 12);
  assert.ok(clipped.text.endsWith('…'));
  assert.ok(clipped.text.length * clipped.fontSize * 0.6 <= 125);
});

test('wrapBalancedTwoLines splits long values cleanly at word boundaries', () => {
  const ctx = createMockCtx(0.6);
  ctx.font = '800 20px Outfit';
  const lines = wrapBalancedTwoLines(ctx, 'São José do Cedro/SC', 140);
  assert.equal(lines.length, 2);
  assert.equal(lines.join(' '), 'São José do Cedro/SC');
});

test('computeProportionalColWidths awards wider columns to longer labels', () => {
  const widths = computeProportionalColWidths(1000, ['Diesel', 'Xanxerê/SC', 'Automático', 'Cavalo mecânico']);
  assert.equal(widths.length, 4);
  const sum = widths.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1000) < 0.01);
  assert.ok(widths[3] > widths[0]);
});

test('allocateHorizontalSlot reserves gap and reports available width without collision', () => {
  const fit = allocateHorizontalSlot(100, 180, 1000, 16);
  assert.equal(fit.availableWidth, 704);
  assert.equal(fit.fits, true);

  const tight = allocateHorizontalSlot(800, 200, 1000, 16);
  assert.equal(tight.availableWidth, 0);
  assert.equal(tight.fits, false);
});

test('computeVerticalStageBudget guarantees unobstructed middle hero band', () => {
  const budget = computeVerticalStageBudget({
    height: 1920,
    headerBottomY: 180,
    bottomSafe: 28,
    dockHeights: [140, 80, 130, 120, 100],
    gap: 16,
    minHeroHeight: 360,
  });
  assert.ok(budget.heroTopY > 180);
  assert.ok(budget.heroBottomY < budget.dockTopY);
  assert.ok(budget.heroHeight >= 360);
  assert.ok(budget.rowYs[4] + 100 <= 1920 - 28);
});

test('resolveSpecIconLabel maps Brazilian truck spec icon kinds cleanly', () => {
  assert.equal(resolveSpecIconLabel('tank'), 'Tanque');
  assert.equal(resolveSpecIconLabel('fuel'), 'Combustível');
  assert.equal(resolveSpecIconLabel('location'), 'Localização');
});
