import {createRoot} from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { registerSupabaseTestInConsole } from './utils/supabaseTest';
import { initSafeServiceWorkerRegistration } from './utils/swRegistration';
import { initWebFontLoader } from './utils/webFontLoader';
import { cleanupArtStudioOnExit } from './utils/browserCleanup';
import { ACTIVE_CACHES } from './utils/swCacheStrategy';

registerSupabaseTestInConsole();
initWebFontLoader();

// Tier 1 Google Maps Platform Demo Key quota listeners (maps JS API & tile loading level)
if (typeof window !== 'undefined') {
  (window as Window & { gm_authFailure?: () => void }).gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };
  const origConsoleError = console.error;
  console.error = (...args: unknown[]) => {
    origConsoleError.apply(console, args);
    const msg = args.map((arg) => String(arg)).join(' ');
    if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  };
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  void initSafeServiceWorkerRegistration({
    isProd: import.meta.env.PROD,
    pwaDevEnabled: import.meta.env.VITE_PWA_DEV === 'true',
    baseUrl: import.meta.env.BASE_URL,
    serviceWorkerContainer: navigator.serviceWorker,
    register: () => {
      registerSW({
        immediate: true,
        onRegisterError(error) {
          console.warn('Falha ao registrar Service Worker:', error);
        },
      });
    },
  });
}

// Automatic background cache & temporary storage housekeeping on startup:
// in DEV (while editing/creating), purge stale CacheStorage/temp buffers so disk & RAM stay free;
// in PROD, keep CacheStorage & IndexedDB within tight bounds.
if (typeof window !== 'undefined') {
  const runStartupHousekeeping = () => {
    void cleanupArtStudioOnExit(
      import.meta.env.DEV
        ? {
            maxPreprocessRecords: 1,
            maxRenderRecords: 0,
            maxImageCacheEntries: 0,
            maxPageCacheEntries: 0,
            purgeCacheBuckets:
              import.meta.env.VITE_PWA_DEV === 'true' ? undefined : Array.from(ACTIVE_CACHES),
          }
        : {
            maxImageCacheEntries: 60,
            maxPageCacheEntries: 15,
          }
    );
  };
  const winIdle = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof winIdle.requestIdleCallback === 'function') {
    winIdle.requestIdleCallback(runStartupHousekeeping, { timeout: 2500 });
  } else {
    window.setTimeout(runStartupHousekeeping, 1200);
  }
}

createRoot(document.getElementById('root')!).render(<App />);
