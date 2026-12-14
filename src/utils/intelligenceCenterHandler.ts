import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ListingReportItem,
  ServerAuditEntry,
  TruckItem,
  UserProfile,
  UserRole,
} from '../types';
import { isValidListingId, sanitizeListingText } from './listingsStore';
import { applySevenDayAutoRepublish, getNextRepublishInfo } from './listingQualityAndDuplicate';
import {
  analyzePriceIntelligence,
  computeSellerTrustProfiles,
  DEFAULT_INTELLIGENCE_CONFIG,
  evaluateQualityScore,
  scanAvailabilityMonitoring,
  type IntelligenceConfig,
  type MonitoringFinding,
  type PriceIntelligenceReport,
  type QualityScoreReport,
  type RenewalHistoryEntry,
  type SellerTrustProfile,
  type SpamEventEntry,
} from './intelligenceCenter';
import type { PlatformNotificationsStore } from './platformNotificationsHandler';

const MAX_RENEWAL_HISTORY = 500;
const MAX_SPAM_EVENTS = 500;

export interface IntelligenceCenterStoreData {
  config: IntelligenceConfig;
  renewalHistory: RenewalHistoryEntry[];
  spamEvents: SpamEventEntry[];
  lastMaintenanceRunAt: string;
  updatedAt: string;
}

export class IntelligenceCenterStore {
  private readonly filePath: string;
  private state: IntelligenceCenterStoreData = {
    config: { ...DEFAULT_INTELLIGENCE_CONFIG },
    renewalHistory: [],
    spamEvents: [],
    lastMaintenanceRunAt: '',
    updatedAt: '',
  };
  private loaded = false;
  private maintenanceInFlight: Promise<{
    renewedCount: number;
    monitoringNotifiedCount: number;
    monitoringAdjustedCount: number;
  }> | null = null;
  private readonly submitBuckets = new Map<string, number[]>();

  constructor(private readonly dataDir: string) {
    this.filePath = path.resolve(dataDir, 'intelligence-center.json');
  }

  async ensureLoaded(): Promise<IntelligenceCenterStoreData> {
    if (this.loaded) return this.state;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<IntelligenceCenterStoreData>;
      this.state = {
        config: {
          ...DEFAULT_INTELLIGENCE_CONFIG,
          ...(parsed?.config && typeof parsed.config === 'object' ? parsed.config : {}),
        },
        renewalHistory: Array.isArray(parsed?.renewalHistory)
          ? parsed.renewalHistory.slice(0, MAX_RENEWAL_HISTORY)
          : [],
        spamEvents: Array.isArray(parsed?.spamEvents)
          ? parsed.spamEvents.slice(0, MAX_SPAM_EVENTS)
          : [],
        lastMaintenanceRunAt:
          typeof parsed?.lastMaintenanceRunAt === 'string' ? parsed.lastMaintenanceRunAt : '',
        updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      this.state = {
        config: { ...DEFAULT_INTELLIGENCE_CONFIG },
        renewalHistory: [],
        spamEvents: [],
        lastMaintenanceRunAt: '',
        updatedAt: '',
      };
    }
    this.loaded = true;
    return this.state;
  }

