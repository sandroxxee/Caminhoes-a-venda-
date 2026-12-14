import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type express from 'express';
import type { TruckItem } from '../types';
import {
  MULTICHANNEL_DIAGNOSTIC_SPECS,
  adaptVehicleForPlacement,
  computeDistributionIdempotencyKey,
  isDuplicateDistributionTask,
  canRetryDistributionTask,
  type ConnectedAccountStatus,
  type DistributionTaskItem,
  type MultichannelPlacementId,
  type MultichannelPlatformId,
} from './multichannelEngine';
import {
  validateTruckDistributionEligibility,
  scopeMultichannelCollectionsForActor,
} from './multichannelQueueHelpers';
import type {
  MultichannelRuntimeHandle,
  MultichannelStoreData,
} from './multichannelServerHandler';
import type { ListingMetricEvent } from './listingMetricsStore';
import {
  computeDailyGoalsSnapshot,
  rankTrucksForBroadcast,
  analyzeBestTimesAndCalendar,
  buildContinuousLearningSnapshot,
  isTruckEligibleForPromotion,
  type DailyGoalEvolutionPoint,
  type DailyGoalItem,
  type DailyGoalsReport,
  type CommercialSelectionCandidate,
  type BestTimeAnalysis,
  type ContinuousLearningReport,
} from './commercialGrowthEngine';
import type { MultiProviderAiOrchestrator, AiProviderStatus } from './aiOrchestrator';
import type { PlatformNotificationsStore } from './platformNotificationsHandler';

export type AutomationOperationMode = 'manual' | 'assistido' | 'automatico';

export interface AutomationRulesToggles {
  onApprovedPrepare: boolean;
  onUpdatedReevaluate: boolean;
  onStaleRepost: boolean;
  onHighPerformerSuggest: boolean;
  onLowPerformerTestAlt: boolean;
  onSoldCancelScheduled: boolean;
  onAccountDisconnectedPause: boolean;
  onApiFailureRetry: boolean;
  onGoalBehindAlert: boolean;
  onPeakHourPrestage: boolean;
}

export interface AutomationConfig {
  mode: AutomationOperationMode;
  allowedHoursStart: number;
  allowedHoursEnd: number;
  maxDailyAutoPublications: number;
  maxDailyBudgetBrl: number;
  cooldownHoursBetweenSameTruck: number;
  allowedAutoPlatforms: MultichannelPlatformId[];
  rules: AutomationRulesToggles;
  authorizedByUid: string;
  authorizedByEmail: string;
  authorizedAt: string;
  updatedAt: string;
}

export interface AutomationExecutionLog {
  id: string;
  timestamp: string;
  ruleId: keyof AutomationRulesToggles | 'scheduler' | 'manual_command' | 'safety_guard';
  level: 'info' | 'warning' | 'error' | 'ok';
  truckId?: string;
  taskId?: string;
  platformId?: string;
  message: string;
  actorId?: string;
}

export type IntegrationDiagnosticCode =
  | 'ok'
  | 'api_desconectada'
  | 'token_expirado'
  | 'permissao_insuficiente'
  | 'conta_inelegivel'
  | 'limite_atingido'
  | 'falha_comunicacao'
  | 'recurso_nao_suportado'
  | 'erro_publicacao'
  | 'indisponivel_temporariamente';

export interface IntegrationDiagnosticItem {
  serviceId: string;
  name: string;
  category: 'social' | 'ads' | 'messaging' | 'ai' | 'infra';
  connected: boolean;
  diagnosticCode: IntegrationDiagnosticCode;
  statusLabel: string;
  accountName?: string;
  accountIdMasked?: string;
  grantedScopes: string[];
  missingScopes: string[];
  supportedCapabilities: string[];
  unsupportedCapabilities: string[];
  tokenExpiresAt?: string;
  lastSyncOrPublishAt?: string;
  rateLimitNote?: string;
  needsReconnect: boolean;
  externalDependencies: string[];
  lastError?: string;
  remediationSteps: string[];
}

export interface AutomationCycleSummary {
  ranAt: string;
  trigger: 'boot' | 'scheduled' | 'manual' | 'listing_event';
  mode: AutomationOperationMode;
  cancelledUnavailableCount: number;
  pausedDisconnectedCount: number;
  preparedCount: number;
  executedOfficialCount: number;
  retriedCount: number;
  failedCount: number;
  notes: string[];
}

export interface GrowthOperationsStoreData {
  automationConfig: AutomationConfig;
  goalTargetOverrides: Partial<Record<DailyGoalItem['id'], number>>;
  evolutionHistory: DailyGoalEvolutionPoint[];
  automationLogs: AutomationExecutionLog[];
  lastCycleSummary?: AutomationCycleSummary;
  lastGoalAlertDate?: string;
}

export interface CommandCenterActionSuggestion {
  id: string;
  priority: 'alta' | 'media' | 'baixa';
  actionType:
    | 'prepare_top_listings'
    | 'run_assisted_queue'
    | 'reconnect_account'
    | 'retry_failed_task'
    | 'review_goal_gap'
    | 'run_ab_time_test';
  title: string;
  description: string;
  classification: 'observado' | 'recomendacao_ia';
  truckId?: string;
  taskId?: string;
  serviceId?: string;
}

export interface DailyCommandCenterPayload {
  generatedAt: string;
  scope: 'admin' | 'seller';
  mode: AutomationOperationMode;
  dailyGoals: DailyGoalsReport;
  rankedTrucks: CommercialSelectionCandidate[];
  bestTimes: BestTimeAnalysis;
  learning: ContinuousLearningReport;
  integrations: IntegrationDiagnosticItem[];
  aiProviders: AiProviderStatus[];
  aiExecutiveSummary: {
    text: string;
    providerId: string;
    model: string;
    sourceLabel: string;
    cached: boolean;
  };
  queues: {
    scheduledTasks: DistributionTaskItem[];
    assistedQueue: DistributionTaskItem[];
    failedTasks: DistributionTaskItem[];
    publishedToday: DistributionTaskItem[];
  };
  accountsNeedingAttention: IntegrationDiagnosticItem[];
  recommendedActions: CommandCenterActionSuggestion[];
  automationConfig: AutomationConfig;
  automationLogs: AutomationExecutionLog[];
  lastCycleSummary?: AutomationCycleSummary;
}

const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  mode: 'assistido',
  allowedHoursStart: 7,
  allowedHoursEnd: 21,
  maxDailyAutoPublications: 8,
  maxDailyBudgetBrl: 250,
  cooldownHoursBetweenSameTruck: 24,
  allowedAutoPlatforms: ['facebook_organic', 'instagram_organic', 'social_extra'],
  rules: {
    onApprovedPrepare: true,
    onUpdatedReevaluate: true,
    onStaleRepost: true,
    onHighPerformerSuggest: true,
    onLowPerformerTestAlt: true,
    onSoldCancelScheduled: true,
    onAccountDisconnectedPause: true,
    onApiFailureRetry: true,
    onGoalBehindAlert: true,
    onPeakHourPrestage: true,
  },
  authorizedByUid: 'system',
  authorizedByEmail: 'system',
  authorizedAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString(),
};

function getCurrentSaoPauloHour(now: Date = new Date()): number {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      hour12: false,
    }).format(now);
    return Number.parseInt(hourStr, 10) % 24;
  } catch {
    return now.getHours();
  }
}

