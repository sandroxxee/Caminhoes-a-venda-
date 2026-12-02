export type PoolStrategy = 'round-robin' | 'failover';

export type AccountHealthStatus = 'disponivel' | 'em_cooldown' | 'erro_autenticacao';

export interface InternalGeminiAccount {
  id: string;
  label: string;
  envVar: string;
  apiKey: string;
  status: AccountHealthStatus;
  successCount: number;
  failureCount: number;
  cooldownUntil: number | null;
  lastUsedAt: string | null;
  lastErrorSummary: string | null;
}

export interface PublicGeminiAccount {
  id: string;
  label: string;
  envVar: string;
  status: AccountHealthStatus;
  successCount: number;
  failureCount: number;
  cooldownRemainingSec: number;
  lastUsedAt: string | null;
  lastErrorSummary: string | null;
}

export interface FailoverAttemptRecord {
  accountId: string;
  accountLabel: string;
  outcome: 'sucesso' | 'falha';
  statusCode?: number;
  reason?: string;
}

export interface PoolPublicSnapshot {
  strategy: PoolStrategy;
  totalAccounts: number;
  availableAccounts: number;
  accounts: PublicGeminiAccount[];
  recentEvents: Array<{
    timestamp: string;
    accountLabel: string;
    outcome: 'sucesso' | 'falha';
    detail: string;
  }>;
}

const QUOTA_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes for 429 quota exhaustion
const AUTH_COOLDOWN_MS = 30 * 60 * 1000;  // 30 minutes for 403 / invalid key
const TRANSIENT_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes for 5xx / timeout

/**
 * Loads all unique Gemini accounts configured in server environment variables.
 * Supports GEMINI_API_KEY, GEMINI_API_KEY_2..GEMINI_API_KEY_10, and comma-separated GEMINI_API_KEYS.
 * Never logs or exposes the raw key values.
 */
export function loadGeminiAccountsFromEnv(
  env: Record<string, string | undefined>
): InternalGeminiAccount[] {
  const rawEntries: Array<{ envVar: string; key: string }> = [];

  const primary = (env.GEMINI_API_KEY || '').trim();
  if (primary && primary !== 'MY_GEMINI_API_KEY') {
    rawEntries.push({ envVar: 'GEMINI_API_KEY', key: primary });
  }

  for (let i = 2; i <= 10; i++) {
    const varName = `GEMINI_API_KEY_${i}`;
    const val = (env[varName] || '').trim();
    if (val && val !== 'MY_GEMINI_API_KEY') {
      rawEntries.push({ envVar: varName, key: val });
    }
  }

  const listRaw = (env.GEMINI_API_KEYS || '').trim();
  if (listRaw) {
    const parts = listRaw
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== 'MY_GEMINI_API_KEY');
    parts.forEach((key, idx) => {
      rawEntries.push({ envVar: `GEMINI_API_KEYS[${idx + 1}]`, key });
    });
  }

  const customLabels = (env.GEMINI_ACCOUNT_LABELS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const seenKeys = new Set<string>();
  const accounts: InternalGeminiAccount[] = [];

  for (const entry of rawEntries) {
    if (seenKeys.has(entry.key)) continue;
    seenKeys.add(entry.key);
    const index = accounts.length;
    accounts.push({
      id: `conta-${index + 1}`,
      label: customLabels[index] || (index === 0 ? 'Conta Principal #1' : `Conta Reserva #${index + 1}`),
      envVar: entry.envVar,
      apiKey: entry.key,
      status: 'disponivel',
      successCount: 0,
      failureCount: 0,
      cooldownUntil: null,
      lastUsedAt: null,
      lastErrorSummary: null,
    });
  }

  return accounts;
}

/**
 * Classifies whether a Gemini failure should trigger automatic failover to the next account.
 */
