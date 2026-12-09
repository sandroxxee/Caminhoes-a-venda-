import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_HERO_BREAKPOINTS,
  DEFAULT_LISTING_BREAKPOINTS,
  isHeroImageAsset,
  type WebpBreakpointSpec,
} from './viteWebpPreprocessPlugin.ts';

const execFileAsync = promisify(execFile);

const RASTER_EXT_RE = /\.(?:jpe?g|png|gif|bmp|tiff)$/i;

/**
 * PWA / Apple Touch icons MUST remain PNG per W3C Web App Manifest and iOS Safari specs.
 */
export const INTENTIONAL_NON_WEBP_PUBLIC_FILES = new Set([
  'apple-touch-icon.png',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
]);

/**
 * Heavy public assets that require custom WebP dimensions / responsive breakpoints
 * aligned with their runtime consumers on mobile 4G and desktop.
 */
const PUBLIC_SPECIAL_PROFILES: Record<string, readonly WebpBreakpointSpec[]> = {
  'public/assets/aistudio/O_maior_portal_de_caminh_es_do_Brasil_d2846ab7.png':
    DEFAULT_HERO_BREAKPOINTS,
  'public/assets/aistudio/Cat_logo_de_Caminh_es___Venda_bacddc5b.png': [
    { suffix: '', maxWidth: 1580, quality: 84 },
  ],
  'public/assets/brand-logo-3d-sticker.png': [
    { suffix: '-320w', maxWidth: 320, quality: 82 },
    { suffix: '', maxWidth: 1024, quality: 84 },
  ],
};

export interface AssetAuditReport {
  srcAssetsSourceCount: number;
  srcAssetsMissingBreakpoints: string[];
  publicRasterCount: number;
  publicIntentionalPngCount: number;
  publicMissingWebp: string[];
  generatedWebpFiles: string[];
  sourceBytesForNewWebp: number;
  generatedWebpBytes: number;
  oversizedWebpWarnings: string[];
}

async function walkFiles(dir: string): Promise<string[]> {
  const out: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkFiles(full)));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out.sort();
}

async function isValidWebpFile(filePath: string): Promise<boolean> {
  let handle: fs.FileHandle | null = null;
  try {
    handle = await fs.open(filePath, 'r');
    const buf = Buffer.allocUnsafe(12);
    const { bytesRead } = await handle.read(buf, 0, 12, 0);
    return (
      bytesRead === 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  } catch {
    return false;
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function encodeWithConvert(
  sourceAbs: string,
  outAbs: string,
  spec: WebpBreakpointSpec
): Promise<number> {
  const tmpOut = `${outAbs}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp.webp`;
  try {
    await execFileAsync(
      'convert',
      [
        sourceAbs,
        '-auto-orient',
        '-strip',
        '-resize',
        `${spec.maxWidth}x>`,
        '-quality',
        String(spec.quality),
        '-define',
        'webp:method=4',
        `webp:${tmpOut}`,
      ],
      { timeout: 25_000 }
    );
    const stat = await fs.stat(tmpOut);
    await fs.rename(tmpOut, outAbs);
    return stat.size;
  } finally {
    await fs.unlink(tmpOut).catch(() => {});
  }
}

async function runPool<T>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let idx = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (idx < items.length) {
        const cur = idx++;
        await fn(items[cur]);
      }
    })
  );
}

/**
 * Audits `src/assets/images` and `public/` for complete WebP coverage and optionally generates
 * missing `.webp` counterparts and responsive mobile-4G breakpoints for heavy assets.
 */