  private async save(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    this.state.updatedAt = new Date().toISOString();
    const tmpFile = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(this.state, null, 2), 'utf8');
    await fs.rename(tmpFile, this.filePath);
  }

  async getConfig(): Promise<IntelligenceConfig> {
    await this.ensureLoaded();
    return this.state.config;
  }

  async updateConfig(patch: Partial<IntelligenceConfig>): Promise<IntelligenceConfig> {
    await this.ensureLoaded();
    const clamp = (v: unknown, min: number, max: number, fb: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fb;
    };
    this.state.config = {
      ...this.state.config,
      ...(typeof patch.autoRejectEnabled === 'boolean'
        ? { autoRejectEnabled: patch.autoRejectEnabled }
        : {}),
      ...(patch.autoRejectMinScore !== undefined
        ? { autoRejectMinScore: clamp(patch.autoRejectMinScore, 0, 80, 45) }
        : {}),
      ...(typeof patch.autoRejectRequireCriticalIssues === 'boolean'
        ? { autoRejectRequireCriticalIssues: patch.autoRejectRequireCriticalIssues }
        : {}),
      ...(typeof patch.autoPauseReportsEnabled === 'boolean'
        ? { autoPauseReportsEnabled: patch.autoPauseReportsEnabled }
        : {}),
      ...(patch.monitoringStaleDays !== undefined
        ? { monitoringStaleDays: clamp(patch.monitoringStaleDays, 7, 180, 21) }
        : {}),
      ...(patch.monitoringDowngradeGraceDays !== undefined
        ? { monitoringDowngradeGraceDays: clamp(patch.monitoringDowngradeGraceDays, 1, 60, 7) }
        : {}),
      ...(typeof patch.autoDowngradeUnconfirmed === 'boolean'
        ? { autoDowngradeUnconfirmed: patch.autoDowngradeUnconfirmed }
        : {}),
      ...(typeof patch.autoSuspendUnconfirmed === 'boolean'
        ? { autoSuspendUnconfirmed: patch.autoSuspendUnconfirmed }
        : {}),
      updated_at: new Date().toISOString(),
    };
    await this.save();
    return this.state.config;
  }

  async recordRenewalEntries(
    renewedTrucks: readonly TruckItem[],
    source: RenewalHistoryEntry['source']
  ): Promise<void> {
    if (renewedTrucks.length === 0) return;
    await this.ensureLoaded();
    const nowIso = new Date().toISOString();
    const entries: RenewalHistoryEntry[] = [];
    for (const t of renewedTrucks) {
      // Idempotency: avoid duplicate history record for same listing within same hour
      const recentDup = this.state.renewalHistory.some(
        (h) =>
          h.listing_id === t.id &&
          Math.abs(Date.parse(nowIso) - Date.parse(h.renewed_at)) < 60 * 60 * 1000
      );
      if (recentDup) continue;
      entries.push({
        id: `ren-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        listing_id: t.id,
        listing_titulo: sanitizeListingText(t.titulo, 140) || t.id,
        user_id: t.user_id,
        republish_count: Number(t.republish_count) || 1,
        renewed_at: t.republished_at || nowIso,
        source,
      });
    }
    if (entries.length > 0) {
      this.state.renewalHistory = [...entries, ...this.state.renewalHistory].slice(0, MAX_RENEWAL_HISTORY);
      await this.save();
    }
  }

  /**
   * 8. Anti-spam sliding-window rate check for listing submissions
   */
  async checkAndTrackSubmissionSpam(input: {
    actorKey: string;
    userId?: string;
    role?: string;
    titulo?: string;
    limitPer10Min?: number;
  }): Promise<{ allowed: boolean; reason?: string }> {
    if (input.role === 'admin') return { allowed: true };
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    const maxAttempts = input.limitPer10Min ?? 12;
    const prev = (this.submitBuckets.get(input.actorKey) || []).filter((ts) => now - ts < windowMs);
    if (prev.length >= maxAttempts) {
      this.submitBuckets.set(input.actorKey, prev);
      const reason = 'Limite temporário de submissões atingido (proteção anti-spam). Aguarde alguns minutos.';
      await this.recordSpamEvent({
        actorKey: input.actorKey,
        userId: input.userId,
        reason,
        listingTitulo: input.titulo,
      });
      return { allowed: false, reason };
    }
    prev.push(now);
    this.submitBuckets.set(input.actorKey, prev);
    return { allowed: true };
  }

  async recordSpamEvent(input: {
    actorKey: string;
    userId?: string;
    reason: string;
    listingTitulo?: string;
  }): Promise<SpamEventEntry> {
    await this.ensureLoaded();
    const entry: SpamEventEntry = {
      id: `spam-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      actor_key: sanitizeListingText(input.actorKey, 80),
      ...(input.userId ? { user_id: input.userId } : {}),
      reason: sanitizeListingText(input.reason, 220),
      ...(input.listingTitulo ? { listing_titulo: sanitizeListingText(input.listingTitulo, 120) } : {}),
      created_at: new Date().toISOString(),
    };
    this.state.spamEvents.unshift(entry);
    if (this.state.spamEvents.length > MAX_SPAM_EVENTS) {
      this.state.spamEvents.length = MAX_SPAM_EVENTS;
    }
    await this.save();
    return entry;
  }

  async getSnapshot(): Promise<IntelligenceCenterStoreData> {
    await this.ensureLoaded();
    return this.state;
  }

  /**
   * Executes idempotent 7-day auto-renewal + periodic availability monitoring scan.
   * Uses an in-flight mutex so concurrent calls or ticks never duplicate work.
   */
  async runScheduledMaintenance(params: {
    source: RenewalHistoryEntry['source'];
    getCatalog: () => Promise<TruckItem[]>;
    getReports: () => Promise<ListingReportItem[]>;
    saveUpdatedTrucks: (trucks: readonly TruckItem[]) => Promise<void>;
    notificationsStore?: PlatformNotificationsStore;
    appendAuditLog?: (entry: {
      actor_id: string;
      actor_email: string;
      actor_role: string;
      acao: string;
      recurso: string;
      detalhes: string;
    }) => Promise<unknown>;
    nowMs?: number;
  }): Promise<{
    renewedCount: number;
    monitoringNotifiedCount: number;
    monitoringAdjustedCount: number;
  }> {
    if (this.maintenanceInFlight) {
      return this.maintenanceInFlight;
    }
    const task = (async () => {
      await this.ensureLoaded();
      const nowMs = params.nowMs ?? Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const [catalog, reports] = await Promise.all([params.getCatalog(), params.getReports()]);

      // 1. 7-day auto-renewal sweep (respects active, approved, non-sold, non-suspended)
      const eligibleOnly = catalog.filter((t) => !t.suspenso);
      const { updatedTrucks, republishedIds } = applySevenDayAutoRepublish(eligibleOnly, nowMs);
      const updatedMap = new Map(updatedTrucks.map((t) => [t.id, t]));
      const trucksToPersist: TruckItem[] = [];

      if (republishedIds.length > 0) {
        const renewedList: TruckItem[] = [];
        for (const id of republishedIds) {
          const t = updatedMap.get(id);
          if (t) {
            trucksToPersist.push(t);
            renewedList.push(t);
          }
        }
        await this.recordRenewalEntries(renewedList, params.source);
      }

      // 2. Availability monitoring scan
      const workingCatalog = catalog.map((t) => updatedMap.get(t.id) || t);
      const findings = scanAvailabilityMonitoring(
        workingCatalog,
        reports,
        this.state.config,
        nowMs
      );
      let monitoringNotifiedCount = 0;
      let monitoringAdjustedCount = 0;
      const byId = new Map(workingCatalog.map((t) => [t.id, t]));

      for (const finding of findings) {
        const target = byId.get(finding.listingId);
        if (!target) continue;

        if (!finding.alreadyNotified) {
          const patched: TruckItem = {
            ...target,
            aviso_confirmacao_enviado_em: nowIso,
          };
          trucksToPersist.push(patched);
          byId.set(target.id, patched);

          if (params.notificationsStore && target.user_id) {
            await params.notificationsStore.addNotification({
              recipient_user_id: target.user_id,
              type: 'confirmar_disponibilidade',
              title: `Confirme a disponibilidade: ${target.titulo}`,
              message: `${finding.reasons.join(' ')} Acesse Meus Anúncios para confirmar se ainda está disponível ou marcar como vendido.`,
              listing_id: target.id,
              listing_titulo: target.titulo,
              action_label: 'Confirmar em Meus Anúncios',
              action_route: '/painel/anuncios',
            });
            monitoringNotifiedCount += 1;
          }
        } else if (finding.suggestedAction === 'reduzir_prioridade' && this.state.config.autoDowngradeUnconfirmed && !target.prioridade_reduzida) {
          const patched: TruckItem = {
            ...target,
            prioridade_reduzida: true,
            updated_at: nowIso,
          };
          trucksToPersist.push(patched);
          byId.set(target.id, patched);
          monitoringAdjustedCount += 1;
        } else if (finding.suggestedAction === 'suspender_temporariamente' && this.state.config.autoSuspendUnconfirmed && !target.suspenso) {
          const patched: TruckItem = {
            ...target,
            suspenso: true,
            suspenso_motivo: 'Suspensão temporária por falta de confirmação periódica de disponibilidade.',
            updated_at: nowIso,
          };
          trucksToPersist.push(patched);
          byId.set(target.id, patched);
          monitoringAdjustedCount += 1;
        }
      }

      if (trucksToPersist.length > 0) {
        // Deduplicate by id (last write wins)
        const deduped = Array.from(new Map(trucksToPersist.map((t) => [t.id, t])).values());
        await params.saveUpdatedTrucks(deduped);
      }

      this.state.lastMaintenanceRunAt = nowIso;
      await this.save();

      if (
        (republishedIds.length > 0 || monitoringNotifiedCount > 0 || monitoringAdjustedCount > 0) &&
        params.appendAuditLog
      ) {
        await params.appendAuditLog({
          actor_id: 'central-inteligencia',
          actor_email: 'inteligencia@caminhoesavenda',
          actor_role: 'admin',
          acao: 'ROTINA_MANUTENCAO_INTELIGENTE',
          recurso: 'catalog:maintenance',
          detalhes: `Renovados 7d: ${republishedIds.length} · Avisos de disponibilidade: ${monitoringNotifiedCount} · Ajustes de prioridade/suspensão: ${monitoringAdjustedCount}.`,
        });
      }

      return {
        renewedCount: republishedIds.length,
        monitoringNotifiedCount,
        monitoringAdjustedCount,
      };
    })().finally(() => {
      this.maintenanceInFlight = null;
    });

    this.maintenanceInFlight = task;
    return task;
  }
}

export interface MyListingIntelligenceItem {
  listingId: string;
  quality: QualityScoreReport;
  priceAnalysis: PriceIntelligenceReport;
  renewalInfo: ReturnType<typeof getNextRepublishInfo>;
  needsAvailabilityConfirmation: boolean;
  monitoringReasons: string[];
}

export interface IntelligenceRoutesDeps {
  store: IntelligenceCenterStore;
  verifyAuth: (req: express.Request) => { uid: string; role: string; email?: string } | null;
  requireAdmin: express.RequestHandler;
  getCatalog: () => Promise<TruckItem[]>;
  getAllUsers: () => Promise<UserProfile[]>;
  getReports: () => Promise<ListingReportItem[]>;
  getAuditLogs: (limit?: number) => Promise<ServerAuditEntry[]>;
  getUserPlanSummary: (
    userId: string,
    role: string
  ) => Promise<{
    planId: string;
    planName: string;
    listingLimit: number;
    autoDestaque: boolean;
  }>;
  saveUpdatedTrucks: (trucks: readonly TruckItem[]) => Promise<void>;
  onAdminModerationAction: (input: {
    listingId: string;
    action:
      | 'aprovar'
      | 'reprovar'
      | 'solicitar_correcao'
      | 'suspender'
      | 'reativar'
      | 'remover'
      | 'destacar'
      | 'remover_destaque'
      | 'marcar_vendido'
      | 'reabrir';
    actor: { uid: string; role: string; email?: string };
    motivo?: string;
  }) => Promise<{ ok: true; truck?: TruckItem } | { ok: false; status: number; error: string }>;
  notificationsStore?: PlatformNotificationsStore;
  appendAuditLog: (entry: {
    actor_id: string;
    actor_email: string;
    actor_role: string;
    acao: string;
    recurso: string;
    detalhes: string;
  }) => Promise<unknown>;
}

export function registerIntelligenceCenterRoutes(
  app: express.Express,
  deps: IntelligenceRoutesDeps
): void {
  // 1. Authenticated User's Private Intelligence ("MEUS ANÚNCIOS" enrichment — strictly own listings)
  app.get('/api/intelligence/my', async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Autenticação necessária para acessar a Central de Inteligência.' });
    }

    try {
      const [catalog, reports, planSummary, storeSnapshot] = await Promise.all([
        deps.getCatalog(),
        deps.getReports(),
        deps.getUserPlanSummary(auth.uid, auth.role),
        deps.store.getSnapshot(),
      ]);

      const myListings = catalog.filter((t) => t.user_id === auth.uid);
      const monitoringFindings = scanAvailabilityMonitoring(
        myListings,
        reports,
        storeSnapshot.config
      );
      const monitoringByListing = new Map<string, MonitoringFinding>(
        monitoringFindings.map((f) => [f.listingId, f])
      );

      const items: Record<string, MyListingIntelligenceItem> = {};
      for (const truck of myListings) {
        const quality = evaluateQualityScore(truck);
        const priceAnalysis = analyzePriceIntelligence(truck, catalog);
        const renewalInfo = getNextRepublishInfo(truck);
        const finding = monitoringByListing.get(truck.id);
        items[truck.id] = {
          listingId: truck.id,
          quality,
          priceAnalysis,
          renewalInfo,
          needsAvailabilityConfirmation: Boolean(finding),
          monitoringReasons: finding?.reasons || [],
        };
      }

      const activeCount = myListings.filter(
        (t) => !t.vendido && t.status_publicacao !== 'arquivado'
      ).length;

      return res.json({
        ok: true,
        planBenefits: {
          ...planSummary,
          activeCount,
        },
        items,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao carregar análises dos seus anúncios.',
      });
    }
  });

  // 2. Owner confirms listing availability (resets monitoring downgrade/suspension & updates confirmado_em)
  app.post('/api/intelligence/listings/:id/confirm-availability', async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Autenticação necessária.' });
    }

    const listingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(listingId)) {
      return res.status(400).json({ ok: false, error: 'ID de anúncio inválido.' });
    }

    try {
      const catalog = await deps.getCatalog();
      const target = catalog.find((t) => t.id === listingId);
      if (!target) {
        return res.status(404).json({ ok: false, error: 'Anúncio não encontrado.' });
      }
      if (auth.role !== 'admin' && target.user_id !== auth.uid) {
        return res.status(403).json({
          ok: false,
          error: 'Você só pode confirmar a disponibilidade dos seus próprios anúncios.',
        });
      }

      const nowIso = new Date().toISOString();
      const updated: TruckItem = {
        ...target,
        confirmado_em: nowIso,
        aviso_confirmacao_enviado_em: undefined,
        prioridade_reduzida: false,
        suspenso: false,
        suspenso_motivo: undefined,
        updated_at: nowIso,
      };
      await deps.saveUpdatedTrucks([updated]);
      await deps.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'CONFIRMACAO_DISPONIBILIDADE',
        recurso: `listing:${target.id}`,
        detalhes: `Anunciante confirmou disponibilidade do anúncio "${target.titulo}".`,
      });

      return res.json({
        ok: true,
        listing: updated,
        message: 'Disponibilidade confirmada! Seu anúncio mantém prioridade normal no catálogo.',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao confirmar disponibilidade.',
      });
    }
  });

  // 3. Admin-only Central de Inteligência Overview (all 10 modules consolidated)
  app.get('/api/admin/intelligence/overview', deps.requireAdmin, async (_req, res) => {
    try {
      const [catalog, users, reports, auditLogs, storeSnapshot] = await Promise.all([
        deps.getCatalog(),
        deps.getAllUsers(),
        deps.getReports(),
        deps.getAuditLogs(150),
        deps.store.getSnapshot(),
      ]);

      const qualityByListing: Record<string, QualityScoreReport> = {};
      const priceByListing: Record<string, PriceIntelligenceReport> = {};
      const renewalByListing: Record<string, ReturnType<typeof getNextRepublishInfo>> = {};

      for (const truck of catalog) {
        qualityByListing[truck.id] = evaluateQualityScore(truck);
        priceByListing[truck.id] = analyzePriceIntelligence(truck, catalog);
        renewalByListing[truck.id] = getNextRepublishInfo(truck);
      }

      const monitoringFindings = scanAvailabilityMonitoring(
        catalog,
        reports,
        storeSnapshot.config
      );
      const sellerTrustProfiles: SellerTrustProfile[] = computeSellerTrustProfiles({
        users,
        trucks: catalog,
        reports,
        spamEvents: storeSnapshot.spamEvents,
      });

      const pendingVerifications = users.filter(
        (u) => u.role !== 'admin' && u.ativo !== false && !u.cadastro_conferido
      );

      const suspectedDuplicates = catalog.filter((t) => Boolean(t.possivel_duplicado));
      const lowQualityListings = catalog.filter((t) => {
        const q = qualityByListing[t.id];
        return q && q.score < 75 && !t.vendido;
      });

      return res.json({
        ok: true,
        config: storeSnapshot.config,
        lastMaintenanceRunAt: storeSnapshot.lastMaintenanceRunAt,
        summary: {
          totalListings: catalog.length,
          pendingCount: catalog.filter((t) => t.status_publicacao === 'pendente').length,
          approvedCount: catalog.filter((t) => t.status_publicacao === 'aprovado' && !t.vendido).length,
          rejectedCount: catalog.filter((t) => t.status_publicacao === 'reprovado').length,
          featuredCount: catalog.filter((t) => t.destaque && !t.vendido).length,
          soldCount: catalog.filter((t) => t.vendido).length,
          openReportsCount: reports.filter((r) => r.status === 'aberta' || r.status === 'em_analise').length,
          duplicatesCount: suspectedDuplicates.length,
          lowQualityCount: lowQualityListings.length,
          pendingVerificationsCount: pendingVerifications.length,
          monitoringCount: monitoringFindings.length,
          renewalsCount: storeSnapshot.renewalHistory.length,
          spamEventsCount: storeSnapshot.spamEvents.length,
        },
        qualityByListing,
        priceByListing,
        renewalByListing,
        monitoringFindings,
        sellerTrustProfiles,
        pendingVerifications,
        reports,
        renewalHistory: storeSnapshot.renewalHistory,
        spamEvents: storeSnapshot.spamEvents,
        auditLogs,
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao carregar Central de Inteligência.',
      });
    }
  });

  // 4. Admin updates Intelligence auto-moderation & monitoring rules
  app.put('/api/admin/intelligence/config', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    try {
      const updated = await deps.store.updateConfig(req.body || {});
      await deps.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'ATUALIZAR_REGRAS_INTELIGENCIA',
        recurso: 'intelligence:config',
        detalhes: `Regras atualizadas (autoReprovar=${updated.autoRejectEnabled}, notaMin=${updated.autoRejectMinScore}, diasMonitor=${updated.monitoringStaleDays}).`,
      });
      return res.json({ ok: true, config: updated });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao salvar regras.' });
    }
  });

  // 5. Admin manually triggers scheduled maintenance (7-day renewal + availability scan)
  app.post('/api/admin/intelligence/run-maintenance', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão inválida.' });
    try {
      const result = await deps.store.runScheduledMaintenance({
        source: 'manual_admin',
        getCatalog: deps.getCatalog,
        getReports: deps.getReports,
        saveUpdatedTrucks: deps.saveUpdatedTrucks,
        notificationsStore: deps.notificationsStore,
        appendAuditLog: deps.appendAuditLog,
      });
      return res.json({ ok: true, ...result });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao executar manutenção.' });
    }
  });

  // 6. Unified Admin Moderation Action (aprovar, reprovar, corrigir, suspender, remover, destacar, vendido)
  const ALLOWED_ACTIONS = new Set([
    'aprovar',
    'reprovar',
    'solicitar_correcao',
    'suspender',
    'reativar',
    'remover',
    'destacar',
    'remover_destaque',
    'marcar_vendido',
    'reabrir',
  ]);

  app.post('/api/admin/intelligence/listings/:id/action', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão inválida.' });

    const listingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(listingId)) {
      return res.status(400).json({ ok: false, error: 'ID de anúncio inválido.' });
    }

    const action = typeof req.body?.action === 'string' ? req.body.action.trim() : '';
    if (!ALLOWED_ACTIONS.has(action)) {
      return res.status(400).json({ ok: false, error: 'Ação administrativa inválida.' });
    }

    const motivo =
      typeof req.body?.motivo === 'string' ? sanitizeListingText(req.body.motivo, 500) : undefined;

    try {
      const result = await deps.onAdminModerationAction({
        listingId,
        action: action as Parameters<IntelligenceRoutesDeps['onAdminModerationAction']>[0]['action'],
        actor: auth,
        motivo,
      });
      if (!result.ok) {
        return res.status(result.status).json({ ok: false, error: result.error });
      }
      return res.json({ ok: true, action, listing: result.truck || null });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao aplicar ação.' });
    }
  });
}