export function classifyAccountFailure(statusCode?: number, rawMessage?: string): {
  retryNextAccount: boolean;
  status: AccountHealthStatus;
  cooldownMs: number;
  summary: string;
} {
  const msg = (rawMessage || '').toLowerCase();

  if (statusCode === 429 || msg.includes('resource_exhausted') || msg.includes('quota')) {
    return {
      retryNextAccount: true,
      status: 'em_cooldown',
      cooldownMs: QUOTA_COOLDOWN_MS,
      summary: 'Cota temporariamente esgotada (429)',
    };
  }

  const isExpiredKey =
    msg.includes('expired') ||
    msg.includes('expirada') ||
    msg.includes('expirado') ||
    msg.includes('renew the api key') ||
    msg.includes('api_key_expired');

  const isInvalidKey =
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('invalid api key') ||
    msg.includes('chave inválida');

  if (
    statusCode === 403 ||
    statusCode === 401 ||
    isExpiredKey ||
    isInvalidKey ||
    msg.includes('permission_denied') ||
    msg.includes('billing')
  ) {
    return {
      retryNextAccount: true,
      status: 'erro_autenticacao',
      cooldownMs: AUTH_COOLDOWN_MS,
      summary: isExpiredKey
        ? 'Chave de API expirada'
        : isInvalidKey
          ? 'Chave de API inválida'
          : 'Permissão negada ou faturamento inativo na conta',
    };
  }

  if (
    (statusCode !== undefined && statusCode >= 500) ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded')
  ) {
    return {
      retryNextAccount: true,
      status: 'em_cooldown',
      cooldownMs: TRANSIENT_COOLDOWN_MS,
      summary: 'Instabilidade temporária ou tempo limite excedido',
    };
  }

  return {
    retryNextAccount: false,
    status: 'disponivel',
    cooldownMs: 0,
    summary: 'Erro de requisição',
  };
}

export class VideoAccountPool {
  private accounts: InternalGeminiAccount[];
  private strategy: PoolStrategy;
  private rrCursor = 0;
  private recentEvents: PoolPublicSnapshot['recentEvents'] = [];
  private nowFn: () => number;

  constructor(
    accounts: InternalGeminiAccount[],
    initialStrategy: PoolStrategy = 'round-robin',
    nowFn: () => number = () => Date.now()
  ) {
    this.accounts = accounts;
    this.strategy = initialStrategy;
    this.nowFn = nowFn;
  }

  private refreshExpiredCooldowns(): void {
    const now = this.nowFn();
    for (const acc of this.accounts) {
      if (acc.cooldownUntil !== null && now >= acc.cooldownUntil) {
        acc.cooldownUntil = null;
        acc.status = 'disponivel';
      }
    }
  }

  getStrategy(): PoolStrategy {
    return this.strategy;
  }

  setStrategy(strategy: PoolStrategy): void {
    this.strategy = strategy;
  }

  resetCooldowns(): void {
    for (const acc of this.accounts) {
      acc.cooldownUntil = null;
      acc.status = 'disponivel';
      acc.lastErrorSummary = null;
    }
  }

  /**
   * Returns all configured accounts for server-side preflight checks and probes.
   * Server-only: NEVER serialize directly to HTTP responses.
   */
  getAccountsForProbe(): InternalGeminiAccount[] {
    this.refreshExpiredCooldowns();
    return [...this.accounts];
  }

