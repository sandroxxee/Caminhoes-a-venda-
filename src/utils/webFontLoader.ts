import { isConstrainedNetwork } from './routePrefetch';

/**
 * Stage 1 (Essential): Only regular/bold weights needed for immediate first paint
 * (Plus Jakarta Sans 400/700 + Outfit 700), keeping initial font bandwidth minimal.
 */
export const ESSENTIAL_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Outfit:wght@700&family=Plus+Jakarta+Sans:wght@400;700&display=swap';

/**
 * Stage 2 (Extended): Secondary weights, italics, and JetBrains Mono loaded strictly
 * during browser idle time and skipped on Save-Data / 2G connections.
 */
export const EXTENDED_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@600;700;800&family=Outfit:ital,wght@0,500;0,600;0,800;0,900;1,700;1,800;1,900&family=Plus+Jakarta+Sans:ital,wght@0,500;0,600;0,800;1,700;1,800&display=swap';

const ESSENTIAL_LINK_ID = 'cv-fonts-essential';
const EXTENDED_LINK_ID = 'cv-fonts-extended';

export interface WebFontLoaderOptions {
  doc?: Document | null;
  constrainedNetwork?: boolean;
  onEssentialLoaded?: () => void;
}

/**
 * Injects a non-render-blocking Google Fonts stylesheet once per link ID.
 */
export function injectFontStylesheet(
  href: string,
  id: string,
  doc?: Document | null,
  onLoad?: () => void
): boolean {
  const targetDoc = doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  if (!targetDoc?.head || !href) return false;

  const existing =
    targetDoc.getElementById?.(id) ||
    targetDoc.head.querySelector?.(`link[href="${href.replace(/"/g, '\\"')}"]`);
  if (existing) {
    onLoad?.();
    return false;
  }

  try {
    const link = targetDoc.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    // Non-render-blocking stylesheet pattern (swaps to "all" as soon as CSS arrives)
    link.media = 'print';
    const activate = () => {
      link.media = 'all';
      onLoad?.();
    };
    link.onload = activate;
    link.onerror = () => {
      link.media = 'all';
    };
    targetDoc.head.appendChild(link);
    return true;
  } catch {
    return false;
  }
}

function scheduleAfterIdle(cb: () => void, timeoutMs = 2500): () => void {
  if (typeof window === 'undefined') return () => {};
  const w = window as Window & {
    requestIdleCallback?: (callback: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof w.requestIdleCallback === 'function') {
    const id = w.requestIdleCallback(cb, { timeout: timeoutMs });
    return () => w.cancelIdleCallback?.(id);
  }
  const timer = window.setTimeout(cb, Math.min(timeoutMs, 1500));
  return () => window.clearTimeout(timer);
}

/**
 * Progressive 2-stage Web Font Loader:
 * 1. Waits until after initial paint (rAF) to load essential 400/700 weights, freeing FCP bandwidth.
 * 2. Loads secondary weights and JetBrains Mono only during idle time on non-constrained networks.
 */
export function initWebFontLoader(options: WebFontLoaderOptions = {}): () => void {
  if (typeof window === 'undefined' && !options.doc) return () => {};

  const targetDoc = options.doc !== undefined ? options.doc : document;
  const constrained =
    options.constrainedNetwork !== undefined
      ? options.constrainedNetwork
      : isConstrainedNetwork();

  let cancelled = false;
  let cancelIdle: (() => void) | null = null;
  let rafId: number | null = null;

  const loadExtendedWhenIdle = () => {
    if (cancelled || constrained) return;
    cancelIdle = scheduleAfterIdle(() => {
      if (!cancelled) {
        injectFontStylesheet(EXTENDED_GOOGLE_FONTS_URL, EXTENDED_LINK_ID, targetDoc);
      }
    }, 2800);
  };

  const startEssentialLoad = () => {
    if (cancelled) return;
    injectFontStylesheet(ESSENTIAL_GOOGLE_FONTS_URL, ESSENTIAL_LINK_ID, targetDoc, () => {
      if (cancelled) return;
      targetDoc?.documentElement?.classList?.add('fonts-essential-ready');
      options.onEssentialLoaded?.();
      loadExtendedWhenIdle();
    });

    // Ensure extended fonts still schedule if Font Loading API resolves before onload
    const fontSet = (targetDoc as Document & { fonts?: { ready?: Promise<unknown> } })?.fonts;
    if (fontSet?.ready && !constrained) {
      void fontSet.ready.then(() => {
        if (!cancelled && !cancelIdle) {
          loadExtendedWhenIdle();
        }
      });
    }
  };

  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    rafId = window.requestAnimationFrame(() => {
      startEssentialLoad();
    });
  } else {
    startEssentialLoad();
  }

  return () => {
    cancelled = true;
    if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    cancelIdle?.();
  };
}
