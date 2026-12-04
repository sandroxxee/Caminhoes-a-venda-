import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';

const execFileAsync = promisify(execFile);

const RASTER_SOURCE_EXTS = new Set(['.jpg', '.jpeg', '.png']);

const DEFAULT_SKIP_SEGMENTS = ['aistudio'];
const DEFAULT_SKIP_FILES = new Set([
  'apple-touch-icon.png',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
]);

/**
 * Filename prefixes treated as wide hero/banner cover assets (matching
 * `isHeroAssetPath` in `src/utils/imageOptimization.ts`).
 */
export const DEFAULT_HERO_PREFIXES = [
  'hero_',
  'caminhao_destaque_',
  'showroom_',
  'patrocinio_',
  'novidade_',
  'leaderboard_',
  'sponsor_',
] as const;

export interface WebpBreakpointSpec {
  /** Filename suffix before `.webp` (e.g. "-320w", "-640w", or "" for full variant) */
  suffix: string;
  /** Maximum width in pixels (never upscaled beyond source width) */
  maxWidth: number;
  /** WebP quality (40-95) */
  quality: number;
}

export interface WebpBreakpointProfile {
  breakpoints: readonly WebpBreakpointSpec[];
}

export const DEFAULT_HERO_BREAKPOINTS: readonly WebpBreakpointSpec[] = [
  { suffix: '-640w', maxWidth: 640, quality: 76 },
  { suffix: '-1024w', maxWidth: 1024, quality: 80 },
  { suffix: '', maxWidth: 1440, quality: 82 },
];

export const DEFAULT_LISTING_BREAKPOINTS: readonly WebpBreakpointSpec[] = [
  { suffix: '-320w', maxWidth: 320, quality: 72 },
  { suffix: '-480w', maxWidth: 480, quality: 76 },
  { suffix: '-768w', maxWidth: 768, quality: 80 },
  { suffix: '', maxWidth: 1024, quality: 82 },
];

export interface WebpPreprocessPluginOptions {
  /** Project-relative source directories processed at buildStart (e.g. ['src/assets/images']) */
  sourceDirs?: string[];
  /** Whether to also generate sibling .webp assets for eligible images emitted in dist/ */
  includeDistDir?: boolean;
  /** Responsive breakpoint profiles for hero covers vs listing/card images */
  profiles?: {
    hero?: WebpBreakpointProfile;
    listing?: WebpBreakpointProfile;
  };
  /** Filename prefixes classified as hero/cover assets */
  heroPrefixes?: readonly string[];
  /** Legacy shorthand quality for full-size WebP outputs when `profiles` is omitted */
  quality?: number;
  /** Legacy shorthand quality for smaller responsive WebP outputs when `profiles` is omitted */
  smallQuality?: number;
  /** Legacy shorthand max width for hero full WebP */
  heroFullWidth?: number;
  /** Legacy shorthand max width for hero small WebP */
  heroSmallWidth?: number;
  /** Legacy shorthand max width for standard full WebP */
  standardFullWidth?: number;
  /** Legacy shorthand max width for standard small WebP */
  standardSmallWidth?: number;
  /** Number of variant conversions executed concurrently (default: min(CPU cores, 6)) */
  batchSize?: number;
  /** Disk cache directory relative to project root (default: 'node_modules/.cache/vite-webp-preprocess') */
  cacheDir?: string;
  /** Force regeneration even if valid up-to-date .webp files already exist on disk */
  forceRegenerate?: boolean;
  /** Path segments to exclude (default: ['aistudio']) */
  skipSegments?: readonly string[];
  /** Exact file basenames to skip (default: PWA manifest icons) */
  skipFileNames?: readonly string[];
  /** Default hero image base path (without extension) for responsive <link rel="preload"> enhancement */
  heroPreloadBasePath?: string;
}

