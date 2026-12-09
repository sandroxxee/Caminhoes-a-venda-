import type http from 'node:http';
import type { ServerOptions } from 'vite';

export interface ViteDevEnvInput {
  DISABLE_HMR?: string;
  VITE_ENABLE_HMR?: string;
  VITE_HMR_OVERLAY?: string;
  VITE_HMR_CLIENT_PORT?: string;
  VITE_HMR_PROTOCOL?: string;
  VITE_HMR_HOST?: string;
  VITE_HMR_TIMEOUT_MS?: string;
  VITE_PWA_DEV?: string;
  K_SERVICE?: string;
  GOOGLE_RUNTIME?: string;
  APP_URL?: string;
}

export interface ResolvedViteDevServerSettings {
  hmrDisabled: boolean;
  pwaDevEnabled: boolean;
  hmr: ServerOptions['hmr'];
  ws: ServerOptions['ws'];
  watch: ServerOptions['watch'];
}

/**
 * Paths ignored by Chokidar when HMR file watching is active so heavy media artifacts,
 * generated WebP files, tests, docs, PDFs, and AI Studio metadata never trigger spurious
 * reloads or excessive CPU/inotify usage.
 */
export const DEFAULT_DEV_WATCH_IGNORED: readonly string[] = [
  '**/dist/**',
  '**/dev-dist/**',
  '**/data/**',
  '**/node_modules/**',
  '**/public/assets/aistudio/**',
  '**/src/assets/images/**/*.webp',
  '**/*.test.ts',
  '**/*.test.tsx',
  '**/*.md',
  '**/*.pdf',
  '**/.aistudio/**',
  '**/.playwright-cli/**',
  '**/supabase/**',
  '**/scripts/**',
  '**/server.ts',
];

function parsePositiveInt(raw?: string): number | undefined {
  if (!raw) return undefined;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function normalizeWsProtocol(raw?: string): 'ws' | 'wss' | undefined {
  const value = raw?.trim().toLowerCase();
  if (value === 'ws' || value === 'wss') return value;
  return undefined;
}

export function isHostedAiStudioRuntime(env: ViteDevEnvInput): boolean {
  if (env.K_SERVICE?.trim() || env.GOOGLE_RUNTIME?.trim()) return true;
  const appUrl = env.APP_URL?.trim().toLowerCase() || '';
  return appUrl.includes('.run.app') && (appUrl.includes('ais-dev-') || appUrl.includes('ais-pre-'));
}

/**
 * Resolves safe Vite 8 dev-server HMR, WebSocket, and file-watcher configuration.
 *
 * Security & AI Studio compatibility rules:
 * - `DISABLE_HMR=true` ALWAYS wins and disables `hmr`, `ws`, and `watch` completely so
 *   automated AI Studio agent edits never cause UI flicker, reconnect storms, or WS errors.
 * - Inside hosted Cloud Run / AI Studio runtimes (`K_SERVICE`, `GOOGLE_RUNTIME`, or `ais-*.run.app`),
 *   HMR is disabled by default unless `VITE_ENABLE_HMR=true` is explicitly set.
 * - Outside hosted runtimes, HMR is active with `overlay: false` by default and WebSocket
 *   attaches cleanly to the Express `httpServer` when provided.
 */
export function resolveViteDevServerSettings(
  env: ViteDevEnvInput,
  options?: { httpServer?: http.Server }
): ResolvedViteDevServerSettings {
  const explicitlyDisabled = env.DISABLE_HMR?.trim().toLowerCase() === 'true';
  const explicitlyOptedOut = env.VITE_ENABLE_HMR?.trim().toLowerCase() === 'false';
  const explicitlyOptedIn = env.VITE_ENABLE_HMR?.trim().toLowerCase() === 'true';
  const hostedDisabled = isHostedAiStudioRuntime(env) && !explicitlyOptedIn;
  const hmrDisabled = explicitlyDisabled || explicitlyOptedOut || hostedDisabled;

  const pwaDevEnabled = env.VITE_PWA_DEV?.trim().toLowerCase() === 'true';

  if (hmrDisabled) {
    return {
      hmrDisabled: true,
      pwaDevEnabled,
      hmr: false,
      ws: false,
      watch: null,
    };
  }

  const hmrOverlay = env.VITE_HMR_OVERLAY?.trim().toLowerCase() === 'true';
  const hmrClientPort = parsePositiveInt(env.VITE_HMR_CLIENT_PORT);
  const hmrProtocol = normalizeWsProtocol(env.VITE_HMR_PROTOCOL);
  const hmrHost = env.VITE_HMR_HOST?.trim() || undefined;
  const wsTimeout = parsePositiveInt(env.VITE_HMR_TIMEOUT_MS) ?? 30_000;

  return {
    hmrDisabled: false,
    pwaDevEnabled,
    hmr: {
      overlay: hmrOverlay,
    },
    ws: {
      ...(options?.httpServer ? { server: options.httpServer } : {}),
      timeout: wsTimeout,
      ...(hmrClientPort ? { clientPort: hmrClientPort } : {}),
      ...(hmrProtocol ? { protocol: hmrProtocol } : {}),
      ...(hmrHost ? { host: hmrHost } : {}),
    },
    watch: {
      ignored: [...DEFAULT_DEV_WATCH_IGNORED],
      awaitWriteFinish: {
        stabilityThreshold: 120,
        pollInterval: 30,
      },
    },
  };
}

/**
 * Vite 8 still injects `/@vite/client` in middleware dev mode even when `hmr: false` and `ws: false`,
 * and its default client attempts a WebSocket connection to port 24678 (throwing an unhandled
 * `WebSocket closed without opened.` rejection behind reverse proxies).
 * Serving this WebSocket-free ESM stub preserves `updateStyle` / `removeStyle` / `createHotContext`
 * while eliminating all HMR WebSocket errors.
 */
export function buildNoopViteClientStub(): string {
  return `const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
  }
  sheetsMap.delete(id);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay {}
`;
}
