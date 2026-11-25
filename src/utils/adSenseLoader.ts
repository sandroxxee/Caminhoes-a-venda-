import {
  buildAdSenseScriptUrl,
  isValidPublisherId,
  normalizePublisherId,
} from './adSenseSlots';

export type AdSenseScriptLoadStatus = 'idle' | 'loading' | 'loaded' | 'error';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export const COOKIE_CONSENT_EVENT = 'cv-cookie-consent-change';

const SCRIPT_MARKER_ATTR = 'data-cav-adsense-script';
const SCRIPT_PUBLISHER_ATTR = 'data-cav-publisher-id';

const inFlightLoads = new Map<string, Promise<AdSenseScriptLoadStatus>>();
const statusByPublisher = new Map<string, AdSenseScriptLoadStatus>();

export function getAdSenseScriptStatus(publisherId: string): AdSenseScriptLoadStatus {
  const normalized = normalizePublisherId(publisherId);
  if (!isValidPublisherId(normalized)) return 'idle';

  if (typeof document !== 'undefined') {
    const existing = document.head.querySelector<HTMLScriptElement>(
      `script[${SCRIPT_MARKER_ATTR}="true"]`
    );
    if (existing && existing.getAttribute(SCRIPT_PUBLISHER_ATTR) === normalized) {
      if (existing.dataset.cavLoaded === 'true') return 'loaded';
      if (existing.dataset.cavLoaded === 'error') return 'error';
      return statusByPublisher.get(normalized) || 'loading';
    }
  }

  return statusByPublisher.get(normalized) || 'idle';
}

export function hasCookieConsentAccepted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('cv_cookie_consent') === 'true';
  } catch {
    return false;
  }
}

/**
 * Ensures the official Google AdSense async script is loaded exactly once in document.head
 * with crossorigin="anonymous" and validated `ca-pub-*` client parameter.
 */
export function ensureAdSenseScriptLoaded(
  publisherId: string
): Promise<AdSenseScriptLoadStatus> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve('idle');
  }

  const normalized = normalizePublisherId(publisherId);
  const scriptUrl = buildAdSenseScriptUrl(normalized);
  if (!scriptUrl) {
    return Promise.resolve('idle');
  }

  const existing = document.head.querySelector<HTMLScriptElement>(
    `script[${SCRIPT_MARKER_ATTR}="true"]`
  );

  if (existing) {
    const existingPub = existing.getAttribute(SCRIPT_PUBLISHER_ATTR);
    if (existingPub === normalized) {
      if (existing.dataset.cavLoaded === 'true') {
        statusByPublisher.set(normalized, 'loaded');
        return Promise.resolve('loaded');
      }
      const pending = inFlightLoads.get(normalized);
      if (pending) return pending;
      // Previous script attempt failed or became stale; remove before retrying so we never duplicate tags
      existing.remove();
    } else {
      existing.remove();
    }
  }

  const activePromise = inFlightLoads.get(normalized);
  if (activePromise) return activePromise;

  statusByPublisher.set(normalized, 'loading');

  const promise = new Promise<AdSenseScriptLoadStatus>((resolve) => {
    const script = document.createElement('script');
    script.async = true;
    script.src = scriptUrl;
    script.crossOrigin = 'anonymous';
    script.setAttribute(SCRIPT_MARKER_ATTR, 'true');
    script.setAttribute(SCRIPT_PUBLISHER_ATTR, normalized);

    script.addEventListener(
      'load',
      () => {
        script.dataset.cavLoaded = 'true';
        statusByPublisher.set(normalized, 'loaded');
        inFlightLoads.delete(normalized);
        resolve('loaded');
      },
      { once: true }
    );

    script.addEventListener(
      'error',
      () => {
        script.dataset.cavLoaded = 'error';
        statusByPublisher.set(normalized, 'error');
        inFlightLoads.delete(normalized);
        resolve('error');
      },
      { once: true }
    );

    document.head.appendChild(script);
  });

  inFlightLoads.set(normalized, promise);
  return promise;
}

/**
 * Safely triggers `adsbygoogle.push({})` at most once per `<ins>` element.
 */
export function pushAdSenseUnit(insElement: HTMLElement | null): boolean {
  if (typeof window === 'undefined' || !insElement) return false;

  const alreadyInitialized =
    insElement.getAttribute('data-adsbygoogle-status') === 'done' ||
    insElement.getAttribute('data-cav-pushed') === 'true';

  if (alreadyInitialized) return false;

  try {
    insElement.setAttribute('data-cav-pushed', 'true');
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.push({});
    return true;
  } catch {
    return false;
  }
}