export interface WebpPreprocessSummary {
  scannedSources: number;
  generatedFiles: number;
  cacheHits: number;
  skippedUpToDate: number;
  adoptedExisting: number;
  sourceBytesTotal: number;
  webpBytesTotal: number;
  durationMs: number;
  encoder: 'convert' | 'cwebp' | 'none';
}

interface CacheManifestEntry {
  cacheKey: string;
  size: number;
  sourceSize?: number;
  sourceMtimeMs?: number;
  specSignature?: string;
}

type CacheManifest = Record<string, CacheManifestEntry>;

let cachedEncoderPromise: Promise<'cwebp' | 'convert' | 'none'> | null = null;

/**
 * Identifies whether a raster image path belongs to the wide hero/banner profile.
 */
export function isHeroImageAsset(
  filePath: string,
  heroPrefixes: readonly string[] = DEFAULT_HERO_PREFIXES
): boolean {
  const baseName = path.basename(filePath).toLowerCase();
  return heroPrefixes.some((prefix) => baseName.startsWith(prefix.toLowerCase()));
}

/**
 * Determines whether a given raster file path is eligible for WebP preprocessing.
 */
export function shouldProcessImagePath(
  filePath: string,
  options?: {
    skipSegments?: readonly string[];
    skipFileNames?: ReadonlySet<string>;
  }
): boolean {
  const ext = path.extname(filePath).toLowerCase();
  if (!RASTER_SOURCE_EXTS.has(ext)) return false;

  const baseName = path.basename(filePath).toLowerCase();
  const skipFiles = options?.skipFileNames ?? DEFAULT_SKIP_FILES;
  if (skipFiles.has(baseName)) return false;

  const normalized = filePath.replace(/\\/g, '/').toLowerCase();
  const skipSegs = options?.skipSegments ?? DEFAULT_SKIP_SEGMENTS;
  for (const seg of skipSegs) {
    const cleanSeg = seg.trim().toLowerCase();
    if (!cleanSeg) continue;
    if (normalized.includes(`/${cleanSeg}/`) || normalized.startsWith(`${cleanSeg}/`)) {
      return false;
    }
  }

  return true;
}

/**
 * Resolves the responsive WebP output breakpoints for a source image aligned with
 * `src/utils/imageOptimization.ts`:
 * - Hero/banner images: 640w (mobile), 1024w (tablet/laptop), 1440w (desktop)
 * - Listing/card images: 320w (thumb), 480w (card 1x), 768w (card 2x/tablet), 1024w (detail)
 */
export function resolveWebpVariants(
  filePath: string,
  options?: WebpPreprocessPluginOptions & { includeResponsiveSmall?: boolean }
): WebpBreakpointSpec[] {
  const isHero = isHeroImageAsset(filePath, options?.heroPrefixes);

  let specs: readonly WebpBreakpointSpec[];
  if (isHero) {
    if (options?.profiles?.hero?.breakpoints?.length) {
      specs = options.profiles.hero.breakpoints;
    } else if (options?.heroFullWidth || options?.heroSmallWidth) {
      specs = [
        {
          suffix: '-640w',
          maxWidth: options.heroSmallWidth ?? 640,
          quality: options.smallQuality ?? 76,
        },
        {
          suffix: '-1024w',
          maxWidth: 1024,
          quality: options.quality ?? 80,
        },
        {
          suffix: '',
          maxWidth: options.heroFullWidth ?? 1440,
          quality: options.quality ?? 82,
        },
      ];
    } else {
      specs = DEFAULT_HERO_BREAKPOINTS;
    }
  } else {
    if (options?.profiles?.listing?.breakpoints?.length) {
      specs = options.profiles.listing.breakpoints;
    } else if (options?.standardFullWidth || options?.standardSmallWidth) {
      specs = [
        {
          suffix: '-320w',
          maxWidth: 320,
          quality: Math.max(60, (options.smallQuality ?? 76) - 4),
        },
        {
          suffix: '-480w',
          maxWidth: options.standardSmallWidth ?? 480,
          quality: options.smallQuality ?? 76,
        },
        {
          suffix: '-768w',
          maxWidth: 768,
          quality: options.quality ?? 80,
        },
        {
          suffix: '',
          maxWidth: options.standardFullWidth ?? 1024,
          quality: options.quality ?? 82,
        },
      ];
    } else {
      specs = DEFAULT_LISTING_BREAKPOINTS;
    }
  }

  const normalized = specs.map((bp) => ({
    suffix: bp.suffix,
    maxWidth: Math.max(120, Math.round(bp.maxWidth)),
    quality: clampQuality(bp.quality),
  }));

  if (options?.includeResponsiveSmall === false) {
    const full = normalized.find((bp) => bp.suffix === '') ?? normalized[normalized.length - 1];
    return [full];
  }

  return normalized;
}

