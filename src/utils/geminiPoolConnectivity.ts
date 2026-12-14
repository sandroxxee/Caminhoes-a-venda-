import {
  InternalGeminiAccount,
  PoolPublicSnapshot,
  VideoAccountPool,
  loadGeminiAccountsFromEnv,
} from './videoAccountPool';
import { sanitizeLogString } from './videoDebugLogger';

export type GeminiPoolBinding = 'multi-key-pool' | 'primary-key' | 'pool-metadata';

export interface GeminiPoolEndpointSpec {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  model: string | null;
  poolBinding: GeminiPoolBinding;
  renderRelevant: boolean;
  description: string;
}

/**
 * Canonical registry of every Gemini API endpoint exposed by server.ts.
 * Must stay synchronized with app.get/post('/api/gemini/*') declarations.
 */
export const GEMINI_POOL_ENDPOINTS: readonly GeminiPoolEndpointSpec[] = [
  {
    id: 'video-accounts-status',
    method: 'GET',
    path: '/api/gemini/video-accounts',
    model: null,
    poolBinding: 'pool-metadata',
    renderRelevant: true,
    description: 'Snapshot sanitizado das contas e cooldowns do pool',
  },
  {
    id: 'video-accounts-strategy',
    method: 'POST',
    path: '/api/gemini/video-accounts/strategy',
    model: null,
    poolBinding: 'pool-metadata',
    renderRelevant: false,
    description: 'Alternância entre estratégia round-robin e failover do pool',
  },
  {
    id: 'video-accounts-reset',
    method: 'POST',
    path: '/api/gemini/video-accounts/reset-cooldowns',
    model: null,
    poolBinding: 'pool-metadata',
    renderRelevant: false,
    description: 'Reativação manual das chaves em cooldown no pool',
  },
  {
    id: 'video-accounts-check-get',
    method: 'GET',
    path: '/api/gemini/video-accounts/check',
    model: null,
    poolBinding: 'pool-metadata',
    renderRelevant: false,
    description: 'Consulta GET de conectividade e chaves do pool Gemini',
  },
  {
    id: 'video-accounts-check',
    method: 'POST',
    path: '/api/gemini/video-accounts/check',
    model: null,
    poolBinding: 'pool-metadata',
    renderRelevant: true,
    description: 'Verificação pré-renderização de conectividade e chaves do pool',
  },
  {
    id: 'gemini-diagnostics',
    method: 'GET',
    path: '/api/gemini/diagnostics',
    model: null,
    poolBinding: 'pool-metadata',
    renderRelevant: false,
    description: 'Diagnósticos recentes sanitizados do backend Gemini',
  },
  {
    id: 'video-diagnostics',
    method: 'GET',
    path: '/api/gemini/video-diagnostics',
    model: null,
    poolBinding: 'pool-metadata',
    renderRelevant: false,
    description: 'Alias de diagnósticos recentes de geração de vídeo Gemini',
  },
  {
    id: 'animate-video',
    method: 'POST',
    path: '/api/gemini/animate-video',
    model: 'gemini-omni-1.2-flash',
    poolBinding: 'multi-key-pool',
    renderRelevant: true,
    description: 'Geração de vídeo IA via Interactions API com rotação multi-conta',
  },
  {
    id: 'direct-video-4k',
    method: 'POST',
    path: '/api/gemini/direct-video-4k',
    model: 'gemini-4-hydrogen',
    poolBinding: 'multi-key-pool',
    renderRelevant: true,
    description: 'Diretor de fotografia IA 4K com failover multi-conta',
  },
  {
    id: 'description',
    method: 'POST',
    path: '/api/gemini/description',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Geração de descrição comercial de veículo',
  },
  {
    id: 'extract-listing',
    method: 'POST',
    path: '/api/gemini/extract-listing',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Extração estruturada de campos de anúncio',
  },
  {
    id: 'assistant',
    method: 'POST',
    path: '/api/gemini/assistant',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Assistente executivo do painel administrativo',
  },
  {
    id: 'social-copy',
    method: 'POST',
    path: '/api/gemini/social-copy',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Copy multimodal para WhatsApp, Facebook e Instagram',
  },
  {
    id: 'creative-studio',
    method: 'POST',
    path: '/api/gemini/creative-studio',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Roteiros e legendas do Estúdio de Artes',
  },
  {
    id: 'promo-kit',
    method: 'POST',
    path: '/api/gemini/promo-kit',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Pacote promocional de divulgação após vídeo',
  },
  {
    id: 'paid-ads',
    method: 'POST',
    path: '/api/gemini/paid-ads',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Planejador de tráfego pago multi-canal',
  },
  {
    id: 'analyze-vehicle-image',
    method: 'POST',
    path: '/api/gemini/analyze-vehicle-image',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Diagnóstico visual de foto do caminhão no Estúdio de Artes',
  },
  {
    id: 'refine-vehicle-art',
    method: 'POST',
    path: '/api/gemini/refine-vehicle-art',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Refinamento de arte comercial no Estúdio de Artes',
  },
  {
    id: 'generate-image',
    method: 'POST',
    path: '/api/gemini/generate-image',
    model: 'gemini-3.1-flash-lite-image',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Geração de imagens promocionais no Estúdio Admin',
  },
  {
    id: 'pdf-blueprint',
    method: 'POST',
    path: '/api/gemini/pdf-blueprint',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Estruturação inteligente de PDFs A4 e Mobile (modo gratuito)',
  },
  {
    id: 'svg-icons',
    method: 'POST',
    path: '/api/gemini/svg-icons',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Criação de ícones vetoriais SVG/PNG sem API paga de imagem',
  },
  {
    id: 'sticker-3d-prompt',
    method: 'POST',
    path: '/api/gemini/sticker-3d-prompt',
    model: 'gemini-4-hydrogen',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Geração de textos e prompts para cartaz 3D',
  },
  {
    id: 'commercial-voiceover',
    method: 'POST',
    path: '/api/gemini/commercial-voiceover',
    model: 'gemini-3.8-flash-lite-tts',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Locução comercial em português brasileiro via Gemini 3.8 TTS',
  },
  {
    id: 'flow-scene-prompt',
    method: 'POST',
    path: '/api/gemini/flow-scene-prompt',
    model: 'gemini-3.5-flash-lite',
    poolBinding: 'primary-key',
    renderRelevant: false,
    description: 'Adaptação econômica de prompts cinematográficos para Google Flow via Gemini 3.5 Flash Lite',
  },
] as const;

