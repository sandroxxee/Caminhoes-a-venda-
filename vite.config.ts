import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompressSync, constants as zlibConstants, gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { webpPreprocessPlugin } from './scripts/viteWebpPreprocessPlugin.ts';

const execFileAsync = promisify(execFile);

const COMPRESSIBLE_EXTS = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json', '.webmanifest']);
const OPTIMIZABLE_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg']);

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
 * and reports Brotli compression savings without slowing down dev mode.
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
      const distDir = path.resolve(rootDir, outDir);
      const files = await walkFilesRecursive(distDir, [`${path.sep}aistudio${path.sep}`]);

      let rawTotal = 0;
      let brTotal = 0;
      let compressedCount = 0;

      await Promise.all(
        files.map(async (filePath) => {
          const ext = path.extname(filePath).toLowerCase();
          if (!COMPRESSIBLE_EXTS.has(ext)) return;

          const stat = await fs.stat(filePath).catch(() => null);
          if (!stat || stat.size < 1024 || stat.size > 8 * 1024 * 1024) return;

          const content = await fs.readFile(filePath);
          const br = brotliCompressSync(content, {
            params: {
              [zlibConstants.BROTLI_PARAM_QUALITY]: 6,
              [zlibConstants.BROTLI_PARAM_SIZE_HINT]: content.length,
            },
          });

          if (br.length < content.length) {
            await fs.writeFile(`${filePath}.br`, br);
            rawTotal += content.length;
            brTotal += br.length;
            compressedCount += 1;
          }

          const gz = gzipSync(content, { level: 6 });
          if (gz.length < content.length) {
            await fs.writeFile(`${filePath}.gz`, gz);
          }
        })
      );

      if (compressedCount > 0) {
        const savedPct = rawTotal > 0 ? (((rawTotal - brTotal) / rawTotal) * 100).toFixed(1) : '0.0';
        console.info(
          `[brotli] ${compressedCount} assets compressed (${(rawTotal / 1024).toFixed(1)} kB -> ${(brTotal / 1024).toFixed(1)} kB, -${savedPct}%)`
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
      const distDir = path.resolve(rootDir, outDir);
      const cacheDir = path.resolve(rootDir, 'node_modules/.cache/vite-img-opt');
      await fs.mkdir(cacheDir, { recursive: true }).catch(() => {});

      const files = await walkFilesRecursive(distDir, [`${path.sep}aistudio${path.sep}`]);
      const targets = files.filter((f) => OPTIMIZABLE_IMAGE_EXTS.has(path.extname(f).toLowerCase()));
      if (targets.length === 0) return;

      let optimizedCount = 0;
      let savedBytes = 0;

      // Process in small parallel batches to stay fast without spiking CPU
      const batchSize = 4;
      for (let i = 0; i < targets.length; i += batchSize) {
        const batch = targets.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (filePath) => {
            try {
              const ext = path.extname(filePath).toLowerCase();
              const original = await fs.readFile(filePath);
              if (original.length < 4096) return;

              const hash = crypto.createHash('sha1').update(original).digest('hex');
              const cachedPath = path.join(cacheDir, `${hash}${ext}`);

              let optimized: Buffer | null = await fs.readFile(cachedPath).catch(() => null);
              if (!optimized) {
                const tmpOut = `${cachedPath}.tmp${ext}`;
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
          })
        );
      }

      if (optimizedCount > 0) {
        console.info(
          `[image-opt] Optimized ${optimizedCount} image(s) (-${(savedBytes / 1024).toFixed(1)} kB)`
        );
      }
    },
  };
}

export default defineConfig(() => {
  // HMR is disabled in AI Studio via DISABLE_HMR env var.
  // Do not modify—file watching is disabled to prevent flickering during agent edits.
  const hmrDisabled = process.env.DISABLE_HMR === 'true';
  // Production PWA (`dist/sw.js`) remains fully enabled during `vite build`.
  // In development behind cloud HTTPS proxies, opt in explicitly via VITE_PWA_DEV=true
  // to avoid `/dev-sw.js` redirect errors and unnecessary SW rebuild restarts.
  const pwaDevEnabled = process.env.VITE_PWA_DEV === 'true';
  const hmrClientPort = Number(process.env.VITE_HMR_CLIENT_PORT) || undefined;
  const hmrProtocol = process.env.VITE_HMR_PROTOCOL || undefined;
  const hmrHost = process.env.VITE_HMR_HOST || undefined;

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
          globIgnores: ['**/assets/aistudio/**'],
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
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      reportCompressedSize: true,
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true,
          drop_debugger: true,
          passes: 2,
          pure_getters: true,
        },
        format: {
          comments: false,
        },
      },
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

            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: hmrDisabled ? false : { overlay: false },
      // Keep Vite's WebSocket transport attached to the HTTP server (not port 24678) so
      // `@vite/client` connects cleanly over the HTTPS proxy without `[vite] failed to connect to websocket`.
      ws: {
        timeout: 30000,
        ...(hmrClientPort ? { clientPort: hmrClientPort } : {}),
        ...(hmrProtocol ? { protocol: hmrProtocol } : {}),
        ...(hmrHost ? { host: hmrHost } : {}),
      },
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: hmrDisabled
        ? null
        : {
            ignored: [
              '**/dist/**',
              '**/dev-dist/**',
              '**/data/**',
              '**/node_modules/**',
              '**/public/assets/aistudio/**',
              '**/src/assets/images/**/*.webp',
              '**/*.test.ts',
              '**/.aistudio/**',
            ],
            awaitWriteFinish: {
              stabilityThreshold: 120,
              pollInterval: 30,
            },
          },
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