/**
 * Enhances the Hero `<link rel="preload" as="image" ...>` in index.html with responsive
 * `imagesrcset` derived directly from the configured hero breakpoints and `imagesizes="100vw"`.
 */
export function injectResponsiveHeroPreload(
  html: string,
  heroBasePath = '/src/assets/images/hero_actros_highway_1794670548233',
  heroBreakpoints: readonly WebpBreakpointSpec[] = DEFAULT_HERO_BREAKPOINTS
): string {
  const fullWebp = `${heroBasePath}.webp`;
  const heroStem = path.posix.basename(heroBasePath).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sorted = [...heroBreakpoints].sort((a, b) => a.maxWidth - b.maxWidth);
  const srcSetValue = sorted
    .map((bp) => `${heroBasePath}${bp.suffix}.webp ${bp.maxWidth}w`)
    .join(', ');

  const preloadLinkRegex = new RegExp(
    `<link\\b[^>]*rel=["']preload["'][^>]*href=["'][^"']*${heroStem}(?:-[a-zA-Z0-9_-]+)?\\.webp["'][^>]*\\/?>`,
    'i'
  );

  return html.replace(preloadLinkRegex, (tag) => {
    let updated = tag.replace(/href=["'][^"']*\.webp["']/i, `href="${fullWebp}"`);
    if (/\bimagesrcset=/i.test(updated)) {
      updated = updated.replace(/imagesrcset=["'][^"']*["']/i, `imagesrcset="${srcSetValue}"`);
    } else {
      const attrs = ` imagesrcset="${srcSetValue}" imagesizes="100vw"`;
      updated = updated.endsWith('/>')
        ? `${updated.slice(0, -2)}${attrs} />`
        : `${updated.slice(0, -1)}${attrs}>`;
    }
    return updated;
  });
}

function clampQuality(value: number): number {
  return Math.max(40, Math.min(95, Math.round(value)));
}

function buildSpecSignature(variant: WebpBreakpointSpec): string {
  return `${variant.suffix || 'full'}-w${variant.maxWidth}-q${variant.quality}`;
}

/**
 * Reads only the first 12 bytes of a file to confirm it is a valid RIFF....WEBP binary.
 */
