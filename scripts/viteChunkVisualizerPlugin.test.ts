import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeRollupBundle,
  extractPackageNameFromModuleId,
  renderBundleVisualizerHtml,
  type RawBundleInputItem,
} from './viteChunkVisualizerPlugin';

test('extractPackageNameFromModuleId extracts scoped and unscoped npm packages', () => {
  assert.equal(
    extractPackageNameFromModuleId('/app/node_modules/@supabase/supabase-js/dist/index.mjs'),
    '@supabase/supabase-js'
  );
  assert.equal(
    extractPackageNameFromModuleId('/app/node_modules/qrcode/lib/browser.js'),
    'qrcode'
  );
  assert.equal(extractPackageNameFromModuleId('/app/src/App.tsx'), null);
});

test('analyzeRollupBundle separates initial critical path from async chunks and flags heavy TBT deps', () => {
  const largePad = 'x'.repeat(160 * 1024);
  const bundle: Record<string, RawBundleInputItem> = {
    'assets/index-abc.js': {
      fileName: 'assets/index-abc.js',
      type: 'chunk',
      name: 'index',
      isEntry: true,
      imports: ['assets/vendor-supabase-def.js'],
      dynamicImports: ['assets/jspdf-ghi.js'],
      code: `console.log("entry");/*${largePad}*/`,
      modules: {
        '/app/src/App.tsx': { renderedLength: 20_000 },
        '/app/node_modules/qrcode/lib/index.js': { renderedLength: 48_000 },
      },
    },
    'assets/vendor-supabase-def.js': {
      fileName: 'assets/vendor-supabase-def.js',
      type: 'chunk',
      name: 'vendor-supabase',
      isEntry: false,
      imports: [],
      dynamicImports: [],
      code: `console.log("supa");/*${'s'.repeat(180 * 1024)}*/`,
      modules: {
        '/app/node_modules/@supabase/supabase-js/dist/index.mjs': { renderedLength: 180_000 },
      },
    },
    'assets/jspdf-ghi.js': {
      fileName: 'assets/jspdf-ghi.js',
      type: 'chunk',
      name: 'jspdf',
      isEntry: false,
      isDynamicEntry: true,
      imports: [],
      dynamicImports: [],
      code: `console.log("pdf");/*${'p'.repeat(300 * 1024)}*/`,
      modules: {
        '/app/node_modules/jspdf/dist/jspdf.es.min.js': { renderedLength: 300_000 },
      },
    },
    'assets/index.css': {
      fileName: 'assets/index.css',
      type: 'asset',
      source: 'body{color:#fff;}',
    },
  };

  const report = analyzeRollupBundle(bundle, { rootDir: '/app' });

  assert.equal(report.totals.chunkCount, 3);
  assert.equal(report.totals.initialChunkCount, 2);
  assert.equal(report.totals.asyncChunkCount, 1);
  assert.ok(report.totals.initialJsRawBytes > 300 * 1024);
  assert.ok(report.totals.asyncJsRawBytes > 290 * 1024);

  const qrcodeRec = report.recommendations.find((r) => r.reason.includes('qrcode'));
  assert.ok(qrcodeRec);
  assert.equal(qrcodeRec.scope, 'initial');
  assert.equal(qrcodeRec.severity, 'high');

  const supaRec = report.recommendations.find((r) => r.reason.includes('@supabase/supabase-js'));
  assert.ok(supaRec);
  assert.equal(supaRec.scope, 'initial');

  const jspdfRec = report.recommendations.find((r) => r.reason.includes('jspdf'));
  assert.ok(jspdfRec);
  assert.equal(jspdfRec.scope, 'async');

  const html = renderBundleVisualizerHtml(report);
  assert.ok(html.includes('Visualizer de Chunks'));
  assert.ok(html.includes('assets/index-abc.js'));
  assert.ok(html.includes('assets/jspdf-ghi.js'));
});