  /**
   * Returns ordered candidate accounts for the current request:
   * - Respects preferredAccountId if valid and present.
   * - Orders healthy accounts first (using round-robin cursor or primary failover order),
   *   followed by cooldown accounts as last resort only if none are healthy.
   */
  getCandidateOrder(options?: {
    preferredAccountId?: string;
    strategyOverride?: PoolStrategy;
  }): InternalGeminiAccount[] {
    this.refreshExpiredCooldowns();
    if (this.accounts.length === 0) return [];

    const strategy = options?.strategyOverride ?? this.strategy;
    const healthy = this.accounts.filter((a) => a.status === 'disponivel');
    const cooling = this.accounts.filter((a) => a.status !== 'disponivel');

    let orderedHealthy: InternalGeminiAccount[];
    if (strategy === 'round-robin' && healthy.length > 0) {
      const start = this.rrCursor % healthy.length;
      orderedHealthy = [...healthy.slice(start), ...healthy.slice(0, start)];
      this.rrCursor = (this.rrCursor + 1) % healthy.length;
    } else {
      orderedHealthy = [...healthy];
    }

    // If all accounts are in cooldown, sort by soonest recovery so we still try the freshest one
    const orderedCooling = [...cooling].sort(
      (a, b) => (a.cooldownUntil ?? 0) - (b.cooldownUntil ?? 0)
    );

    const combined =
      orderedHealthy.length > 0 ? [...orderedHealthy] : [...orderedCooling];

    if (options?.preferredAccountId) {
      const preferredIdx = combined.findIndex((a) => a.id === options.preferredAccountId);
      if (preferredIdx > 0) {
        const [preferred] = combined.splice(preferredIdx, 1);
        combined.unshift(preferred);
      } else if (preferredIdx === -1) {
        const fromAll = this.accounts.find((a) => a.id === options.preferredAccountId);
        if (fromAll) {
          combined.unshift(fromAll);
        }
      }
    }

    return combined;
  }

  recordSuccess(accountId: string, detail = 'Vídeo gerado com sucesso'): void {
    const acc = this.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    acc.successCount += 1;
    acc.status = 'disponivel';
    acc.cooldownUntil = null;
    acc.lastErrorSummary = null;
    acc.lastUsedAt = new Date(this.nowFn()).toISOString();
    this.pushEvent(acc.label, 'sucesso', detail);
  }

  recordFailure(
    accountId: string,
    statusCode?: number,
    rawMessage?: string
  ): ReturnType<typeof classifyAccountFailure> {
    const classification = classifyAccountFailure(statusCode, rawMessage);
    const acc = this.accounts.find((a) => a.id === accountId);
    if (acc) {
      acc.failureCount += 1;
      acc.lastUsedAt = new Date(this.nowFn()).toISOString();
      acc.lastErrorSummary = classification.summary;
      if (classification.cooldownMs > 0) {
        acc.status = classification.status;
        acc.cooldownUntil = this.nowFn() + classification.cooldownMs;
      }
      this.pushEvent(acc.label, 'falha', classification.summary);
    }
    return classification;
  }

  private pushEvent(accountLabel: string, outcome: 'sucesso' | 'falha', detail: string): void {
    this.recentEvents.unshift({
      timestamp: new Date(this.nowFn()).toISOString(),
      accountLabel,
      outcome,
      detail,
    });
    if (this.recentEvents.length > 12) {
      this.recentEvents.length = 12;
    }
  }

  /**
   * Returns a strictly sanitized public snapshot (NEVER includes apiKey values).
   */
  getPublicSnapshot(): PoolPublicSnapshot {
    this.refreshExpiredCooldowns();
    const now = this.nowFn();
    const publicAccounts: PublicGeminiAccount[] = this.accounts.map((acc) => ({
      id: acc.id,
      label: acc.label,
      envVar: acc.envVar,
      status: acc.status,
      successCount: acc.successCount,
      failureCount: acc.failureCount,
      cooldownRemainingSec:
        acc.cooldownUntil && acc.cooldownUntil > now
          ? Math.ceil((acc.cooldownUntil - now) / 1000)
          : 0,
      lastUsedAt: acc.lastUsedAt,
      lastErrorSummary: acc.lastErrorSummary,
    }));

    return {
      strategy: this.strategy,
      totalAccounts: publicAccounts.length,
      availableAccounts: publicAccounts.filter((a) => a.status === 'disponivel').length,
      accounts: publicAccounts,
      recentEvents: [...this.recentEvents],
    };
  }
}