async function hasValidWebpMagic(filePath: string): Promise<boolean> {
  let handle: fs.FileHandle | null = null;
  try {
    handle = await fs.open(filePath, 'r');
    const header = Buffer.allocUnsafe(12);
    const { bytesRead } = await handle.read(header, 0, 12, 0);
    return (
      bytesRead === 12 &&
      header.subarray(0, 4).toString('ascii') === 'RIFF' &&
      header.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  } catch {
    return false;
  } finally {
    await handle?.close().catch(() => {});
  }
}

async function walkFilesRecursive(
  dir: string,
  skipSegments: readonly string[] = DEFAULT_SKIP_SEGMENTS
): Promise<string[]> {
  const results: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const normalized = fullPath.replace(/\\/g, '/').toLowerCase();
    if (skipSegments.some((seg) => normalized.includes(`/${seg.toLowerCase()}/`))) {
      continue;
    }
    if (entry.isDirectory()) {
      results.push(...(await walkFilesRecursive(fullPath, skipSegments)));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

async function detectWebpEncoder(): Promise<'cwebp' | 'convert' | 'none'> {
  if (!cachedEncoderPromise) {
    cachedEncoderPromise = (async () => {
      try {
        await execFileAsync('cwebp', ['-version'], { timeout: 3000 });
        return 'cwebp' as const;
      } catch {
        // Fallback to ImageMagick convert
      }
      try {
        await execFileAsync('convert', ['-version'], { timeout: 3000 });
        return 'convert' as const;
      } catch {
        return 'none' as const;
      }
    })();
  }
  return cachedEncoderPromise;
}

async function encodeWebpBuffer(
  encoder: 'cwebp' | 'convert',
  sourcePath: string,
  tempOutPath: string,
  variant: WebpBreakpointSpec
): Promise<Buffer> {
  if (encoder === 'cwebp') {
    const args = [
      '-quiet',
      '-q',
      String(variant.quality),
      '-m',
      '2',
      '-mt',
      '-resize',
      String(variant.maxWidth),
      '0',
      sourcePath,
      '-o',
      tempOutPath,
    ];
    await execFileAsync('cwebp', args, { timeout: 15_000 });
  } else {
    // ImageMagick: `Wx>` resizes proportionally only when source width exceeds W (never upscales).
    // `webp:method=2` cuts CPU encode time ~2.5-3x vs method=4 with near-identical byte size.
    const args = [
      sourcePath,
      '-auto-orient',
      '-strip',
      '-resize',
      `${variant.maxWidth}x>`,
      '-quality',
      String(variant.quality),
      '-define',
      'webp:method=2',
      `webp:${tempOutPath}`,
    ];
    await execFileAsync('convert', args, { timeout: 15_000 });
  }
  return fs.readFile(tempOutPath);
}

async function loadCacheManifest(manifestPath: string): Promise<CacheManifest> {
  try {
    const raw = await fs.readFile(manifestPath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CacheManifest) : {};
  } catch {
    return {};
  }
}

async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let nextIndex = 0;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const current = nextIndex;
        nextIndex += 1;
        await worker(items[current]);
      }
    })
  );
}

/**
 * Scans target directories and generates cached, responsive breakpoint `.webp` counterparts
 * for all eligible PNG/JPEG assets without ever failing the build if system encoders are absent.
 *
 * Uses a 3-tier cache to avoid redundant work during `buildStart`:
 * 1. Zero-read stat fast path (manifest matches source size/mtime + output size + breakpoint spec)
 * 2. Cold-manifest disk adoption (valid RIFF/WEBP file already on disk newer than source)
 * 3. Content-addressed SHA-1 disk cache + bounded parallel worker pool for missing/changed variants
 */