export async function auditAndOptimizeStaticWebpAssets(options?: {
  rootDir?: string;
  generateMissing?: boolean;
  dryRun?: boolean;
}): Promise<AssetAuditReport> {
  const rootDir = options?.rootDir ?? process.cwd();
  const generateMissing = options?.generateMissing ?? true;
  const dryRun = options?.dryRun ?? false;

  const report: AssetAuditReport = {
    srcAssetsSourceCount: 0,
    srcAssetsMissingBreakpoints: [],
    publicRasterCount: 0,
    publicIntentionalPngCount: 0,
    publicMissingWebp: [],
    generatedWebpFiles: [],
    sourceBytesForNewWebp: 0,
    generatedWebpBytes: 0,
    oversizedWebpWarnings: [],
  };

  // 1. Audit src/assets/images/ against expected breakpoint contracts
  const srcImagesDir = path.join(rootDir, 'src/assets/images');
  const srcFiles = await walkFiles(srcImagesDir);
  const srcFileSet = new Set(srcFiles.map((f) => path.relative(rootDir, f).replace(/\\/g, '/')));
  const srcRaster = srcFiles.filter((f) => RASTER_EXT_RE.test(f));
  report.srcAssetsSourceCount = srcRaster.length;

  for (const abs of srcRaster) {
    const rel = path.relative(rootDir, abs).replace(/\\/g, '/');
    const stem = rel.replace(RASTER_EXT_RE, '');
    const specs = isHeroImageAsset(abs) ? DEFAULT_HERO_BREAKPOINTS : DEFAULT_LISTING_BREAKPOINTS;
    for (const bp of specs) {
      const expected = `${stem}${bp.suffix}.webp`;
      if (!srcFileSet.has(expected) || !(await isValidWebpFile(path.join(rootDir, expected)))) {
        report.srcAssetsMissingBreakpoints.push(expected);
      }
    }
  }

  // 2. Audit public/ and generate missing WebP variants for heavy assets
  const publicDir = path.join(rootDir, 'public');
  const publicFiles = await walkFiles(publicDir);
  const publicRaster = publicFiles.filter((f) => RASTER_EXT_RE.test(f));

  const tasks: Array<{
    sourceRel: string;
    sourceAbs: string;
    sourceSize: number;
    outRel: string;
    outAbs: string;
    spec: WebpBreakpointSpec;
  }> = [];

  for (const abs of publicRaster) {
    const rel = path.relative(rootDir, abs).replace(/\\/g, '/');
    const baseName = path.basename(abs).toLowerCase();
    if (INTENTIONAL_NON_WEBP_PUBLIC_FILES.has(baseName)) {
      report.publicIntentionalPngCount += 1;
      continue;
    }

    report.publicRasterCount += 1;
    const sourceStat = await fs.stat(abs);
    const stemRel = rel.replace(RASTER_EXT_RE, '');
    const specs: readonly WebpBreakpointSpec[] = PUBLIC_SPECIAL_PROFILES[rel] ?? [
      { suffix: '', maxWidth: 1440, quality: 82 },
    ];

    for (const spec of specs) {
      const outRel = `${stemRel}${spec.suffix}.webp`;
      const outAbs = path.join(rootDir, outRel);
      const valid = await isValidWebpFile(outAbs);
      if (!valid) {
        if (generateMissing && !dryRun) {
          tasks.push({
            sourceRel: rel,
            sourceAbs: abs,
            sourceSize: sourceStat.size,
            outRel,
            outAbs,
            spec,
          });
        } else {
          report.publicMissingWebp.push(outRel);
        }
      }
    }
  }

  if (tasks.length > 0 && generateMissing && !dryRun) {
    const concurrency = Math.max(2, Math.min(os.cpus().length || 4, 6));
    const seenSource = new Set<string>();
    await runPool(tasks, concurrency, async (task) => {
      const outBytes = await encodeWithConvert(task.sourceAbs, task.outAbs, task.spec);
      report.generatedWebpFiles.push(task.outRel);
      report.generatedWebpBytes += outBytes;
      if (!seenSource.has(task.sourceRel)) {
        seenSource.add(task.sourceRel);
        report.sourceBytesForNewWebp += task.sourceSize;
      }
    });

    // Re-verify all public raster images now have their WebP targets
    for (const task of tasks) {
      if (!(await isValidWebpFile(task.outAbs))) {
        report.publicMissingWebp.push(task.outRel);
      }
    }
  }

  // 3. Check mobile 4G weight guardrails on all generated/existing WebP files
  const allPublicAfter = await walkFiles(publicDir);
  for (const abs of [...srcFiles, ...allPublicAfter]) {
    if (!abs.toLowerCase().endsWith('.webp')) continue;
    const rel = path.relative(rootDir, abs).replace(/\\/g, '/');
    const st = await fs.stat(abs);
    // Single-file guardrail: -320w/-480w/-640w mobile breakpoints should stay <= 120 KB,
    // and full-size webp assets should stay <= 450 KB.
    const isSmallMobile = /-(?:320|480|640)w\.webp$/i.test(rel);
    const limitBytes = isSmallMobile ? 120 * 1024 : 450 * 1024;
    if (st.size > limitBytes) {
      report.oversizedWebpWarnings.push(`${rel} (${(st.size / 1024).toFixed(1)} KB)`);
    }
  }

  report.generatedWebpFiles.sort();
  return report;
}

const isCliEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCliEntry) {
  const dryRun = process.argv.includes('--check');
  const report = await auditAndOptimizeStaticWebpAssets({
    generateMissing: !dryRun,
    dryRun,
  });

  console.info('[webp-audit] src/assets/images fontes:', report.srcAssetsSourceCount);
  console.info(
    '[webp-audit] src/assets/images breakpoints faltantes:',
    report.srcAssetsMissingBreakpoints.length
  );
  console.info('[webp-audit] public/ imagens elegíveis:', report.publicRasterCount);
  console.info(
    '[webp-audit] public/ ícones PWA mantidos em PNG:',
    report.publicIntentionalPngCount
  );
  console.info('[webp-audit] public/ WebPs faltantes:', report.publicMissingWebp.length);
  if (report.generatedWebpFiles.length > 0) {
    const srcKb = (report.sourceBytesForNewWebp / 1024).toFixed(1);
    const webpKb = (report.generatedWebpBytes / 1024).toFixed(1);
    const pct =
      report.sourceBytesForNewWebp > 0
        ? (
            ((report.sourceBytesForNewWebp - report.generatedWebpBytes) /
              report.sourceBytesForNewWebp) *
            100
          ).toFixed(1)
        : '0.0';
    console.info(
      `[webp-audit] Gerados ${report.generatedWebpFiles.length} WebP(s): originais ${srcKb} KB -> WebP total ${webpKb} KB (-${pct}%)`
    );
  }
  if (report.oversizedWebpWarnings.length > 0) {
    console.warn('[webp-audit] Avisos de peso WebP:', report.oversizedWebpWarnings);
  }
  if (report.srcAssetsMissingBreakpoints.length > 0 || report.publicMissingWebp.length > 0) {
    console.error('[webp-audit] Faltando:', {
      src: report.srcAssetsMissingBreakpoints,
      public: report.publicMissingWebp,
    });
    process.exitCode = 1;
  }
}
