export interface SwRegistrationEnv {
  isProd: boolean;
  pwaDevEnabled: boolean;
  baseUrl?: string;
}

export interface SwPreflightResult {
  ok: boolean;
  reason?: 'redirect' | 'http-status' | 'content-type' | 'network-error';
  status?: number;
}

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<{
  type?: string;
  redirected?: boolean;
  status: number;
  headers: { get(name: string): string | null };
}>;

export interface ServiceWorkerRegistrationLike {
  active?: { scriptURL?: string } | null;
  installing?: { scriptURL?: string } | null;
  waiting?: { scriptURL?: string } | null;
  unregister(): Promise<boolean>;
}

export interface ServiceWorkerContainerLike {
  getRegistrations(): Promise<readonly ServiceWorkerRegistrationLike[]>;
}

/**
 * Production builds always register the Service Worker (`dist/sw.js`).
 * Development only registers `/dev-sw.js` when explicitly opted in via `VITE_PWA_DEV=true`,
 * preventing cloud HTTPS proxy auth redirects from failing SW registration in dev.
 */
export function shouldRegisterServiceWorker(env: SwRegistrationEnv): boolean {
  return env.isProd || env.pwaDevEnabled;
}

export function resolveServiceWorkerScriptUrl(env: Pick<SwRegistrationEnv, 'isProd' | 'baseUrl'>): string {
  const rawBase = env.baseUrl || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return env.isProd ? `${normalizedBase}sw.js` : `${normalizedBase}dev-sw.js?dev-sw`;
}

/**
 * Verifies that the Service Worker script URL returns HTTP 200 JavaScript with zero redirects.
 * Per W3C Service Worker specification, any 3xx redirect (e.g., behind an auth/cloud proxy)
 * fails registration with `The script resource is behind a redirect`.
 */
export async function canRegisterServiceWorkerScript(
  scriptUrl: string,
  fetchImpl: FetchLike = fetch
): Promise<SwPreflightResult> {
  try {
    const response = await fetchImpl(scriptUrl, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'same-origin',
      cache: 'no-cache',
    });

    if (response.type === 'opaqueredirect' || response.redirected || (response.status >= 300 && response.status < 400)) {
      return { ok: false, reason: 'redirect', status: response.status };
    }

    if (response.status !== 200) {
      return { ok: false, reason: 'http-status', status: response.status };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const isJavaScript =
      contentType.includes('javascript') ||
      contentType.includes('ecmascript');

    if (!isJavaScript) {
      return { ok: false, reason: 'content-type', status: response.status };
    }

    return { ok: true, status: response.status };
  } catch {
    return { ok: false, reason: 'network-error' };
  }
}

/**
 * Removes leftover `/dev-sw.js` registrations when dev PWA mode is disabled so stale
 * development workers from earlier runs stop intercepting requests or logging errors.
 */
export async function unregisterStaleDevServiceWorkers(
  container: ServiceWorkerContainerLike | undefined
): Promise<number> {
  if (!container || typeof container.getRegistrations !== 'function') return 0;

  try {
    const registrations = await container.getRegistrations();
    let unregistered = 0;

    for (const registration of registrations) {
      const scriptUrl =
        registration.active?.scriptURL ||
        registration.waiting?.scriptURL ||
        registration.installing?.scriptURL ||
        '';
      if (scriptUrl.includes('dev-sw.js')) {
        const removed = await registration.unregister().catch(() => false);
        if (removed) unregistered += 1;
      }
    }

    return unregistered;
  } catch {
    return 0;
  }
}

export async function initSafeServiceWorkerRegistration(params: {
  isProd: boolean;
  pwaDevEnabled: boolean;
  baseUrl?: string;
  register: () => void;
  fetchImpl?: FetchLike;
  serviceWorkerContainer?: ServiceWorkerContainerLike;
}): Promise<{ registered: boolean; reason?: string }> {
  if (!shouldRegisterServiceWorker(params)) {
    await unregisterStaleDevServiceWorkers(params.serviceWorkerContainer);
    return { registered: false, reason: 'dev-disabled' };
  }

  const scriptUrl = resolveServiceWorkerScriptUrl(params);
  const preflight = await canRegisterServiceWorkerScript(scriptUrl, params.fetchImpl ?? fetch);

  if (!preflight.ok) {
    return { registered: false, reason: preflight.reason || 'preflight-failed' };
  }

  params.register();
  return { registered: true };
}