export type GeminiKeyConnectivityState =
  | 'disponivel'
  | 'expirada'
  | 'invalida'
  | 'sem_permissao'
  | 'limitada_429'
  | 'modelo_indisponivel'
  | 'indisponivel'
  | 'ausente';

export interface GeminiKeyProbeOutcome {
  ok: boolean;
  statusCode?: number;
  message?: string;
  latencyMs?: number;
}

export interface KeyModelProbeResult {
  model: string;
  state: GeminiKeyConnectivityState;
  ok: boolean;
  statusCode?: number;
  latencyMs: number;
  detail: string;
}

export interface KeyHealthReportEntry {
  accountId: string;
  accountLabel: string;
  envVar: string;
  overallState: GeminiKeyConnectivityState;
  poolStatusBeforeProbe: InternalGeminiAccount['status'];
  cooldownRemainingSec: number;
  usableForRender: boolean;
  reason: string;
  modelChecks: KeyModelProbeResult[];
}

export interface EndpointConnectivityEntry {
  id: string;
  method: 'GET' | 'POST';
  path: string;
  model: string | null;
  poolBinding: GeminiPoolBinding;
  renderRelevant: boolean;
  status: 'online' | 'degradado' | 'indisponivel' | 'nao_configurado';
  httpStatus?: number;
  latencyMs: number;
  healthyKeysCount: number;
  totalKeysChecked: number;
  expiredAccountIds: string[];
  limitedAccountIds: string[];
  detail: string;
}

