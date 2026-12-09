import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { webpPreprocessPlugin } from './scripts/viteWebpPreprocessPlugin.ts';
import { chunkVisualizerPlugin } from './scripts/viteChunkVisualizerPlugin.ts';
import { resolveViteDevServerSettings } from './src/utils/viteDevServerConfig.ts';

const execFileAsync = promisify(execFile);
const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const COMPRESSIBLE_EXTS = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json', '.webmanifest']);
const OPTIMIZABLE_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg']);
const DEFAULT_BUILD_CONCURRENCY = Math.max(2, Math.min(os.cpus().length || 4, 6));

async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let cursor = 0;
  const slots = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(slots);
}

async function walkFilesRecursive(dir: string, skipSegments: readonly string[] = []): Promise<string[]> {
  const results: string[] = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (skipSegments.some((seg) => fullPath.includes(seg))) continue;
    if (entry.isDirectory()) {
      const nested = await walkFilesRecursive(fullPath, skipSegments);
      results.push(...nested);
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Generates pre-compressed Brotli (.br) and Gzip (.gz) assets during production builds
 * using async libuv threads + a content-hash disk cache so repeated builds stay fast.
 */
function brotliPrecompressPlugin(): Plugin {
  let outDir = 'dist';
  let rootDir = process.cwd();

  return {
    name: 'cv-brotli-precompress',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
      rootDir = config.root || process.cwd();
    },
    async closeBundle() {
      if (process.env.VITE_SKIP_BUILD_PRECOMPRESS === 'true') return;

      const distDir = path.resolve(rootDir, outDir);
      const cacheDir = path.resolve(rootDir, 'node_modules/.cache/vite-precompress');
      await fs.mkdir(cacheDir, { recursive: true }).catch(() => {});

      const files = await walkFilesRecursive(distDir, [`${path.sep}aistudio${path.sep}`]);
      const targets = files.filter((filePath) =>
        COMPRESSIBLE_EXTS.has(path.extname(filePath).toLowerCase())
      );

      let rawTotal = 0;
      let brTotal = 0;
      let compressedCount = 0;
      let cacheHits = 0;

      await runWithConcurrency(targets, DEFAULT_BUILD_CONCURRENCY, async (filePath) => {
        const stat = await fs.stat(filePath).catch(() => null);
        if (!stat || stat.size < 1024 || stat.size > 8 * 1024 * 1024) return;

        const content = await fs.readFile(filePath);
        const hash = crypto.createHash('sha1').update(content).digest('hex');
        const brCachePath = path.join(cacheDir, `${hash}.br`);
        const gzCachePath = path.join(cacheDir, `${hash}.gz`);

        let [br, gz] = await Promise.all([
          fs.readFile(brCachePath).catch(() => null),
          fs.readFile(gzCachePath).catch(() => null),
        ]);

        if (br && gz) {
          cacheHits += 1;
        } else {
          const [computedBr, computedGz] = await Promise.all([
            br
              ? Promise.resolve(br)
              : brotliCompressAsync(content, {
                  params: {
                    [zlibConstants.BROTLI_PARAM_QUALITY]: 6,
                    [zlibConstants.BROTLI_PARAM_SIZE_HINT]: content.length,
                  },
                }),
            gz ? Promise.resolve(gz) : gzipAsync(content, { level: 6 }),
          ]);
          br = computedBr;
          gz = computedGz;
          await Promise.all([
            fs.writeFile(brCachePath, br).catch(() => {}),
            fs.writeFile(gzCachePath, gz).catch(() => {}),
          ]);
        }

        const writes: Promise<void>[] = [];
        if (br.length < content.length) {
          writes.push(fs.writeFile(`${filePath}.br`, br));
          rawTotal += content.length;
          brTotal += br.length;
          compressedCount += 1;
        }
        if (gz.length < content.length) {
          writes.push(fs.writeFile(`${filePath}.gz`, gz));
        }
        if (writes.length > 0) await Promise.all(writes);
      });

      if (compressedCount > 0) {
        const savedPct = rawTotal > 0 ? (((rawTotal - brTotal) / rawTotal) * 100).toFixed(1) : '0.0';
        console.info(
          `[brotli] ${compressedCount} assets compressed (${(rawTotal / 1024).toFixed(1)} kB -> ${(brTotal / 1024).toFixed(1)} kB, -${savedPct}%, cache hits: ${cacheHits})`
        );
      }
    },
  };
}

/**
 * Optimizes built PNG/JPEG assets automatically during production builds using system
 * ImageMagick (`convert`) with a content-hash disk cache so repeated builds stay instant.
 */
function buildImageOptimizerPlugin(): Plugin {
  let outDir = 'dist';
  let rootDir = process.cwd();

  return {
    name: 'cv-build-image-optimizer',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
      rootDir = config.root || process.cwd();
    },
    async closeBundle() {
      if (process.env.VITE_SKIP_IMAGE_OPT === 'true') return;

      const distDir = path.resolve(rootDir, outDir);
      const cacheDir = path.resolve(rootDir, 'node_modules/.cache/vite-img-opt');
      await fs.mkdir(cacheDir, { recursive: true }).catch(() => {});

      const files = await walkFilesRecursive(distDir, [`${path.sep}aistudio${path.sep}`]);
      const targets = files.filter((f) => OPTIMIZABLE_IMAGE_EXTS.has(path.extname(f).toLowerCase()));
      if (targets.length === 0) return;

      let optimizedCount = 0;
      let savedBytes = 0;

      await runWithConcurrency(targets, DEFAULT_BUILD_CONCURRENCY, async (filePath) => {
        try {
          const ext = path.extname(filePath).toLowerCase();
          const original = await fs.readFile(filePath);
          if (original.length < 4096) return;

          const hash = crypto.createHash('sha1').update(original).digest('hex');
          const cachedPath = path.join(cacheDir, `${hash}${ext}`);

          let optimized: Buffer | null = await fs.readFile(cachedPath).catch(() => null);
          if (!optimized) {
            const tmpOut = `${cachedPath}.${process.pid}.tmp${ext}`;
            const args =
              ext === '.png'
                ? [filePath, '-strip', '-define', 'png:compression-level=9', tmpOut]
                : [filePath, '-strip', '-interlace', 'Plane', '-quality', '82', tmpOut];
            await execFileAsync('convert', args, { timeout: 10_000 });
            optimized = await fs.readFile(tmpOut);
            await fs.rename(tmpOut, cachedPath).catch(async () => {
              await fs.unlink(tmpOut).catch(() => {});
            });
          }

          if (optimized && optimized.length > 0 && optimized.length < original.length) {
            await fs.writeFile(filePath, optimized);
            optimizedCount += 1;
            savedBytes += original.length - optimized.length;
          }
        } catch {
          // Keep original image untouched if optimizer is unavailable or fails
        }
      });

      if (optimizedCount > 0) {
        console.info(
          `[image-opt] Optimized ${optimizedCount} image(s) (-${(savedBytes / 1024).toFixed(1)} kB)`
        );
      }
    },
  };
}