export async function preprocessImagesToWebp(config: {
  directories: Array<{ dir: string; includeResponsiveSmall: boolean }>;
  cacheDir: string;
  options?: WebpPreprocessPluginOptions;
}): Promise<WebpPreprocessSummary> {
  const startedAt = performance.now();
  const encoder = await detectWebpEncoder();
  const summary: WebpPreprocessSummary = {
    scannedSources: 0,
    generatedFiles: 0,
    cacheHits: 0,
    skippedUpToDate: 0,
    adoptedExisting: 0,
    sourceBytesTotal: 0,
    webpBytesTotal: 0,
    durationMs: 0,
    encoder,
  };

  if (encoder === 'none') {
    summary.durationMs = Math.round(performance.now() - startedAt);
    return summary;
  }

  const opts = config.options ?? {};
  const forceRegenerate = opts.forceRegenerate === true;
  const skipSegments = opts.skipSegments ?? DEFAULT_SKIP_SEGMENTS;
  const skipFileNames = new Set(
    (opts.skipFileNames ?? Array.from(DEFAULT_SKIP_FILES)).map((name) => name.toLowerCase())
  );
  const defaultConcurrency = Math.max(2, Math.min(os.cpus().length || 4, 6));
  const concurrency = Math.max(1, Math.min(8, opts.batchSize ?? defaultConcurrency));

  await fs.mkdir(config.cacheDir, { recursive: true }).catch(() => {});
  const manifestPath = path.join(config.cacheDir, 'manifest.json');
  const manifest = await loadCacheManifest(manifestPath);
  let manifestDirty = false;

  const jobs: Array<{ sourcePath: string; includeResponsiveSmall: boolean }> = [];
  for (const target of config.directories) {
    const files = await walkFilesRecursive(target.dir, skipSegments);
    for (const filePath of files) {
      if (shouldProcessImagePath(filePath, { skipSegments, skipFileNames })) {
        jobs.push({
          sourcePath: filePath,
          includeResponsiveSmall: target.includeResponsiveSmall,
        });
      }
    }
  }

  summary.scannedSources = jobs.length;
  if (jobs.length === 0) {
    summary.durationMs = Math.round(performance.now() - startedAt);
    return summary;
  }

  interface PendingVariantTask {
    sourcePath: string;
    sourceSize: number;
    sourceMtimeMs: number;
    sourceHash: string;
    variant: WebpBreakpointSpec;
    specSignature: string;
    outputPath: string;
    cacheKey: string;
    cachedPath: string;
  }

  const pendingTasks: PendingVariantTask[] = [];

  // Phase 1: Fast stat & manifest inspection (reads zero source bytes when up-to-date)
  await runWithConcurrency(jobs, Math.min(concurrency * 2, 12), async ({ sourcePath, includeResponsiveSmall }) => {
    try {
      const sourceStat = await fs.stat(sourcePath);
      if (sourceStat.size < 1024) return;

      const sourceSize = sourceStat.size;
      const sourceMtimeMs = Math.trunc(sourceStat.mtimeMs);
      const ext = path.extname(sourcePath);
      const baseWithoutExt = sourcePath.slice(0, -ext.length);
      const variants = resolveWebpVariants(sourcePath, {
        ...opts,
        includeResponsiveSmall,
      });

      const variantsNeedingHash: Array<{
        variant: WebpBreakpointSpec;
        specSignature: string;
        outputPath: string;
        existingOutSize: number | null;
      }> = [];

      for (const variant of variants) {
        const outputPath = `${baseWithoutExt}${variant.suffix}.webp`;
        const specSignature = buildSpecSignature(variant);
        const manifestEntry = manifest[outputPath];
        const existingOutStat = await fs.stat(outputPath).catch(() => null);

        // Tier 1: Zero-read fast path via source size/mtime + output size + breakpoint spec
        if (
          !forceRegenerate &&
          manifestEntry &&
          existingOutStat &&
          existingOutStat.size === manifestEntry.size &&
          manifestEntry.sourceSize === sourceSize &&
          manifestEntry.sourceMtimeMs === sourceMtimeMs &&
          manifestEntry.specSignature === specSignature
        ) {
          summary.skippedUpToDate += 1;
          continue;
        }

        // Tier 2: Cold-manifest disk adoption (e.g. fresh container / cleared node_modules/.cache)
        if (
          !forceRegenerate &&
          !manifestEntry &&
          existingOutStat &&
          existingOutStat.size > 12 &&
          Math.trunc(existingOutStat.mtimeMs) >= sourceMtimeMs &&
          (await hasValidWebpMagic(outputPath))
        ) {
          manifest[outputPath] = {
            cacheKey: `adopted-${sourceSize}-${sourceMtimeMs}-${specSignature}`,
            size: existingOutStat.size,
            sourceSize,
            sourceMtimeMs,
            specSignature,
          };
          manifestDirty = true;
          summary.skippedUpToDate += 1;
          summary.adoptedExisting += 1;
          continue;
        }

        variantsNeedingHash.push({
          variant,
          specSignature,
          outputPath,
          existingOutSize: existingOutStat ? existingOutStat.size : null,
        });
      }

      if (variantsNeedingHash.length === 0) return;

      // Only read and hash the source file when at least one variant missed Tier 1 & Tier 2
      const sourceBuffer = await fs.readFile(sourcePath);
      const sourceHash = crypto.createHash('sha1').update(sourceBuffer).digest('hex');

      for (const item of variantsNeedingHash) {
        const cacheKey = `${sourceHash}-${item.specSignature}`;
        const manifestEntry = manifest[item.outputPath];

        // Content unchanged despite touched mtime: upgrade manifest metadata and skip encoding
        if (
          !forceRegenerate &&
          manifestEntry &&
          manifestEntry.cacheKey === cacheKey &&
          item.existingOutSize !== null &&
          item.existingOutSize === manifestEntry.size
        ) {
          manifest[item.outputPath] = {
            cacheKey,
            size: manifestEntry.size,
            sourceSize,
            sourceMtimeMs,
            specSignature: item.specSignature,
          };
          manifestDirty = true;
          summary.skippedUpToDate += 1;
          continue;
        }

        pendingTasks.push({
          sourcePath,
          sourceSize: sourceBuffer.length,
          sourceMtimeMs,
          sourceHash,
          variant: item.variant,
          specSignature: item.specSignature,
          outputPath: item.outputPath,
          cacheKey,
          cachedPath: path.join(config.cacheDir, `${cacheKey}.webp`),
        });
      }
    } catch {
      // Never abort production build if a single image cannot be inspected
    }
  });

  // Phase 2: Flattened parallel pool across all (source, variant) tasks that need generation/restore
  await runWithConcurrency(pendingTasks, concurrency, async (task) => {
    try {
      let webpBuffer: Buffer | null = forceRegenerate
        ? null
        : await fs.readFile(task.cachedPath).catch(() => null);

      if (webpBuffer && webpBuffer.length > 0) {
        summary.cacheHits += 1;
      } else {
        const tmpOut = path.join(
          config.cacheDir,
          `${task.cacheKey}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp.webp`
        );
        try {
          webpBuffer = await encodeWebpBuffer(encoder, task.sourcePath, tmpOut, task.variant);
          if (webpBuffer.length > 0) {
            await fs.rename(tmpOut, task.cachedPath).catch(async () => {
              await fs.unlink(tmpOut).catch(() => {});
            });
          }
        } finally {
          await fs.unlink(tmpOut).catch(() => {});
        }
      }

      if (!webpBuffer || webpBuffer.length === 0) return;

      // Always emit responsive resized variants; for full-size emit when smaller than source
      const shouldWrite = task.variant.suffix !== '' || webpBuffer.length < task.sourceSize;
      if (shouldWrite) {
        await fs.writeFile(task.outputPath, webpBuffer);
        manifest[task.outputPath] = {
          cacheKey: task.cacheKey,
          size: webpBuffer.length,
          sourceSize: task.sourceSize,
          sourceMtimeMs: task.sourceMtimeMs,
          specSignature: task.specSignature,
        };
        manifestDirty = true;
        summary.generatedFiles += 1;
        summary.sourceBytesTotal += task.sourceSize;
        summary.webpBytesTotal += webpBuffer.length;
      }
    } catch {
      // Never abort production build if a single image cannot be converted
    }
  });

  if (manifestDirty) {
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8').catch(() => {});
  }

  summary.durationMs = Math.round(performance.now() - startedAt);
  return summary;
}