export interface GeminiPoolConnectivityReport {
  checkedAt: string;
  scope: 'render' | 'all';
  targetModel?: string;
  totalKeys: number;
  availableKeysCount: number;
  healthyKeys: KeyHealthReportEntry[];
  expiredKeys: KeyHealthReportEntry[];
  invalidKeys: KeyHealthReportEntry[];
  permissionDeniedKeys: KeyHealthReportEntry[];
  limitedKeys: KeyHealthReportEntry[];
  unavailableKeys: KeyHealthReportEntry[];
  allKeys: KeyHealthReportEntry[];
  endpointResults: EndpointConnectivityEntry[];
  summaryByEndpoint: {
    total: number;
    online: number;
    degraded: number;
    indisponivel: number;
    naoConfigurado: number;
  };
  canStartRender: boolean;
  recommendedAccountId: string | null;
  recommendedAccountLabel: string | null;
  blockingReason: string | null;
  warnings: string[];
  reportText: string;
  pool?: PoolPublicSnapshot;
}

export interface ValidatePoolConnectivityOptions {
  accounts?: InternalGeminiAccount[];
  env?: Record<string, string | undefined>;
  pool?: VideoAccountPool;
  scope?: 'render' | 'all';
  targetModel?: string;
  nowFn?: () => number;
  syncPool?: boolean;
  respectActiveCooldowns?: boolean;
  probeModelWithKey: (ctx: {
    account: InternalGeminiAccount;
    model: string;
    endpoints: GeminiPoolEndpointSpec[];
  }) => Promise<GeminiKeyProbeOutcome>;
  probeMetadataEndpoint?: (
    endpoint: GeminiPoolEndpointSpec
  ) => Promise<GeminiKeyProbeOutcome>;
}

/**
 * Classifies a low-level Gemini API probe failure into an actionable status
 * distinguishing expired keys, invalid keys, 429 rate limits, permission errors,
 * missing models (404), and transient/network outages.
 */
export function classifyGeminiProbeFailure(
  statusCode?: number,
  rawMessage?: string
): {
  state: GeminiKeyConnectivityState;
  detail: string;
  recordInPool: boolean;
} {
  const sanitized = sanitizeLogString(rawMessage || '', 260);
  const msg = (rawMessage || '').toLowerCase();

  if (
    statusCode === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests')
  ) {
    return {
      state: 'limitada_429',
      detail: 'Chave limitada por cota ou taxa de requisições (HTTP 429 RESOURCE_EXHAUSTED).',
      recordInPool: true,
    };
  }

  if (
    msg.includes('expired') ||
    msg.includes('expirada') ||
    msg.includes('expirado') ||
    msg.includes('renew the api key') ||
    msg.includes('api_key_expired')
  ) {
    return {
      state: 'expirada',
      detail: 'Chave Gemini expirada. Renove a chave em Settings > Secrets antes de renderizar.',
      recordInPool: true,
    };
  }

  if (
    statusCode === 401 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('invalid api key') ||
    msg.includes('unauthenticated')
  ) {
    return {
      state: 'invalida',
      detail: 'Chave Gemini inválida ou não autorizada.',
      recordInPool: true,
    };
  }

  if (
    statusCode === 403 ||
    msg.includes('permission_denied') ||
    msg.includes('permission denied') ||
    msg.includes('billing') ||
    msg.includes('forbidden')
  ) {
    return {
      state: 'sem_permissao',
      detail: 'Permissão negada ou faturamento pendente para esta chave/modelo (HTTP 403).',
      recordInPool: true,
    };
  }

  if (statusCode === 404 || msg.includes('not_found') || msg.includes('not found')) {
    return {
      state: 'modelo_indisponivel',
      detail: sanitized || 'Modelo ou endpoint não encontrado para esta conta (HTTP 404).',
      recordInPool: false,
    };
  }

  if (
    statusCode === 408 ||
    statusCode === 504 ||
    (statusCode !== undefined && statusCode >= 500) ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound') ||
    msg.includes('network') ||
    msg.includes('fetch failed')
  ) {
    return {
      state: 'indisponivel',
      detail: sanitized || 'Serviço Gemini temporariamente indisponível ou timeout de rede.',
      recordInPool: true,
    };
  }

  return {
    state: 'indisponivel',
    detail: sanitized || 'Falha de conectividade ao verificar a API do Gemini.',
    recordInPool: false,
  };
}