export default defineConfig(() => {
  // Shared dev-server resolver: keeps HMR active safely during normal dev while
  // completely disabling HMR, WebSocket, and file watching when DISABLE_HMR=true
  // in AI Studio's agent-editing environment.
  const devServer = resolveViteDevServerSettings(process.env);
  const pwaDevEnabled = devServer.pwaDevEnabled;

  return {
    cacheDir: 'node_modules/.vite',
    plugins: [
      react(),
      tailwindcss(),
      webpPreprocessPlugin({
        sourceDirs: ['src/assets/images'],
        includeDistDir: true,
        profiles: {
          hero: {
            breakpoints: [
              { suffix: '-640w', maxWidth: 640, quality: 76 },
              { suffix: '-1024w', maxWidth: 1024, quality: 80 },
              { suffix: '', maxWidth: 1440, quality: 82 },
            ],
          },
          listing: {
            breakpoints: [
              { suffix: '-320w', maxWidth: 320, quality: 72 },
              { suffix: '-480w', maxWidth: 480, quality: 76 },
              { suffix: '-768w', maxWidth: 768, quality: 80 },
              { suffix: '', maxWidth: 1024, quality: 82 },
            ],
          },
        },
      }),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Caminhões à Venda',
          short_name: 'Caminhões',
          description:
            'Compre, venda e negocie caminhões, carretas, implementos e máquinas pesadas mesmo com acesso offline ao catálogo.',
          theme_color: '#040a18',
          background_color: '#040a18',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'pt-BR',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**', '**/bundle-visualizer.html', '**/bundle-stats.json'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        },
        devOptions: {
          enabled: pwaDevEnabled,
          type: 'module',
          suppressWarnings: true,
        },
      }),
      buildImageOptimizerPlugin(),
      brotliPrecompressPlugin(),
      chunkVisualizerPlugin(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        html2canvas: path.resolve(
          import.meta.dirname,
          'node_modules/html2canvas/dist/html2canvas.esm.js'
        ),
      },
    },
    optimizeDeps: {
      entries: ['index.html', 'src/main.tsx'],
      holdUntilCrawlEnd: false,
      force: false,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'qrcode',
        '@supabase/supabase-js',
        'zod',
      ],
      exclude: [
        '@huggingface/transformers',
        'onnxruntime-web',
        'onnxruntime-common',
        'onnxruntime-node',
        'jspdf',
        'html2canvas',
        'canvg',
        '@google/genai',
        'express',
        'dotenv',
      ],
    },
    worker: {
      // Build dedicated image/video processing Web Workers (`imageProcessor.worker.ts`,
      // `videoFrameWorker.ts`) as native ES module workers matching `{ type: 'module' }`,
      // eliminating deprecated IIFE `inlineDynamicImports` overhead during build.
      format: 'es',
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      sourcemap: false,
      // Skip slow synchronous gzip-size reporting over 26+ MB ONNX/WASM & 65+ chunks;
      // actual Brotli/Gzip savings are reported faster by `brotliPrecompressPlugin`.
      reportCompressedSize: false,
      chunkSizeWarningLimit: 900,
      minify: 'oxc',
      rollupOptions: {
        output: {
          manualChunks(id) {
            // In Vite 8 (Rolldown), putting lazy-only libs (jspdf, html2canvas,
            // transformers/onnx, qrcode) in manualChunks can hoist Vite's shared
            // __vitePreload helper into them, causing index.html to preload megabytes
            // on Home. Only split core always-used vendors here and let dynamic
            // import() keep Admin, Studio, PDF, QR and AI depth strictly on-demand.
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
            if (id.includes('GeminiErrorDiagnosticPanel')) {
              return 'ai-diagnostics';
            }

            return undefined;
          },
        },
      },
    },
    server: {
      // Safe HMR activation: active by default in dev with overlay disabled, and
      // cleanly turned off (hmr: false, ws: false, watch: null) when DISABLE_HMR=true
      // in AI Studio so agent edits never trigger flicker or WebSocket reconnect errors.
      hmr: devServer.hmr,
      ws: devServer.ws,
      watch: devServer.watch,
      preTransformRequests: true,
      warmup: {
        clientFiles: [
          './src/main.tsx',
          './src/App.tsx',
          './src/context/AppContext.tsx',
          './src/components/Header.tsx',
          './src/pages/Home.tsx',
          './src/pages/ListingsPage.tsx',
        ],
      },
    },
  };
});