/**
 * Vite build plugin that automatically pre-processes PNG/JPEG images into optimized
 * breakpoint-specific WebP variants (Hero: 640w/1024w/1440w; Listing: 320w/480w/768w/1024w)
 * and upgrades the Home hero preload tag with responsive `imagesrcset` for faster LCP.
 */
export function webpPreprocessPlugin(options: WebpPreprocessPluginOptions = {}): Plugin {
  let rootDir = process.cwd();
  let outDir = 'dist';

  const sourceDirs = options.sourceDirs ?? ['src/assets/images'];
  const includeDistDir = options.includeDistDir ?? true;
  const cacheRelDir = options.cacheDir ?? 'node_modules/.cache/vite-webp-preprocess';
  const heroPreloadBasePath =
    options.heroPreloadBasePath ?? '/src/assets/images/hero_actros_highway_1794670548233';
  const heroBreakpoints = options.profiles?.hero?.breakpoints ?? DEFAULT_HERO_BREAKPOINTS;

  return {
    name: 'cv-webp-preprocess',
    apply: 'build',
    configResolved(config) {
      rootDir = config.root || process.cwd();
      outDir = config.build.outDir || 'dist';
    },
    async buildStart() {
      const directories = sourceDirs.map((rel) => ({
        dir: path.resolve(rootDir, rel),
        includeResponsiveSmall: true,
      }));
      const summary = await preprocessImagesToWebp({
        directories,
        cacheDir: path.resolve(rootDir, cacheRelDir),
        options,
      });

      if (summary.generatedFiles > 0) {
        const savedKb = Math.max(0, (summary.sourceBytesTotal - summary.webpBytesTotal) / 1024).toFixed(1);
        const savedPct =
          summary.sourceBytesTotal > 0
            ? Math.max(
                0,
                ((summary.sourceBytesTotal - summary.webpBytesTotal) / summary.sourceBytesTotal) * 100
              ).toFixed(1)
            : '0.0';
        console.info(
          `[webp-preprocess] ${summary.generatedFiles} WebP por breakpoint gerado(s) em ${summary.durationMs}ms (${summary.encoder}, cache hits: ${summary.cacheHits}, pulados: ${summary.skippedUpToDate}, -${savedKb} kB / -${savedPct}%)`
        );
      } else if (summary.skippedUpToDate > 0) {
        console.info(
          `[webp-preprocess] ${summary.skippedUpToDate} WebP(s) atualizados em cache (${summary.durationMs}ms${summary.adoptedExisting > 0 ? `, ${summary.adoptedExisting} adotado(s) do disco` : ''})`
        );
      }
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return injectResponsiveHeroPreload(html, heroPreloadBasePath, heroBreakpoints);
      },
    },
    async closeBundle() {
      const distDir = path.resolve(rootDir, outDir);

      // Enhance final dist/index.html after Vite finishes rewriting __VITE_ASSET__ placeholders
      const distIndexHtml = path.join(distDir, 'index.html');
      try {
        const rawHtml = await fs.readFile(distIndexHtml, 'utf8');
        const updatedHtml = injectResponsiveHeroPreload(rawHtml, heroPreloadBasePath, heroBreakpoints);
        if (updatedHtml !== rawHtml) {
          await fs.writeFile(distIndexHtml, updatedHtml, 'utf8');
        }
      } catch {
        // Ignore if index.html is not present in custom library builds
      }

      if (!includeDistDir) return;
      const summary = await preprocessImagesToWebp({
        directories: [{ dir: distDir, includeResponsiveSmall: false }],
        cacheDir: path.resolve(rootDir, cacheRelDir),
        options,
      });

      if (summary.generatedFiles > 0) {
        const savedKb = Math.max(0, (summary.sourceBytesTotal - summary.webpBytesTotal) / 1024).toFixed(1);
        console.info(
          `[webp-preprocess] ${summary.generatedFiles} WebP gerado(s) em ${outDir}/ em ${summary.durationMs}ms (-${savedKb} kB)`
        );
      }
    },
  };
}