function stateSeverityRank(state: GeminiKeyConnectivityState): number {
  switch (state) {
    case 'expirada':
      return 6;
    case 'invalida':
      return 5;
    case 'sem_permissao':
      return 4;
    case 'limitada_429':
      return 3;
    case 'indisponivel':
      return 2;
    case 'modelo_indisponivel':
      return 1;
    case 'ausente':
      return 7;
    case 'disponivel':
    default:
      return 0;
  }
}

/**
 * Formats a concise Portuguese pre-render report summarizing expired keys,
 * rate-limited keys, endpoint connectivity, and whether video rendering can start.
 */
export function formatPreRenderConnectivityReport(
  report: Omit<GeminiPoolConnectivityReport, 'reportText'>
): string {
  const lines: string[] = [];

  if (report.totalKeys === 0) {
    lines.push('Nenhuma chave GEMINI_API_KEY configurada no pool do servidor.');
  } else {
    lines.push(
      `Pool Gemini: ${report.availableKeysCount}/${report.totalKeys} chave(s) disponível(is) | Endpoints online: ${report.summaryByEndpoint.online}/${report.summaryByEndpoint.total}.`
    );
  }

  if (report.expiredKeys.length > 0) {
    const labels = report.expiredKeys.map((k) => `${k.accountLabel} (${k.envVar})`).join(', ');
    lines.push(`Chaves expiradas (${report.expiredKeys.length}): ${labels}.`);
  }

  if (report.invalidKeys.length > 0) {
    const labels = report.invalidKeys.map((k) => `${k.accountLabel} (${k.envVar})`).join(', ');
    lines.push(`Chaves inválidas (${report.invalidKeys.length}): ${labels}.`);
  }

  if (report.limitedKeys.length > 0) {
    const labels = report.limitedKeys
      .map((k) =>
        k.cooldownRemainingSec > 0
          ? `${k.accountLabel} (${k.envVar}, pausa ${k.cooldownRemainingSec}s)`
          : `${k.accountLabel} (${k.envVar}, HTTP 429)`
      )
      .join(', ');
    lines.push(`Chaves limitadas por cota/429 (${report.limitedKeys.length}): ${labels}.`);
  }

  if (report.permissionDeniedKeys.length > 0) {
    const labels = report.permissionDeniedKeys
      .map((k) => `${k.accountLabel} (${k.envVar})`)
      .join(', ');
    lines.push(`Chaves sem permissão/faturamento (${report.permissionDeniedKeys.length}): ${labels}.`);
  }

  if (!report.canStartRender && report.blockingReason) {
    lines.push(`Bloqueio pré-renderização: ${report.blockingReason}`);
  } else if (report.recommendedAccountLabel) {
    lines.push(`Pronto para renderizar usando: ${report.recommendedAccountLabel}.`);
  }

  return lines.join(' ');
}

/**
 * Validates connectivity across all Gemini endpoints configured in the key pool,
 * checks API key status (detecting expired, invalid, and 429 rate-limited keys),
 * and produces a pre-render readiness report before starting video rendering.
 * Never exposes raw API key secrets.
 */