export function diagnoseIntegrationsAndApis(params: {
  accounts: ConnectedAccountStatus[];
  aiProviders: AiProviderStatus[];
  distributions: DistributionTaskItem[];
  env?: NodeJS.ProcessEnv;
  now?: Date;
}): IntegrationDiagnosticItem[] {
  const env = params.env ?? process.env;
  const now = params.now ?? new Date();
  const items: IntegrationDiagnosticItem[] = [];

  for (const acc of params.accounts) {
    const spec = MULTICHANNEL_DIAGNOSTIC_SPECS.find(
      (s) =>
        s.providerAccountId === acc.providerId ||
        (acc.providerId === 'whatsapp_business' && s.platformId === 'whatsapp')
    );
    const resolvedPlatformId: MultichannelPlatformId | undefined =
      spec?.platformId || (acc.providerId === 'telegram_bot' ? 'social_extra' : undefined);

    const requiredScopes = spec?.requiredScopes || [];
    const grantedScopes = acc.scopesGranted || [];
    const missingScopes = requiredScopes.filter((s) => !grantedScopes.includes(s));

    const recentFailures = params.distributions.filter(
      (d) =>
        d.status === 'erro_integracao' &&
        resolvedPlatformId &&
        d.platformId === resolvedPlatformId &&
        Date.now() - Date.parse(d.updatedAt || d.createdAt) < 48 * 3_600_000
    );

    const tokenExpired =
      Boolean(acc.tokenExpiresAt) &&
      Number.isFinite(Date.parse(acc.tokenExpiresAt!)) &&
      Date.parse(acc.tokenExpiresAt!) <= now.getTime();

    const lastTestErr = acc.testResult?.ok === false ? acc.testResult.message : undefined;
    const latestDistErr = recentFailures[0]?.errorMessage;
    const combinedErr = [lastTestErr, latestDistErr].filter(Boolean).join(' · ') || undefined;
    const errLower = String(combinedErr || '').toLowerCase();

    let diagnosticCode: IntegrationDiagnosticCode = 'ok';
    let statusLabel = 'Conectado e operacional';
    let needsReconnect = false;
    const remediationSteps: string[] = [];

    if (!acc.connected) {
      diagnosticCode = 'api_desconectada';
      statusLabel = 'API desconectada';
      needsReconnect = true;
      remediationSteps.push(
        acc.oauthClientConfigured
          ? `Conectar ${acc.label} via OAuth ou configurar token de ambiente.`
          : `Configurar variáveis (${spec?.requiredEnvVars.join(', ') || 'credenciais no servidor'}) e autorizar OAuth.`
      );
    } else if (tokenExpired || errLower.includes('expired') || errLower.includes('expirado') || errLower.includes('190')) {
      diagnosticCode = 'token_expirado';
      statusLabel = 'Token expirado';
      needsReconnect = true;
      remediationSteps.push('Renovar token de acesso ou reconectar a conta nas configurações da Central.');
    } else if (errLower.includes('rate') || errLower.includes('limit') || errLower.includes('quota') || errLower.includes('429')) {
      diagnosticCode = 'limite_atingido';
      statusLabel = 'Limite / cota atingida';
      remediationSteps.push('Aguardar janela de reset da plataforma ou reduzir frequência de envios.');
    } else if (missingScopes.length > 0 || errLower.includes('permission') || errLower.includes('permiss')) {
      diagnosticCode = 'permissao_insuficiente';
      statusLabel = 'Permissão insuficiente';
      needsReconnect = true;
      remediationSteps.push(
        missingScopes.length > 0
          ? `Solicitar/aprovar escopos faltantes: ${missingScopes.join(', ')}.`
          : 'Revisar permissões concedidas no aplicativo da plataforma.'
      );
    } else if (acc.providerId === 'mercado_livre' || errLower.includes('pacote') || errLower.includes('inelig')) {
      diagnosticCode = acc.providerId === 'mercado_livre' ? 'conta_inelegivel' : 'ok';
      if (diagnosticCode === 'conta_inelegivel') {
        statusLabel = 'Exige pacote comercial ativo';
        remediationSteps.push('Manter fluxo assistido ou contratar pacote de classificados MLB1743 na conta ML.');
      }
    } else if (errLower.includes('timeout') || errLower.includes('network') || errLower.includes('fetch')) {
      diagnosticCode = 'falha_comunicacao';
      statusLabel = 'Falha de comunicação';
      remediationSteps.push('Testar conexão novamente e verificar disponibilidade da API externa.');
    } else if (recentFailures.length > 0) {
      diagnosticCode = 'erro_publicacao';
      statusLabel = 'Erro recente de publicação';
      remediationSteps.push('Revisar mídias/URLs públicas e reprocessar tarefa ou converter para fila manual.');
    }

    const supportedCapabilities: string[] = [];
    const unsupportedCapabilities: string[] = [];
    if (acc.providerId === 'facebook_business') {
      supportedCapabilities.push('Publicação em Página Comercial', 'Agendamento de Fila', 'Leitura de engajamento');
      unsupportedCapabilities.push('Publicação automática no Facebook Marketplace (exige fluxo assistido)');
    } else if (acc.providerId === 'instagram_professional') {
      supportedCapabilities.push('Publicação em Feed via Graph API (imagem HTTPS pública)', 'Agendamento');
      unsupportedCapabilities.push('Links clicáveis na legenda do Feed');
    } else if (acc.providerId === 'whatsapp_business') {
      supportedCapabilities.push('Disparo via WhatsApp Cloud API (templates aprovados)');
      unsupportedCapabilities.push('Envio livre fora da janela de 24h sem template');
    } else if (acc.providerId === 'youtube') {
      supportedCapabilities.push('Upload de vídeo via YouTube Data API v3', 'YouTube Shorts');
      unsupportedCapabilities.push('Cota padrão limitada (~6 uploads/dia em projetos novos)');
    } else if (acc.providerId === 'mercado_livre') {
      supportedCapabilities.push('Geração de payload MLB1743 e OAuth');
      unsupportedCapabilities.push('POST /items gratuito (exige pacote comercial ativo)');
    } else if (acc.providerId === 'telegram_bot') {
      supportedCapabilities.push('Publicação instantânea de fotos/textos em canais e grupos');
    } else {
      supportedCapabilities.push('Gestão estruturada e exportação assistida');
    }

    const externalDependencies: string[] = [];
    if (spec?.externalApprovalRequired) externalDependencies.push(spec.externalApprovalRequired);
    if (spec?.commercialPackageRequired) externalDependencies.push(spec.commercialPackageRequired);

    const lastPublishedForPlatform = params.distributions.find(
      (d) => resolvedPlatformId && d.platformId === resolvedPlatformId && d.publishedAt
    )?.publishedAt;

    items.push({
      serviceId: acc.providerId,
      name: acc.label,
      category:
        acc.providerId === 'meta_ad_account' || acc.providerId === 'google_ads'
          ? 'ads'
          : acc.providerId === 'whatsapp_business'
            ? 'messaging'
            : 'social',
      connected: acc.connected,
      diagnosticCode,
      statusLabel,
      accountName: acc.accountName,
      accountIdMasked: acc.externalAccountIdMasked,
      grantedScopes,
      missingScopes,
      supportedCapabilities,
      unsupportedCapabilities,
      tokenExpiresAt: acc.tokenExpiresAt,
      lastSyncOrPublishAt: lastPublishedForPlatform || acc.lastVerifiedAt,
      rateLimitNote:
        acc.providerId === 'instagram_professional'
          ? 'Limite Meta: 50 publicações / 24h'
          : acc.providerId === 'youtube'
            ? 'Cota YouTube Data API: 10.000 unidades/dia'
            : undefined,
      needsReconnect,
      externalDependencies,
      lastError: combinedErr,
      remediationSteps,
    });
  }

  // Resend transactional / dealer email
  const hasResend = Boolean(String(env.RESEND_API_KEY || '').trim());
  items.push({
    serviceId: 'resend_email',
    name: 'Resend API (E-mails & Alertas de Repasse)',
    category: 'messaging',
    connected: hasResend,
    diagnosticCode: hasResend ? 'ok' : 'api_desconectada',
    statusLabel: hasResend ? 'Conectado' : 'API desconectada (fallback mailto)',
    grantedScopes: hasResend ? ['emails.send'] : [],
    missingScopes: hasResend ? [] : ['RESEND_API_KEY'],
    supportedCapabilities: ['Disparo transacional para lojistas', 'Boletins de estoque'],
    unsupportedCapabilities: hasResend ? [] : ['Envio automático em massa sem RESEND_API_KEY'],
    needsReconnect: !hasResend,
    externalDependencies: ['Domínio verificado e RESEND_API_KEY no servidor.'],
    remediationSteps: hasResend
      ? []
      : ['Configurar RESEND_API_KEY no servidor para disparos automáticos ou usar exportação BCC.'],
  });

  // Supabase persistence
  const hasSupabase = Boolean(
    String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim() &&
      String(env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim()
  );
  items.push({
    serviceId: 'supabase_db',
    name: 'Supabase Database (Persistência Remota)',
    category: 'infra',
    connected: hasSupabase,
    diagnosticCode: hasSupabase ? 'ok' : 'recurso_nao_suportado',
    statusLabel: hasSupabase ? 'Conectado' : 'Modo local JSON ativo (sem Supabase no env)',
    grantedScopes: hasSupabase ? ['catalog.read_write'] : ['local_json_store'],
    missingScopes: hasSupabase ? [] : ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
    supportedCapabilities: ['Persistência em arquivo atômico JSON local no servidor'],
    unsupportedCapabilities: hasSupabase ? [] : ['Sincronização multi-instância em nuvem Supabase'],
    needsReconnect: false,
    externalDependencies: ['SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY opcionais para nuvem.'],
    remediationSteps: hasSupabase
      ? []
      : ['Aplicação operando normalmente via armazenamento local persistente em /data/*.json.'],
  });

  // AI providers
  for (const ai of params.aiProviders) {
    if (ai.isLocalFallback) continue;
    items.push({
      serviceId: `ai_${ai.providerId}`,
      name: ai.label,
      category: 'ai',
      connected: ai.connected,
      diagnosticCode: ai.lastError
        ? 'indisponivel_temporariamente'
        : ai.connected
          ? 'ok'
          : 'api_desconectada',
      statusLabel: ai.lastError
        ? 'Erro recente de IA'
        : ai.connected
          ? `Conectado (${ai.activeModel})`
          : 'Não conectado',
      grantedScopes: ai.connected ? ai.capabilities : [],
      missingScopes: ai.connected ? [] : [`Chave de API para ${ai.label}`],
      supportedCapabilities: ai.capabilities,
      unsupportedCapabilities: [],
      lastSyncOrPublishAt: ai.lastCheckedAt,
      needsReconnect: !ai.connected,
      externalDependencies: [ai.externalDependency],
      lastError: ai.lastError,
      remediationSteps: ai.connected
        ? []
        : [`Configurar variável de ambiente correspondente se desejar ativar ${ai.label}.`],
    });
  }

  return items;
}

export class GrowthOperationsStore {
  private readonly filePath: string;
  private writeChain: Promise<void> = Promise.resolve();
  private cycleInFlight = false;

  constructor(dataDir: string) {
    this.filePath = path.resolve(dataDir, 'growth-operations.json');
  }

  async readStore(): Promise<GrowthOperationsStoreData> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<GrowthOperationsStoreData>;
      return {
        automationConfig: {
          ...DEFAULT_AUTOMATION_CONFIG,
          ...(parsed.automationConfig || {}),
          rules: {
            ...DEFAULT_AUTOMATION_CONFIG.rules,
            ...(parsed.automationConfig?.rules || {}),
          },
          allowedAutoPlatforms: Array.isArray(parsed.automationConfig?.allowedAutoPlatforms)
            ? parsed.automationConfig!.allowedAutoPlatforms
            : DEFAULT_AUTOMATION_CONFIG.allowedAutoPlatforms,
        },
        goalTargetOverrides:
          parsed.goalTargetOverrides && typeof parsed.goalTargetOverrides === 'object'
            ? parsed.goalTargetOverrides
            : {},
        evolutionHistory: Array.isArray(parsed.evolutionHistory) ? parsed.evolutionHistory : [],
        automationLogs: Array.isArray(parsed.automationLogs) ? parsed.automationLogs : [],
        lastCycleSummary: parsed.lastCycleSummary,
        lastGoalAlertDate: parsed.lastGoalAlertDate,
      };
    } catch {
      return {
        automationConfig: { ...DEFAULT_AUTOMATION_CONFIG, rules: { ...DEFAULT_AUTOMATION_CONFIG.rules } },
        goalTargetOverrides: {},
        evolutionHistory: [],
        automationLogs: [],
      };
    }
  }

  async writeStore(data: GrowthOperationsStoreData): Promise<void> {
    const run = this.writeChain.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.${Date.now()}-${crypto.randomBytes(2).toString('hex')}.tmp`;
      const bounded: GrowthOperationsStoreData = {
        ...data,
        evolutionHistory: data.evolutionHistory.slice(-90),
        automationLogs: data.automationLogs.slice(0, 300),
      };
      await fs.writeFile(tmp, JSON.stringify(bounded, null, 2), 'utf8');
      await fs.rename(tmp, this.filePath);
    });
    this.writeChain = run.catch(() => undefined);
    return run;
  }

  private pushLog(
    store: GrowthOperationsStoreData,
    entry: Omit<AutomationExecutionLog, 'id' | 'timestamp'>
  ) {
    store.automationLogs.unshift({
      id: `glog-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (store.automationLogs.length > 300) store.automationLogs.length = 300;
  }

  async runAutomationCycle(params: {
    trigger: AutomationCycleSummary['trigger'];
    multichannelHandle: MultichannelRuntimeHandle;
    getCatalog: () => Promise<TruckItem[]>;
    getMetricEvents: () => Promise<ListingMetricEvent[]>;
    aiOrchestrator: MultiProviderAiOrchestrator;
    notificationsStore?: PlatformNotificationsStore;
    originUrl?: string;
    now?: Date;
  }): Promise<{ ok: boolean; busy?: boolean; summary?: AutomationCycleSummary }> {
    if (this.cycleInFlight) {
      return { ok: false, busy: true };
    }
    this.cycleInFlight = true;
    const now = params.now ?? new Date();
    const nowIso = now.toISOString();
    const originUrl = params.originUrl || 'https://caminhoesavenda.com';

    try {
      const [gStore, mcStore, catalog, metricEvents, accounts] = await Promise.all([
        this.readStore(),
        params.multichannelHandle.readStore(),
        params.getCatalog(),
        params.getMetricEvents(),
        params.multichannelHandle.getConnectedAccounts(),
      ]);

      const cfg = gStore.automationConfig;
      const notes: string[] = [];
      let cancelledUnavailableCount = 0;
      let pausedDisconnectedCount = 0;
      let preparedCount = 0;
      let executedOfficialCount = 0;
      let retriedCount = 0;
      let failedCount = 0;

      // 1. SAFETY RULE: Cancel scheduled/pending future publications if vehicle became sold/suspended/unavailable
      if (cfg.rules.onSoldCancelScheduled) {
        const catalogMap = new Map(catalog.map((t) => [t.id, t]));
        const unavailableIds = new Set<string>();
        const reasonMap = new Map<string, string>();
        for (const task of mcStore.distributions) {
          if (
            task.status === 'preparando' ||
            task.status === 'aguardando_aprovacao' ||
            task.status === 'pronto_para_publicar' ||
            task.status === 'erro_integracao'
          ) {
            const truck = catalogMap.get(task.truckId);
            const elig = validateTruckDistributionEligibility(truck, { uid: 'system', role: 'admin' });
            if (!elig.ok) {
              unavailableIds.add(task.truckId);
              reasonMap.set(task.truckId, elig.error);
            }
          }
        }
        if (unavailableIds.size > 0) {
          const cancelRes = await params.multichannelHandle.cancelUnavailableTruckTasks(
            unavailableIds,
            reasonMap
          );
          cancelledUnavailableCount = cancelRes.cancelledCount;
          if (cancelledUnavailableCount > 0) {
            notes.push(
              `${cancelledUnavailableCount} publicação(ões) futura(s) cancelada(s) automaticamente por veículo vendido/indisponível.`
            );
            this.pushLog(gStore, {
              ruleId: 'onSoldCancelScheduled',
              level: 'warning',
              message: `Canceladas ${cancelledUnavailableCount} publicação(ões) de veículos vendidos/suspensos/indisponíveis.`,
            });
          }
        }
      }

      // Reload fresh store after potential cancellations
      let liveMc = await params.multichannelHandle.readStore();
      const diagnostics = diagnoseIntegrationsAndApis({
        accounts,
        aiProviders: params.aiOrchestrator.getProviderStatuses(),
        distributions: liveMc.distributions,
      });

      // 2. RULE: Pause automated official-API tasks if social account disconnected / expired / lacking permissions
      if (cfg.rules.onAccountDisconnectedPause) {
        const badPlatforms = new Set<MultichannelPlatformId>();
        for (const diag of diagnostics) {
          if (
            diag.category !== 'social' &&
            diag.category !== 'ads' &&
            diag.category !== 'messaging'
          ) {
            continue;
          }
          if (
            diag.diagnosticCode === 'token_expirado' ||
            diag.diagnosticCode === 'api_desconectada' ||
            diag.diagnosticCode === 'permissao_insuficiente' ||
            diag.diagnosticCode === 'limite_atingido'
          ) {
            if (diag.serviceId === 'telegram_bot') {
              badPlatforms.add('social_extra');
            } else {
              const spec = MULTICHANNEL_DIAGNOSTIC_SPECS.find(
                (s) =>
                  s.providerAccountId === diag.serviceId ||
                  (diag.serviceId === 'whatsapp_business' && s.platformId === 'whatsapp')
              );
              if (spec) badPlatforms.add(spec.platformId);
            }
          }
        }

        let mutated = false;
        for (const t of liveMc.distributions) {
          if (
            t.executionMode === 'api_oficial' &&
            t.status === 'pronto_para_publicar' &&
            badPlatforms.has(t.platformId)
          ) {
            t.status = 'pausado';
            t.errorMessage = `Pausada automaticamente: integração ${t.platformId} desconectada ou com token inválido.`;
            t.updatedAt = nowIso;
            pausedDisconnectedCount += 1;
            mutated = true;
          }
        }
        if (mutated) {
          await params.multichannelHandle.writeStore(liveMc);
          notes.push(
            `${pausedDisconnectedCount} tarefa(s) automática(s) pausada(s) por falha ou desconexão da conta oficial.`
          );
          this.pushLog(gStore, {
            ruleId: 'onAccountDisconnectedPause',
            level: 'warning',
            message: `${pausedDisconnectedCount} tarefa(s) pausada(s) por conta oficial desconectada/expirada.`,
          });
        }
      }

      // 3. RULE: Retry transient API failures within maxAttempts when integration is healthy
      if (cfg.rules.onApiFailureRetry && cfg.mode === 'automatico') {
        const failedCandidates = liveMc.distributions
          .filter((t) => {
            if (t.status !== 'erro_integracao') return false;
            if (!cfg.allowedAutoPlatforms.includes(t.platformId)) return false;
            return canRetryDistributionTask(t).allowed;
          })
          .slice(0, 2);

        for (const task of failedCandidates) {
          const diagForTask = diagnostics.find((d) => {
            if (task.platformId === 'social_extra') return d.serviceId === 'telegram_bot';
            if (task.platformId === 'whatsapp') {
              return d.serviceId === 'whatsapp_cloud' || d.serviceId === 'whatsapp_business';
            }
            const spec = MULTICHANNEL_DIAGNOSTIC_SPECS.find((s) => s.platformId === task.platformId);
            return spec && d.serviceId === spec.providerAccountId;
          });
          if (!diagForTask || !diagForTask.connected || diagForTask.needsReconnect) continue;
          const res = await params.multichannelHandle.executeOfficialTask(task.id, {
            uid: 'system-automation',
            role: 'admin',
          });
          retriedCount += 1;
          if (res.ok) executedOfficialCount += 1;
          else failedCount += 1;
        }
      }

      // 4. RULE: Prepare top commercial priority listings when mode allows (assistido / automatico)
      liveMc = await params.multichannelHandle.readStore();
      if (cfg.rules.onApprovedPrepare && cfg.mode !== 'manual') {
        const ranked = rankTrucksForBroadcast({
          trucks: catalog,
          distributions: liveMc.distributions,
          attributionEvents: liveMc.channelEvents,
          metricEvents,
          accounts,
          cooldownHours: cfg.cooldownHoursBetweenSameTruck,
          now,
        });

        const topUnqueued = ranked.filter(
          (c) =>
            !c.inCooldown &&
            !liveMc.distributions.some(
              (d) =>
                d.truckId === c.truckId &&
                (d.status === 'preparando' ||
                  d.status === 'aguardando_aprovacao' ||
                  d.status === 'pronto_para_publicar')
            )
        );

        const catalogMap = new Map(catalog.map((t) => [t.id, t]));
        const bestTime = analyzeBestTimesAndCalendar({
          distributions: liveMc.distributions,
          attributionEvents: liveMc.channelEvents,
          metricEvents,
          rankedTrucks: ranked,
          accounts,
          now,
        });
        const nextSlot = bestTime.smartCalendar[0];

        let addedToStore = false;
        for (const cand of topUnqueued.slice(0, 2)) {
          const truck = catalogMap.get(cand.truckId);
          if (!truck) continue;
          const placement: MultichannelPlacementId = cand.recommendedPlacements[0] || 'facebook_feed';
          const platformId: MultichannelPlatformId =
            placement.startsWith('instagram')
              ? 'instagram_organic'
              : placement.startsWith('whatsapp')
                ? 'whatsapp'
                : 'facebook_organic';
          const idempotencyKey = computeDistributionIdempotencyKey({
            truckId: truck.id,
            platformId,
            placementId: placement,
            scheduledAt: nextSlot?.scheduledAtIso,
          });
          if (isDuplicateDistributionTask(liveMc.distributions, idempotencyKey)) continue;

          const adapted = adaptVehicleForPlacement(truck, placement, {
            originUrl,
            sitePhone: '(41) 99999-0000',
            scheduledAt: nextSlot?.scheduledAtIso,
          });
          const taskStatus = cfg.mode === 'automatico' ? 'pronto_para_publicar' : 'aguardando_aprovacao';
          const newTask: DistributionTaskItem = {
            id: `dist-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            idempotencyKey,
            truckId: truck.id,
            truckTitle: truck.titulo,
            truckPrice: truck.preco,
            truckImageUrl: adapted.primaryMediaUrl,
            platformId,
            placementId: placement,
            status: taskStatus,
            executionMode:
              cfg.mode === 'automatico' && cfg.allowedAutoPlatforms.includes(platformId)
                ? 'api_oficial'
                : 'manual_assistido',
            headline: adapted.headline,
            description: adapted.description,
            hashtags: adapted.hashtags,
            commercialCta: adapted.commercialCta,
            trackableLink: adapted.trackableLink,
            scheduledAt: nextSlot?.scheduledAtIso,
            attempts: 0,
            maxAttempts: 3,
            createdBy: truck.user_id || cfg.authorizedByUid || 'system',
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          liveMc.distributions.unshift(newTask);
          preparedCount += 1;
          addedToStore = true;
          this.pushLog(gStore, {
            ruleId: 'onApprovedPrepare',
            level: 'ok',
            truckId: truck.id,
            taskId: newTask.id,
            platformId,
            message: `Peça preparada automaticamente para "${truck.titulo}" (${placement}) — Score ${cand.priorityScore}/100.`,
          });
        }
        if (addedToStore) {
          await params.multichannelHandle.writeStore(liveMc);
        }
      }

      // 5. RULE: Execute due official scheduled tasks strictly inside allowed hours & daily cap
      liveMc = await params.multichannelHandle.readStore();
      const spHour = getCurrentSaoPauloHour(now);
      const todayPrefix = nowIso.slice(0, 10);
      const publishedAutoToday = liveMc.distributions.filter(
        (d) =>
          d.status === 'publicado' &&
          d.executionMode === 'api_oficial' &&
          String(d.publishedAt || '').startsWith(todayPrefix)
      ).length;

      if (
        cfg.mode === 'automatico' &&
        spHour >= cfg.allowedHoursStart &&
        spHour <= cfg.allowedHoursEnd &&
        publishedAutoToday < cfg.maxDailyAutoPublications
      ) {
        const remainingCap = cfg.maxDailyAutoPublications - publishedAutoToday;
        const dueTasks = liveMc.distributions
          .filter((t) => {
            if (t.status !== 'pronto_para_publicar') return false;
            if (t.executionMode !== 'api_oficial') return false;
            if (!cfg.allowedAutoPlatforms.includes(t.platformId)) return false;
            if (t.scheduledAt) {
              const schedMs = Date.parse(t.scheduledAt);
              if (Number.isFinite(schedMs) && schedMs > now.getTime()) return false;
            }
            return true;
          })
          .slice(0, Math.min(3, remainingCap));

        for (const task of dueTasks) {
          const execRes = await params.multichannelHandle.executeOfficialTask(task.id, {
            uid: 'system-scheduler',
            role: 'admin',
          });
          if (execRes.ok) {
            executedOfficialCount += 1;
            this.pushLog(gStore, {
              ruleId: 'onPeakHourPrestage',
              level: 'ok',
              truckId: task.truckId,
              taskId: task.id,
              platformId: task.platformId,
              message: `Publicação automática executada via API (${task.platformId}) para "${task.truckTitle}".`,
            });
          } else {
            failedCount += 1;
            this.pushLog(gStore, {
              ruleId: 'onPeakHourPrestage',
              level: 'error',
              truckId: task.truckId,
              taskId: task.id,
              platformId: task.platformId,
              message: `Falha ao publicar "${task.truckTitle}" (${task.platformId}): ${execRes.error || 'erro'}`,
            });
          }
        }
      }

      // 6. Snapshot daily goals evolution idempotently
      const finalMc = await params.multichannelHandle.readStore();
      const goalsReport = computeDailyGoalsSnapshot({
        scope: 'admin',
        activeTrucks: catalog.filter(isTruckEligibleForPromotion),
        distributions: finalMc.distributions,
        paidCampaigns: finalMc.paidCampaigns,
        attributionEvents: finalMc.channelEvents,
        metricEvents,
        accounts,
        targetOverrides: gStore.goalTargetOverrides,
        evolutionHistory: gStore.evolutionHistory,
        now,
      });

      const publishedTodayTotal =
        goalsReport.goals.find((g) => g.id === 'anuncios_divulgados')?.realizado ?? 0;
      const targetTodayTotal =
        goalsReport.goals.find((g) => g.id === 'anuncios_divulgados')?.objetivo ?? 0;
      const clicksToday =
        goalsReport.goals.find((g) => g.id === 'cliques_marketplace')?.realizado ?? 0;
      const leadsToday =
        goalsReport.goals.find((g) => g.id === 'leads_contatos')?.realizado ?? 0;

      const snapshot: DailyGoalEvolutionPoint = {
        date: goalsReport.date,
        scope: 'admin',
        publishedTotal: publishedTodayTotal,
        targetTotal: targetTodayTotal,
        completionPct: goalsReport.overallCompletionPct,
        clicks: clicksToday,
        leads: leadsToday,
      };
      const existingSnapIdx = gStore.evolutionHistory.findIndex(
        (p) => p.date === snapshot.date && p.scope === 'admin'
      );
      if (existingSnapIdx >= 0) {
        gStore.evolutionHistory[existingSnapIdx] = snapshot;
      } else {
        gStore.evolutionHistory.push(snapshot);
      }

      // Alert admin once per day if goals are significantly behind past 14h
      if (
        cfg.rules.onGoalBehindAlert &&
        spHour >= 14 &&
        goalsReport.overallCompletionPct < 50 &&
        gStore.lastGoalAlertDate !== goalsReport.date &&
        params.notificationsStore
      ) {
        gStore.lastGoalAlertDate = goalsReport.date;
        await params.notificationsStore.addNotification({
          recipient_user_id: 'admin',
          type: 'novo_anuncio_admin',
          title: `Metas diárias de divulgação em ${goalsReport.overallCompletionPct}%`,
          message: `${goalsReport.pendingCount} meta(s) comercial(is) pendente(s) hoje. Abra o Painel de Comando para acionar os anúncios prioritários.`,
          action_label: 'Abrir Painel de Comando',
          action_route: '/admin/inteligencia',
        });
      }

      const summary: AutomationCycleSummary = {
        ranAt: nowIso,
        trigger: params.trigger,
        mode: cfg.mode,
        cancelledUnavailableCount,
        pausedDisconnectedCount,
        preparedCount,
        executedOfficialCount,
        retriedCount,
        failedCount,
        notes,
      };
      gStore.lastCycleSummary = summary;
      await this.writeStore(gStore);
      return { ok: true, summary };
    } finally {
      this.cycleInFlight = false;
    }
  }

  async buildCommandCenterPayload(params: {
    actor: { uid: string; email: string; role: string };
    multichannelHandle: MultichannelRuntimeHandle;
    getCatalog: () => Promise<TruckItem[]>;
    getMetricEvents: () => Promise<ListingMetricEvent[]>;
    aiOrchestrator: MultiProviderAiOrchestrator;
    sellerPlanMeta?: { autoDestaque?: boolean; listingLimit?: number };
    includeAiSummary?: boolean;
    now?: Date;
  }): Promise<DailyCommandCenterPayload> {
    const now = params.now ?? new Date();
    const [gStore, mcStore, catalog, metricEvents, accounts] = await Promise.all([
      this.readStore(),
      params.multichannelHandle.readStore(),
      params.getCatalog(),
      params.getMetricEvents(),
      params.multichannelHandle.getConnectedAccounts(),
    ]);

    const isAdmin = params.actor.role === 'admin';
    const ownedTrucks = isAdmin
      ? catalog
      : catalog.filter((t) => t.user_id === params.actor.uid);
    const ownedTruckIds = new Set(ownedTrucks.map((t) => t.id));

    const scopedMc = scopeMultichannelCollectionsForActor(
      {
        distributions: mcStore.distributions,
        logs: mcStore.logs,
        paidCampaigns: mcStore.paidCampaigns,
        xmlFeeds: mcStore.xmlFeeds,
        xmlSyncedCount: Object.keys(mcStore.xmlSyncedTrucks).length,
        xmlScheduler: mcStore.xmlScheduler,
        channelEvents: mcStore.channelEvents,
      },
      params.actor,
      ownedTruckIds
    );

    const scopedMetrics = isAdmin
      ? metricEvents
      : metricEvents.filter((m) => ownedTruckIds.has(m.truck_id));

    const aiProviders = params.aiOrchestrator.getProviderStatuses();

    const dailyGoals = computeDailyGoalsSnapshot({
      scope: isAdmin ? 'admin' : 'seller',
      ownerUid: isAdmin ? undefined : params.actor.uid,
      activeTrucks: ownedTrucks,
      distributions: scopedMc.distributions,
      paidCampaigns: scopedMc.paidCampaigns,
      attributionEvents: scopedMc.channelEvents,
      metricEvents: scopedMetrics,
      accounts,
      sellerPlanMeta: params.sellerPlanMeta,
      targetOverrides: isAdmin ? gStore.goalTargetOverrides : undefined,
      evolutionHistory: isAdmin
        ? gStore.evolutionHistory.filter((p) => p.scope === 'admin')
        : gStore.evolutionHistory.filter((p) => p.scope === params.actor.uid),
      now,
    });

    const rankedTrucks = rankTrucksForBroadcast({
      trucks: ownedTrucks,
      distributions: scopedMc.distributions,
      attributionEvents: scopedMc.channelEvents,
      metricEvents: scopedMetrics,
      accounts,
      cooldownHours: gStore.automationConfig.cooldownHoursBetweenSameTruck,
      now,
    });

    const bestTimes = analyzeBestTimesAndCalendar({
      distributions: scopedMc.distributions,
      attributionEvents: scopedMc.channelEvents,
      metricEvents: scopedMetrics,
      rankedTrucks,
      accounts,
      now,
    });

    const learning = buildContinuousLearningSnapshot({
      trucks: ownedTrucks,
      distributions: scopedMc.distributions,
      paidCampaigns: scopedMc.paidCampaigns,
      attributionEvents: scopedMc.channelEvents,
      metricEvents: scopedMetrics,
    });

    const rawIntegrations = diagnoseIntegrationsAndApis({
      accounts,
      aiProviders,
      distributions: mcStore.distributions,
      now,
    });

    // Non-admins only see safe channel readiness flags without internal tokens/masked keys/infrastructure errors
    const integrations: IntegrationDiagnosticItem[] = isAdmin
      ? rawIntegrations
      : rawIntegrations
          .filter((i) => i.category === 'social' || i.category === 'messaging')
          .map((i) => ({
            ...i,
            accountIdMasked: undefined,
            lastError: undefined,
          }));

    const scheduledTasks = scopedMc.distributions.filter(
      (d) =>
        d.status === 'preparando' ||
        d.status === 'aguardando_aprovacao' ||
        d.status === 'pronto_para_publicar'
    );
    const assistedQueue = scheduledTasks.filter(
      (d) => d.executionMode === 'manual_assistido'
    );
    const failedTasks = scopedMc.distributions.filter(
      (d) => d.status === 'erro_integracao'
    );
    const todayKey = dailyGoals.date;
    const publishedToday = scopedMc.distributions.filter(
      (d) =>
        d.status === 'publicado' &&
        String(d.publishedAt || d.updatedAt).slice(0, 10) === todayKey
    );

    const accountsNeedingAttention = integrations.filter(
      (i) => i.diagnosticCode !== 'ok' && i.category !== 'infra'
    );

    const recommendedActions: CommandCenterActionSuggestion[] = [];
    if (rankedTrucks[0] && !rankedTrucks[0].inCooldown) {
      recommendedActions.push({
        id: 'act-top-truck',
        priority: 'alta',
        actionType: 'prepare_top_listings',
        title: `Preparar divulgação de "${rankedTrucks[0].titulo}"`,
        description: `Score comercial ${rankedTrucks[0].priorityScore}/100. Melhor janela sugerida: ${bestTimes.recommendedSlots[0]?.timeLabel || '12:00'}.`,
        classification: 'recomendacao_ia',
        truckId: rankedTrucks[0].truckId,
      });
    }
    if (assistedQueue.length > 0) {
      recommendedActions.push({
        id: 'act-assisted-queue',
        priority: 'alta',
        actionType: 'run_assisted_queue',
        title: `${assistedQueue.length} publicação(ões) aguardando envio assistido`,
        description: 'Abrir compositor oficial, publicar e confirmar explicitamente o link após a postagem.',
        classification: 'observado',
        taskId: assistedQueue[0].id,
      });
    }
    if (failedTasks.length > 0) {
      recommendedActions.push({
        id: 'act-failed-task',
        priority: 'alta',
        actionType: 'retry_failed_task',
        title: `${failedTasks.length} tarefa(s) com erro de integração`,
        description: failedTasks[0].errorMessage || 'Revisar credenciais ou converter para envio manual assistido.',
        classification: 'observado',
        taskId: failedTasks[0].id,
      });
    }
    if (isAdmin && accountsNeedingAttention.length > 0) {
      recommendedActions.push({
        id: 'act-reconnect-acc',
        priority: 'media',
        actionType: 'reconnect_account',
        title: `${accountsNeedingAttention.length} integração(ões) precisam de atenção`,
        description: accountsNeedingAttention
          .slice(0, 3)
          .map((a) => `${a.name}: ${a.statusLabel}`)
          .join(' · '),
        classification: 'observado',
        serviceId: accountsNeedingAttention[0].serviceId,
      });
    }
    if (!bestTimes.hasSufficientObservedHistory) {
      recommendedActions.push({
        id: 'act-ab-test',
        priority: 'media',
        actionType: 'run_ab_time_test',
        title: 'Executar rodízio de horários (12:00 vs 18:30) para gerar histórico real',
        description:
          'Poucos registros históricos por horário até o momento; use links UTM nos posts para alimentar o aprendizado contínuo.',
        classification: 'recomendacao_ia',
      });
    }

    const fallbackSummaryText = [
      `Resumo de hoje (${dailyGoals.date}): ${rankedTrucks.filter((t) => !t.inCooldown).length} anúncio(s) elegível(is) prontos para divulgação, ${publishedToday.length} publicação(ões) confirmada(s) hoje e progresso global de ${dailyGoals.overallCompletionPct}% nas metas diárias.`,
      rankedTrucks[0]
        ? `Prioridade #1: "${rankedTrucks[0].titulo}" (score ${rankedTrucks[0].priorityScore}/100, melhor janela ${bestTimes.recommendedSlots[0]?.timeLabel || '12:00'}).`
        : 'Nenhum anúncio elegível ativo nesta conta no momento.',
      failedTasks.length > 0
        ? `Atenção: ${failedTasks.length} tarefa(s) com falha de API aguardando revisão ou envio manual.`
        : 'Fila operacional sem falhas pendentes.',
    ].join(' ');

    let aiSummary = {
      text: fallbackSummaryText,
      providerId: 'local_deterministic',
      model: 'rules-engine-v1',
      sourceLabel: 'motor_deterministico_local',
      cached: false,
    };

    if (params.includeAiSummary) {
      const prompt = [
        'Resuma em no máximo 3 frases objetivas em português do Brasil a prioridade comercial de hoje para um marketplace de caminhões.',
        `Dados observados (não invente números): anúncios elegíveis=${rankedTrucks.length}; metas concluídas=${dailyGoals.overallCompletionPct}%; publicações hoje=${publishedToday.length}; pendências na fila=${scheduledTasks.length}; falhas=${failedTasks.length}.`,
        rankedTrucks[0] ? `Top anúncio: ${rankedTrucks[0].titulo} (score ${rankedTrucks[0].priorityScore}/100).` : '',
        `Melhor janela: ${bestTimes.recommendedSlots[0]?.timeLabel || '12:00'} (${bestTimes.recommendedSlots[0]?.classification || 'estimativa'}).`,
      ]
        .filter(Boolean)
        .join('\n');

      const aiRes = await params.aiOrchestrator.generateText({
        task: 'daily_plan',
        prompt,
        actorKey: `cmd:${params.actor.uid}:${dailyGoals.date}:${publishedToday.length}:${scheduledTasks.length}`,
        localFallbackText: fallbackSummaryText,
      });
      aiSummary = {
        text: aiRes.text,
        providerId: aiRes.providerId,
        model: aiRes.model,
        sourceLabel: aiRes.sourceLabel,
        cached: aiRes.cached,
      };
    }

    const scopedLogs = isAdmin
      ? gStore.automationLogs.slice(0, 80)
      : gStore.automationLogs
          .filter((l) => l.actorId === params.actor.uid || (l.truckId && ownedTruckIds.has(l.truckId)))
          .slice(0, 40);

    return {
      generatedAt: now.toISOString(),
      scope: isAdmin ? 'admin' : 'seller',
      mode: gStore.automationConfig.mode,
      dailyGoals,
      rankedTrucks: rankedTrucks.slice(0, 25),
      bestTimes,
      learning,
      integrations,
      aiProviders,
      aiExecutiveSummary: aiSummary,
      queues: {
        scheduledTasks,
        assistedQueue,
        failedTasks,
        publishedToday,
      },
      accountsNeedingAttention,
      recommendedActions,
      automationConfig: isAdmin
        ? gStore.automationConfig
        : {
            ...DEFAULT_AUTOMATION_CONFIG,
            mode: gStore.automationConfig.mode,
            cooldownHoursBetweenSameTruck: gStore.automationConfig.cooldownHoursBetweenSameTruck,
          },
      automationLogs: scopedLogs,
      lastCycleSummary: isAdmin ? gStore.lastCycleSummary : undefined,
    };
  }
}

export function registerGrowthOperationsRoutes(
  app: express.Express,
  options: {
    store: GrowthOperationsStore;
    multichannelHandle: MultichannelRuntimeHandle;
    aiOrchestrator: MultiProviderAiOrchestrator;
    notificationsStore?: PlatformNotificationsStore;
    requireAdmin: express.RequestHandler;
    requireBroadcastUser: express.RequestHandler;
    verifyAuth: (req: express.Request) => { uid: string; email: string; role: string } | null;
    getCatalog: () => Promise<TruckItem[]>;
    getMetricEvents: () => Promise<ListingMetricEvent[]>;
    getSellerPlanMeta?: (uid: string) => Promise<{ autoDestaque?: boolean; listingLimit?: number }>;
    appendAuditLog?: (entry: {
      actor_id: string;
      actor_email?: string;
      actor_role: string;
      acao: string;
      recurso: string;
      detalhes: string;
    }) => Promise<void>;
  }
) {
  app.get('/api/ai/providers', options.requireBroadcastUser, (req, res) => {
    const auth = options.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    return res.json({
      ok: true,
      providers: options.aiOrchestrator.getProviderStatuses(),
    });
  });

  app.get('/api/growth/command-center', options.requireBroadcastUser, async (req, res) => {
    const auth = options.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    try {
      const includeAi = req.query.ai === '1' || req.query.ai === 'true';
      const sellerPlanMeta =
        auth.role !== 'admin' && options.getSellerPlanMeta
          ? await options.getSellerPlanMeta(auth.uid)
          : undefined;
      const payload = await options.store.buildCommandCenterPayload({
        actor: auth,
        multichannelHandle: options.multichannelHandle,
        getCatalog: options.getCatalog,
        getMetricEvents: options.getMetricEvents,
        aiOrchestrator: options.aiOrchestrator,
        sellerPlanMeta,
        includeAiSummary: includeAi,
      });
      return res.json({ ok: true, ...payload });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao montar Painel de Comando Diário.',
      });
    }
  });

  app.put('/api/growth/automation/config', options.requireAdmin, async (req, res) => {
    const auth = options.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });

    const body = req.body || {};
    const validModes: AutomationOperationMode[] = ['manual', 'assistido', 'automatico'];
    const current = await options.store.readStore();
    const nextCfg: AutomationConfig = {
      ...current.automationConfig,
      mode: validModes.includes(body.mode) ? body.mode : current.automationConfig.mode,
      allowedHoursStart:
        Number.isFinite(Number(body.allowedHoursStart))
          ? Math.max(0, Math.min(23, Math.round(Number(body.allowedHoursStart))))
          : current.automationConfig.allowedHoursStart,
      allowedHoursEnd:
        Number.isFinite(Number(body.allowedHoursEnd))
          ? Math.max(0, Math.min(23, Math.round(Number(body.allowedHoursEnd))))
          : current.automationConfig.allowedHoursEnd,
      maxDailyAutoPublications:
        Number.isFinite(Number(body.maxDailyAutoPublications))
          ? Math.max(1, Math.min(50, Math.round(Number(body.maxDailyAutoPublications))))
          : current.automationConfig.maxDailyAutoPublications,
      maxDailyBudgetBrl:
        Number.isFinite(Number(body.maxDailyBudgetBrl))
          ? Math.max(0, Math.min(50000, Number(body.maxDailyBudgetBrl)))
          : current.automationConfig.maxDailyBudgetBrl,
      cooldownHoursBetweenSameTruck:
        Number.isFinite(Number(body.cooldownHoursBetweenSameTruck))
          ? Math.max(1, Math.min(168, Math.round(Number(body.cooldownHoursBetweenSameTruck))))
          : current.automationConfig.cooldownHoursBetweenSameTruck,
      allowedAutoPlatforms: Array.isArray(body.allowedAutoPlatforms)
        ? body.allowedAutoPlatforms.map(String) as MultichannelPlatformId[]
        : current.automationConfig.allowedAutoPlatforms,
      rules:
        body.rules && typeof body.rules === 'object'
          ? {
              ...current.automationConfig.rules,
              ...Object.fromEntries(
                Object.keys(current.automationConfig.rules).map((k) => [
                  k,
                  typeof body.rules[k] === 'boolean'
                    ? body.rules[k]
                    : current.automationConfig.rules[k as keyof AutomationRulesToggles],
                ])
              ),
            }
          : current.automationConfig.rules,
      authorizedByUid: auth.uid,
      authorizedByEmail: auth.email,
      authorizedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    current.automationConfig = nextCfg;
    current.automationLogs.unshift({
      id: `glog-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ruleId: 'manual_command',
      level: 'info',
      actorId: auth.uid,
      message: `Configuração de automação atualizada por ${auth.email || auth.uid}: modo=${nextCfg.mode}, limite=${nextCfg.maxDailyAutoPublications}/dia, janela=${nextCfg.allowedHoursStart}h–${nextCfg.allowedHoursEnd}h.`,
    });
    await options.store.writeStore(current);

    if (options.appendAuditLog) {
      await options.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        acao: 'CONFIG_AUTOMACAO_CRESCIMENTO',
        recurso: 'growth:automation-config',
        detalhes: `Modo=${nextCfg.mode}, janela=${nextCfg.allowedHoursStart}h-${nextCfg.allowedHoursEnd}h, maxDaily=${nextCfg.maxDailyAutoPublications}.`,
      });
    }

    return res.json({ ok: true, automationConfig: nextCfg });
  });

  app.put('/api/growth/goals/config', options.requireAdmin, async (req, res) => {
    const auth = options.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    const raw = req.body?.goalTargetOverrides;
    if (!raw || typeof raw !== 'object') {
      return res.status(400).json({ ok: false, error: 'goalTargetOverrides inválido.' });
    }
    const current = await options.store.readStore();
    const cleaned: Partial<Record<DailyGoalItem['id'], number>> = {};
    for (const [k, v] of Object.entries(raw)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n <= 10000) {
        cleaned[k as DailyGoalItem['id']] = Math.round(n);
      }
    }
    current.goalTargetOverrides = cleaned;
    await options.store.writeStore(current);
    return res.json({ ok: true, goalTargetOverrides: cleaned });
  });

  app.post('/api/growth/prepare-dispatch', options.requireBroadcastUser, async (req, res) => {
    const auth = options.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    const truckId = typeof req.body?.truckId === 'string' ? req.body.truckId.trim() : '';
    const placementId = (typeof req.body?.placementId === 'string'
      ? req.body.placementId.trim()
      : 'facebook_feed') as MultichannelPlacementId;
    const scheduledAt =
      typeof req.body?.scheduledAt === 'string' && req.body.scheduledAt.trim()
        ? req.body.scheduledAt.trim()
        : undefined;
    const originUrl =
      typeof req.body?.originUrl === 'string' && /^https?:\/\//i.test(req.body.originUrl)
        ? req.body.originUrl.trim()
        : 'https://caminhoesavenda.com';

    const catalog = await options.getCatalog();
    const targetTruck = catalog.find((t) => t.id === truckId);
    const elig = validateTruckDistributionEligibility(targetTruck, auth);
    if (!elig.ok || !targetTruck) {
      return res.status(elig.ok ? 404 : elig.statusCode).json({
        ok: false,
        error: elig.ok ? 'Anúncio não encontrado.' : elig.error,
      });
    }

    const platformId: MultichannelPlatformId =
      placementId.startsWith('instagram')
        ? 'instagram_organic'
        : placementId.startsWith('whatsapp')
          ? 'whatsapp'
          : placementId.startsWith('youtube')
            ? 'youtube'
            : placementId === 'telegram_broadcast' || placementId === 'email_comercial'
              ? 'social_extra'
              : 'facebook_organic';

    const mcStore = await paramsMcRead(options.multichannelHandle);
    const idempotencyKey = computeDistributionIdempotencyKey({
      truckId: targetTruck.id,
      platformId,
      placementId,
      scheduledAt,
    });
    const dup = isDuplicateDistributionTask(mcStore.distributions, idempotencyKey);
    if (dup) {
      return res.status(409).json({
        ok: false,
        error: `Já existe uma tarefa ativa idêntica para "${targetTruck.titulo}" (${placementId}).`,
      });
    }

    const adapted = adaptVehicleForPlacement(targetTruck, placementId, {
      originUrl,
      sitePhone: '(41) 99999-0000',
      scheduledAt,
    });
    const nowIso = new Date().toISOString();
    const gStore = await options.store.readStore();
    const wantOfficial =
      auth.role === 'admin' &&
      req.body?.executionMode === 'api_oficial' &&
      gStore.automationConfig.mode !== 'manual';

    const task: DistributionTaskItem = {
      id: `dist-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      idempotencyKey,
      truckId: targetTruck.id,
      truckTitle: targetTruck.titulo,
      truckPrice: targetTruck.preco,
      truckImageUrl: adapted.primaryMediaUrl,
      platformId,
      placementId,
      status: 'pronto_para_publicar',
      executionMode: wantOfficial ? 'api_oficial' : 'manual_assistido',
      headline: adapted.headline,
      description: adapted.description,
      hashtags: adapted.hashtags,
      commercialCta: adapted.commercialCta,
      trackableLink: adapted.trackableLink,
      scheduledAt,
      attempts: 0,
      maxAttempts: 3,
      createdBy: auth.uid,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    mcStore.distributions.unshift(task);
    await options.multichannelHandle.writeStore(mcStore);
    return res.status(201).json({
      ok: true,
      task,
      message: `Publicação preparada para "${targetTruck.titulo}" em ${placementId}.`,
    });
  });

  app.post('/api/growth/run-cycle', options.requireAdmin, async (req, res) => {
    const auth = options.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão não autenticada.' });
    const run = await options.store.runAutomationCycle({
      trigger: 'manual',
      multichannelHandle: options.multichannelHandle,
      getCatalog: options.getCatalog,
      getMetricEvents: options.getMetricEvents,
      aiOrchestrator: options.aiOrchestrator,
      notificationsStore: options.notificationsStore,
      originUrl: typeof req.body?.originUrl === 'string' ? req.body.originUrl : undefined,
    });
    if (run.busy) {
      return res.status(409).json({ ok: false, error: 'Ciclo de automação já em andamento.' });
    }
    return res.json({ ok: true, summary: run.summary });
  });
}

async function paramsMcRead(handle: MultichannelRuntimeHandle): Promise<MultichannelStoreData> {
  return handle.readStore();
}