export async function validateGeminiPoolConnectivity(
  options: ValidatePoolConnectivityOptions
): Promise<GeminiPoolConnectivityReport> {
  const nowFn = options.nowFn ?? (() => Date.now());
  const scope = options.scope ?? 'all';
  const targetModel = options.targetModel;
  const syncPool = options.syncPool ?? true;
  const respectActiveCooldowns = options.respectActiveCooldowns ?? true;

  const baseAccounts =
    options.accounts ??
    (options.env ? loadGeminiAccountsFromEnv(options.env) : []);

  const pool =
    options.pool ??
    (baseAccounts.length > 0
      ? new VideoAccountPool(baseAccounts, 'round-robin', nowFn)
      : undefined);

  const publicSnapshotBefore = pool?.getPublicSnapshot();
  const snapshotMap = new Map(
    (publicSnapshotBefore?.accounts || []).map((a) => [a.id, a])
  );

  const selectedEndpoints = GEMINI_POOL_ENDPOINTS.filter((ep) => {
    if (scope === 'render') {
      if (!ep.renderRelevant) return false;
      if (targetModel && ep.model && ep.model !== targetModel) return false;
    }
    return true;
  });

  const modelEndpoints = selectedEndpoints.filter((ep) => ep.model !== null);
  const metadataEndpoints = selectedEndpoints.filter((ep) => ep.model === null);

  // Deduplicate model probes per unique model name
  const endpointsByModel = new Map<string, GeminiPoolEndpointSpec[]>();
  for (const ep of modelEndpoints) {
    if (!ep.model) continue;
    const list = endpointsByModel.get(ep.model) ?? [];
    list.push(ep);
    endpointsByModel.set(ep.model, list);
  }
  const uniqueModels = Array.from(endpointsByModel.keys());

  // Probe metadata endpoints (pool status, diagnostics, etc.)
  const metadataResults = new Map<string, GeminiKeyProbeOutcome>();
  for (const ep of metadataEndpoints) {
    if (options.probeMetadataEndpoint) {
      try {
        const res = await options.probeMetadataEndpoint(ep);
        metadataResults.set(ep.id, res);
      } catch (err: any) {
        metadataResults.set(ep.id, {
          ok: false,
          statusCode: Number(err?.status || err?.statusCode || 503),
          message: err?.message || 'Erro ao consultar endpoint de metadados do pool.',
          latencyMs: 0,
        });
      }
    } else {
      // Pool metadata endpoints are served directly from memory when pool exists
      metadataResults.set(ep.id, {
        ok: true,
        statusCode: 200,
        message: 'Endpoint de gerenciamento do pool operacional.',
        latencyMs: 1,
      });
    }
  }

  // Probe each account once per unique model
  const keyReports: KeyHealthReportEntry[] = [];
  const probeCache = new Map<string, KeyModelProbeResult>();

  for (const account of baseAccounts) {
    const snap = snapshotMap.get(account.id);
    const poolStatusBefore = snap?.status ?? account.status;
    const cooldownRemainingSec = snap?.cooldownRemainingSec ?? 0;

    // Determine which models apply to this account:
    // Primary account (index 0 / conta-1) serves primary-key + multi-key-pool routes;
    // backup accounts only serve multi-key-pool routes (unless scope === 'render' targets specific model).
    const isPrimary = account.envVar === 'GEMINI_API_KEY' || account.id === baseAccounts[0]?.id;
    const applicableModels = uniqueModels.filter((modelName) => {
      const eps = endpointsByModel.get(modelName) || [];
      if (isPrimary) return true;
      return eps.some((ep) => ep.poolBinding === 'multi-key-pool');
    });

    const modelChecks: KeyModelProbeResult[] = [];

    if (respectActiveCooldowns && poolStatusBefore === 'em_cooldown' && cooldownRemainingSec > 0) {
      for (const modelName of applicableModels) {
        const result: KeyModelProbeResult = {
          model: modelName,
          state: 'limitada_429',
          ok: false,
          statusCode: 429,
          latencyMs: 0,
          detail: `Conta em pausa de cooldown (${cooldownRemainingSec}s restantes) após limite recente.`,
        };
        modelChecks.push(result);
        probeCache.set(`${account.id}::${modelName}`, result);
      }
    } else {
      for (const modelName of applicableModels) {
        const eps = endpointsByModel.get(modelName) || [];
        const started = nowFn();
        let rawOutcome: GeminiKeyProbeOutcome;
        try {
          rawOutcome = await options.probeModelWithKey({
            account,
            model: modelName,
            endpoints: eps,
          });
        } catch (err: any) {
          rawOutcome = {
            ok: false,
            statusCode: Number(err?.status || err?.statusCode || 503),
            message: err?.message || 'Erro de transporte ao testar conectividade Gemini.',
            latencyMs: Math.max(0, nowFn() - started),
          };
        }

        const latencyMs = rawOutcome.latencyMs ?? Math.max(0, nowFn() - started);

        if (rawOutcome.ok) {
          const check: KeyModelProbeResult = {
            model: modelName,
            state: 'disponivel',
            ok: true,
            statusCode: rawOutcome.statusCode ?? 200,
            latencyMs,
            detail: sanitizeLogString(rawOutcome.message || 'Conectividade validada com sucesso.', 180),
          };
          modelChecks.push(check);
          probeCache.set(`${account.id}::${modelName}`, check);
          if (syncPool && pool) {
            pool.recordSuccess(account.id, `Conectividade validada (${modelName})`);
          }
        } else {
          const classified = classifyGeminiProbeFailure(rawOutcome.statusCode, rawOutcome.message);
          const check: KeyModelProbeResult = {
            model: modelName,
            state: classified.state,
            ok: false,
            statusCode: rawOutcome.statusCode,
            latencyMs,
            detail: classified.detail,
          };
          modelChecks.push(check);
          probeCache.set(`${account.id}::${modelName}`, check);
          if (syncPool && pool && classified.recordInPool) {
            pool.recordFailure(account.id, rawOutcome.statusCode, rawOutcome.message);
          }
        }
      }
    }

    // Determine overall health state of the key
    let overallState: GeminiKeyConnectivityState = 'disponivel';
    let reason = 'Chave pronta para renderização.';

    const targetCheck = targetModel
      ? modelChecks.find((c) => c.model === targetModel)
      : undefined;

    const failedChecks = modelChecks.filter((c) => !c.ok);
    const hasHealthyTarget = targetCheck
      ? targetCheck.ok
      : modelChecks.some((c) => c.ok);

    if (failedChecks.length > 0 && (!hasHealthyTarget || targetCheck?.ok === false)) {
      const sorted = [...failedChecks].sort(
        (a, b) => stateSeverityRank(b.state) - stateSeverityRank(a.state)
      );
      overallState = sorted[0].state;
      reason = sorted[0].detail;
    } else if (failedChecks.length > 0) {
      // Primary key may work on gemini-4-hydrogen but be 403/404 on gemini-omni-1.2-flash
      const keyLevelIssue = failedChecks.find(
        (c) =>
          c.state === 'expirada' ||
          c.state === 'invalida' ||
          c.state === 'limitada_429'
      );
      if (keyLevelIssue) {
        overallState = keyLevelIssue.state;
        reason = keyLevelIssue.detail;
      } else {
        overallState = 'disponivel';
        reason = `Disponível para ${modelChecks.find((c) => c.ok)?.model || 'modelos ativos'}.`;
      }
    }

    const usableForRender =
      targetModel !== undefined
        ? Boolean(targetCheck?.ok)
        : modelChecks.some(
            (c) =>
              c.ok &&
              (c.model === 'gemini-omni-1.2-flash' || c.model === 'gemini-4-hydrogen')
          );

    const updatedSnap = pool?.getPublicSnapshot().accounts.find((a) => a.id === account.id);

    keyReports.push({
      accountId: account.id,
      accountLabel: account.label,
      envVar: account.envVar,
      overallState,
      poolStatusBeforeProbe: poolStatusBefore,
      cooldownRemainingSec: updatedSnap?.cooldownRemainingSec ?? cooldownRemainingSec,
      usableForRender,
      reason,
      modelChecks,
    });
  }

  // Evaluate each configured endpoint across its bound keys
  const endpointResults: EndpointConnectivityEntry[] = selectedEndpoints.map((ep) => {
    if (ep.model === null) {
      const metaRes = metadataResults.get(ep.id);
      const ok = Boolean(metaRes?.ok);
      return {
        id: ep.id,
        method: ep.method,
        path: ep.path,
        model: null,
        poolBinding: ep.poolBinding,
        renderRelevant: ep.renderRelevant,
        status: ok ? 'online' : 'indisponivel',
        httpStatus: metaRes?.statusCode,
        latencyMs: metaRes?.latencyMs ?? 0,
        healthyKeysCount: baseAccounts.filter((_, idx) => {
          const entry = keyReports[idx];
          return entry?.overallState === 'disponivel';
        }).length,
        totalKeysChecked: baseAccounts.length,
        expiredAccountIds: [],
        limitedAccountIds: [],
        detail: sanitizeLogString(
          metaRes?.message || (ok ? 'Endpoint operacional.' : 'Endpoint indisponível.'),
          180
        ),
      };
    }

    const boundAccounts =
      ep.poolBinding === 'primary-key'
        ? baseAccounts.slice(0, 1)
        : baseAccounts;

    if (boundAccounts.length === 0) {
      return {
        id: ep.id,
        method: ep.method,
        path: ep.path,
        model: ep.model,
        poolBinding: ep.poolBinding,
        renderRelevant: ep.renderRelevant,
        status: 'nao_configurado',
        latencyMs: 0,
        healthyKeysCount: 0,
        totalKeysChecked: 0,
        expiredAccountIds: [],
        limitedAccountIds: [],
        detail: 'Nenhuma chave GEMINI_API_KEY configurada para este endpoint.',
      };
    }

    const checksForEndpoint = boundAccounts
      .map((acc) => ({
        account: acc,
        check: probeCache.get(`${acc.id}::${ep.model}`),
      }))
      .filter((item): item is { account: InternalGeminiAccount; check: KeyModelProbeResult } =>
        Boolean(item.check)
      );

    const healthyChecks = checksForEndpoint.filter((item) => item.check.ok);
    const expiredIds = checksForEndpoint
      .filter((item) => item.check.state === 'expirada' || item.check.state === 'invalida')
      .map((item) => item.account.id);
    const limitedIds = checksForEndpoint
      .filter((item) => item.check.state === 'limitada_429')
      .map((item) => item.account.id);

    const avgLatency =
      checksForEndpoint.length > 0
        ? Math.round(
            checksForEndpoint.reduce((sum, c) => sum + c.check.latencyMs, 0) /
              checksForEndpoint.length
          )
        : 0;

    let epStatus: EndpointConnectivityEntry['status'] = 'indisponivel';
    if (healthyChecks.length === checksForEndpoint.length && healthyChecks.length > 0) {
      epStatus = 'online';
    } else if (healthyChecks.length > 0) {
      epStatus = 'degradado';
    } else {
      epStatus = 'indisponivel';
    }

    const firstHttpStatus =
      healthyChecks[0]?.check.statusCode ?? checksForEndpoint[0]?.check.statusCode;

    const detail =
      epStatus === 'online'
        ? `Conectividade OK em ${healthyChecks.length}/${checksForEndpoint.length} chave(s).`
        : epStatus === 'degradado'
          ? `Parcialmente disponível (${healthyChecks.length}/${checksForEndpoint.length} chave(s) ativa(s); ${expiredIds.length} expirada(s)/inválida(s), ${limitedIds.length} limitada(s)).`
          : checksForEndpoint[0]?.check.detail || 'Nenhuma chave válida disponível.';

    return {
      id: ep.id,
      method: ep.method,
      path: ep.path,
      model: ep.model,
      poolBinding: ep.poolBinding,
      renderRelevant: ep.renderRelevant,
      status: epStatus,
      httpStatus: firstHttpStatus,
      latencyMs: avgLatency,
      healthyKeysCount: healthyChecks.length,
      totalKeysChecked: checksForEndpoint.length,
      expiredAccountIds: expiredIds,
      limitedAccountIds: limitedIds,
      detail,
    };
  });

  const healthyKeys = keyReports.filter((k) => k.overallState === 'disponivel');
  const expiredKeys = keyReports.filter((k) => k.overallState === 'expirada');
  const invalidKeys = keyReports.filter((k) => k.overallState === 'invalida');
  const permissionDeniedKeys = keyReports.filter((k) => k.overallState === 'sem_permissao');
  const limitedKeys = keyReports.filter((k) => k.overallState === 'limitada_429');
  const unavailableKeys = keyReports.filter(
    (k) => k.overallState === 'indisponivel' || k.overallState === 'modelo_indisponivel'
  );

  const usableKeys = keyReports.filter((k) => k.usableForRender);
  const canStartRender = usableKeys.length > 0;

  let blockingReason: string | null = null;
  if (!canStartRender) {
    if (keyReports.length === 0) {
      blockingReason =
        'Nenhuma chave GEMINI_API_KEY configurada no pool do servidor.';
    } else if (expiredKeys.length === keyReports.length) {
      blockingReason =
        'Todas as chaves Gemini do pool estão expiradas. Renove as chaves em Settings > Secrets antes de iniciar a renderização.';
    } else if (limitedKeys.length === keyReports.length) {
      blockingReason =
        'Todas as chaves Gemini do pool estão limitadas por cota (HTTP 429). Aguarde o cooldown ou adicione novas chaves.';
    } else if (expiredKeys.length + invalidKeys.length + limitedKeys.length + permissionDeniedKeys.length === keyReports.length) {
      blockingReason =
        'Nenhuma chave saudável disponível para renderização: todas estão expiradas, inválidas, sem permissão ou limitadas (429).';
    } else {
      blockingReason =
        usableKeys.length === 0
          ? `O modelo ${targetModel || 'de vídeo'} não possui nenhuma chave saudável no pool no momento.`
          : null;
    }
  }

  const warnings: string[] = [];
  if (expiredKeys.length > 0) {
    warnings.push(
      `Chaves expiradas detectadas (${expiredKeys.length}): ${expiredKeys
        .map((k) => `${k.accountLabel} [${k.envVar}]`)
        .join(', ')}.`
    );
  }
  if (invalidKeys.length > 0) {
    warnings.push(
      `Chaves inválidas detectadas (${invalidKeys.length}): ${invalidKeys
        .map((k) => `${k.accountLabel} [${k.envVar}]`)
        .join(', ')}.`
    );
  }
  if (limitedKeys.length > 0) {
    warnings.push(
      `Chaves limitadas por cota 429 (${limitedKeys.length}): ${limitedKeys
        .map((k) => `${k.accountLabel} [${k.envVar}]`)
        .join(', ')}.`
    );
  }
  if (permissionDeniedKeys.length > 0) {
    warnings.push(
      `Chaves sem permissão/faturamento (${permissionDeniedKeys.length}): ${permissionDeniedKeys
        .map((k) => `${k.accountLabel} [${k.envVar}]`)
        .join(', ')}.`
    );
  }

  const summaryByEndpoint = {
    total: endpointResults.length,
    online: endpointResults.filter((e) => e.status === 'online').length,
    degraded: endpointResults.filter((e) => e.status === 'degradado').length,
    indisponivel: endpointResults.filter((e) => e.status === 'indisponivel').length,
    naoConfigurado: endpointResults.filter((e) => e.status === 'nao_configurado').length,
  };

  const recommended = usableKeys[0] ?? null;

  const partialReport: Omit<GeminiPoolConnectivityReport, 'reportText'> = {
    checkedAt: new Date(nowFn()).toISOString(),
    scope,
    targetModel,
    totalKeys: keyReports.length,
    availableKeysCount: usableKeys.length,
    healthyKeys,
    expiredKeys,
    invalidKeys,
    permissionDeniedKeys,
    limitedKeys,
    unavailableKeys,
    allKeys: keyReports,
    endpointResults,
    summaryByEndpoint,
    canStartRender,
    recommendedAccountId: recommended?.accountId ?? null,
    recommendedAccountLabel: recommended?.accountLabel ?? null,
    blockingReason,
    warnings,
    pool: pool?.getPublicSnapshot(),
  };

  return {
    ...partialReport,
    reportText: formatPreRenderConnectivityReport(partialReport),
  };
}

/**
 * Extracts all declared Express /api/gemini/* route paths from server.ts source code
 * so unit tests can enforce 100% endpoint coverage in GEMINI_POOL_ENDPOINTS.
 */
export function extractDeclaredGeminiEndpointsFromServerSource(
  serverSource: string
): Array<{ method: 'GET' | 'POST'; path: string }> {
  const regex = /app\.(get|post)\(\s*['"](\/api\/gemini\/[^'"]+)['"]/g;
  const seen = new Set<string>();
  const found: Array<{ method: 'GET' | 'POST'; path: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(serverSource)) !== null) {
    const method = match[1].toUpperCase() as 'GET' | 'POST';
    const routePath = match[2];
    const key = `${method} ${routePath}`;
    if (!seen.has(key)) {
      seen.add(key);
      found.push({ method, path: routePath });
    }
  }
  return found;
}
