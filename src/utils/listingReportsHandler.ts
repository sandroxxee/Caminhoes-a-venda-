import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ListingReportItem,
  ListingReportReason,
  ListingReportStatus,
  TruckItem,
} from '../types';
import { isValidListingId, sanitizeListingText } from './listingsStore';

export const LISTING_REPORT_REASONS: ReadonlyArray<{
  id: ListingReportReason;
  label: string;
  highRisk?: boolean;
}> = [
  { id: 'anuncio_duplicado', label: 'Anúncio duplicado' },
  { id: 'suspeita_golpe', label: 'Suspeita de golpe / preço irreal', highRisk: true },
  { id: 'veiculo_vendido', label: 'Veículo já vendido', highRisk: true },
  { id: 'fotos_falsas', label: 'Fotos falsas ou de terceiros', highRisk: true },
  { id: 'informacoes_incorretas', label: 'Informações incorretas' },
  { id: 'contato_invalido', label: 'Contato inválido' },
  { id: 'outros', label: 'Outros motivos' },
] as const;

const ALLOWED_REASONS = new Set<ListingReportReason>(LISTING_REPORT_REASONS.map((r) => r.id));
const ALLOWED_STATUSES = new Set<ListingReportStatus>(['aberta', 'em_analise', 'resolvida', 'descartada']);

export const AUTO_PAUSE_DISTINCT_REPORTS_THRESHOLD = 3;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REPORTS = 10;
const MAX_STORED_REPORTS = 1000;

export interface ListingReportsStoreData {
  reports: ListingReportItem[];
  updatedAt: string;
}

export class ListingReportsStore {
  private readonly filePath: string;
  private state: ListingReportsStoreData = { reports: [], updatedAt: '' };
  private loaded = false;

  constructor(private readonly dataDir: string) {
    this.filePath = path.resolve(dataDir, 'listing-reports.json');
  }

  async ensureLoaded(): Promise<ListingReportsStoreData> {
    if (this.loaded) return this.state;
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ListingReportsStoreData>;
      this.state = {
        reports: Array.isArray(parsed?.reports) ? parsed.reports.slice(0, MAX_STORED_REPORTS) : [],
        updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      this.state = { reports: [], updatedAt: '' };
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

  async createReport(input: {
    listing_id: string;
    listing_titulo: string;
    listing_owner_id?: string;
    motivo: ListingReportReason;
    observacao?: string;
    reporter_hash: string;
    reporter_user_id?: string;
  }): Promise<
    | { ok: true; report: ListingReportItem; distinctOpenCount: number; autoPauseTriggered: boolean }
    | { ok: false; code: 'DUPLICATE_REPORT'; error: string }
  > {
    await this.ensureLoaded();
    const alreadyReported = this.state.reports.some(
      (r) =>
        r.listing_id === input.listing_id &&
        r.reporter_hash === input.reporter_hash &&
        r.status !== 'descartada'
    );
    if (alreadyReported) {
      return {
        ok: false,
        code: 'DUPLICATE_REPORT',
        error: 'Você já registrou uma denúncia para este anúncio. Nossa equipe irá analisá-la.',
      };
    }

    const report: ListingReportItem = {
      id: `rep-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      listing_id: input.listing_id,
      listing_titulo: sanitizeListingText(input.listing_titulo, 160) || input.listing_id,
      ...(input.listing_owner_id ? { listing_owner_id: input.listing_owner_id } : {}),
      motivo: input.motivo,
      ...(input.observacao ? { observacao: sanitizeListingText(input.observacao, 500) } : {}),
      reporter_hash: input.reporter_hash,
      ...(input.reporter_user_id ? { reporter_user_id: input.reporter_user_id } : {}),
      status: 'aberta',
      created_at: new Date().toISOString(),
    };

    this.state.reports.unshift(report);
    if (this.state.reports.length > MAX_STORED_REPORTS) {
      this.state.reports = this.state.reports.slice(0, MAX_STORED_REPORTS);
    }
    await this.save();

    const distinctReporters = new Set(
      this.state.reports
        .filter((r) => r.listing_id === input.listing_id && (r.status === 'aberta' || r.status === 'em_analise'))
        .map((r) => r.reporter_hash)
    );
    const distinctOpenCount = distinctReporters.size;
    return {
      ok: true,
      report,
      distinctOpenCount,
      autoPauseTriggered: distinctOpenCount >= AUTO_PAUSE_DISTINCT_REPORTS_THRESHOLD,
    };
  }

  async listReports(filter?: { status?: string; listingId?: string }): Promise<ListingReportItem[]> {
    await this.ensureLoaded();
    return this.state.reports.filter((r) => {
      if (filter?.status && filter.status !== 'todas' && r.status !== filter.status) return false;
      if (filter?.listingId && r.listing_id !== filter.listingId) return false;
      return true;
    });
  }

  async updateReportStatus(
    reportId: string,
    patch: { status: ListingReportStatus; admin_nota?: string; resolved_by: string }
  ): Promise<ListingReportItem | null> {
    await this.ensureLoaded();
    const target = this.state.reports.find((r) => r.id === reportId);
    if (!target) return null;
    target.status = patch.status;
    if (patch.admin_nota !== undefined) {
      target.admin_nota = sanitizeListingText(patch.admin_nota, 300) || undefined;
    }
    if (patch.status === 'resolvida' || patch.status === 'descartada') {
      target.resolved_by = patch.resolved_by;
      target.resolved_at = new Date().toISOString();
    }
    await this.save();
    return target;
  }

  async resolveAllForListing(listingId: string, resolvedBy: string, nota?: string): Promise<number> {
    await this.ensureLoaded();
    let count = 0;
    const nowIso = new Date().toISOString();
    for (const r of this.state.reports) {
      if (r.listing_id === listingId && (r.status === 'aberta' || r.status === 'em_analise')) {
        r.status = 'resolvida';
        r.resolved_by = resolvedBy;
        r.resolved_at = nowIso;
        if (nota) r.admin_nota = sanitizeListingText(nota, 300);
        count++;
      }
    }
    if (count > 0) await this.save();
    return count;
  }
}

export interface ListingReportsRoutesDeps {
  store: ListingReportsStore;
  sessionSalt: string;
  requireAdmin: express.RequestHandler;
  verifyAuth: (req: express.Request) => { uid: string; role: string; email?: string } | null;
  getCatalog: () => Promise<TruckItem[]>;
  onAutoPauseListing: (listingId: string, distinctReportsCount: number, latestReason: ListingReportReason) => Promise<void>;
  onAdminListingAction?: (
    listingId: string,
    action: 'pausar' | 'reprovar' | 'reativar',
    actor: { uid: string; email?: string; role: string },
    motivo?: string
  ) => Promise<void>;
  appendAuditLog: (entry: {
    actor_id: string;
    actor_email: string;
    actor_role: string;
    acao: string;
    recurso: string;
    detalhes: string;
  }) => Promise<unknown>;
}

export function registerListingReportsRoutes(
  app: express.Express,
  deps: ListingReportsRoutesDeps
): void {
  const rateBuckets = new Map<string, number[]>();

  function buildReporterHash(req: express.Request, auth: { uid: string } | null): string {
    const rawKey = auth?.uid
      ? `uid:${auth.uid}`
      : `ip:${String(req.ip || req.socket?.remoteAddress || 'unknown')}|ua:${String(req.headers['user-agent'] || '').slice(0, 80)}`;
    return crypto
      .createHash('sha256')
      .update(`${deps.sessionSalt}::report::${rawKey}`)
      .digest('hex')
      .slice(0, 24);
  }

  function checkRateLimit(reporterHash: string): boolean {
    const now = Date.now();
    const list = (rateBuckets.get(reporterHash) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
    if (list.length >= RATE_LIMIT_MAX_REPORTS) {
      rateBuckets.set(reporterHash, list);
      return false;
    }
    list.push(now);
    rateBuckets.set(reporterHash, list);
    return true;
  }

  // Public/authenticated report submission
  app.post('/api/listings/:id/report', async (req, res) => {
    const listingId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(listingId)) {
      return res.status(400).json({ ok: false, error: 'Identificador do anúncio inválido.' });
    }

    const motivo = typeof req.body?.motivo === 'string' ? req.body.motivo.trim() : '';
    if (!ALLOWED_REASONS.has(motivo as ListingReportReason)) {
      return res.status(400).json({ ok: false, error: 'Selecione um motivo válido para a denúncia.' });
    }

    const observacao =
      typeof req.body?.observacao === 'string' ? sanitizeListingText(req.body.observacao, 500) : '';

    const auth = deps.verifyAuth(req);
    const reporterHash = buildReporterHash(req, auth);
    if (!checkRateLimit(reporterHash)) {
      return res.status(429).json({
        ok: false,
        error: 'Muitas denúncias enviadas em pouco tempo. Aguarde alguns minutos e tente novamente.',
      });
    }

    try {
      const catalog = await deps.getCatalog();
      const target = catalog.find((item) => item.id === listingId);
      if (!target) {
        return res.status(404).json({ ok: false, error: 'Anúncio não encontrado.' });
      }
      if (auth && target.user_id && auth.uid === target.user_id && auth.role !== 'admin') {
        return res.status(400).json({ ok: false, error: 'Você não pode denunciar seu próprio anúncio.' });
      }

      const created = await deps.store.createReport({
        listing_id: target.id,
        listing_titulo: target.titulo,
        listing_owner_id: target.user_id,
        motivo: motivo as ListingReportReason,
        observacao: observacao || undefined,
        reporter_hash: reporterHash,
        reporter_user_id: auth?.uid,
      });

      if (!created.ok) {
        return res.status(409).json({ ok: false, code: created.code, error: created.error });
      }

      if (created.autoPauseTriggered) {
        await deps.onAutoPauseListing(target.id, created.distinctOpenCount, motivo as ListingReportReason);
        await deps.appendAuditLog({
          actor_id: 'sistema-moderacao',
          actor_email: 'sistema@caminhoesavenda',
          actor_role: 'admin',
          acao: 'PAUSA_AUTOMATICA_DENUNCIAS',
          recurso: `listing:${target.id}`,
          detalhes: `Anúncio "${target.titulo}" pausado automaticamente após ${created.distinctOpenCount} denúncias distintas.`,
        });
      }

      return res.status(201).json({
        ok: true,
        reportId: created.report.id,
        autoPaused: created.autoPauseTriggered,
        message: 'Denúncia registrada com sucesso. Nossa equipe de moderação irá analisar o anúncio.',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Erro ao registrar denúncia.',
      });
    }
  });

  // Admin: list all reports + counts grouped by listing
  app.get('/api/admin/reports', deps.requireAdmin, async (req, res) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'todas';
      const reports = await deps.store.listReports({ status });
      const allReports = await deps.store.listReports();
      const openByListing: Record<string, number> = {};
      for (const r of allReports) {
        if (r.status === 'aberta' || r.status === 'em_analise') {
          openByListing[r.listing_id] = (openByListing[r.listing_id] || 0) + 1;
        }
      }
      return res.json({
        ok: true,
        reports,
        openCount: allReports.filter((r) => r.status === 'aberta' || r.status === 'em_analise').length,
        openByListing,
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao carregar denúncias.' });
    }
  });

  // Admin: update report status & optional listing moderation action
  app.patch('/api/admin/reports/:id', deps.requireAdmin, async (req, res) => {
    const auth = deps.verifyAuth(req);
    if (!auth) return res.status(401).json({ ok: false, error: 'Sessão inválida.' });

    const reportId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidListingId(reportId)) {
      return res.status(400).json({ ok: false, error: 'Identificador da denúncia inválido.' });
    }

    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    if (!ALLOWED_STATUSES.has(status as ListingReportStatus)) {
      return res.status(400).json({ ok: false, error: 'Status inválido para a denúncia.' });
    }

    const adminNota =
      typeof req.body?.admin_nota === 'string' ? sanitizeListingText(req.body.admin_nota, 300) : undefined;
    const listingAction =
      req.body?.listing_action === 'pausar' ||
      req.body?.listing_action === 'reprovar' ||
      req.body?.listing_action === 'reativar'
        ? (req.body.listing_action as 'pausar' | 'reprovar' | 'reativar')
        : undefined;

    try {
      const updated = await deps.store.updateReportStatus(reportId, {
        status: status as ListingReportStatus,
        admin_nota: adminNota,
        resolved_by: auth.uid,
      });
      if (!updated) {
        return res.status(404).json({ ok: false, error: 'Denúncia não encontrada.' });
      }

      if (listingAction && deps.onAdminListingAction) {
        await deps.onAdminListingAction(updated.listing_id, listingAction, auth, adminNota);
        if (listingAction === 'pausar' || listingAction === 'reprovar') {
          await deps.store.resolveAllForListing(
            updated.listing_id,
            auth.uid,
            adminNota || `Ação aplicada ao anúncio: ${listingAction}`
          );
        }
      }

      await deps.appendAuditLog({
        actor_id: auth.uid,
        actor_email: auth.email || '',
        actor_role: auth.role,
        acao: 'MODERACAO_DENUNCIA',
        recurso: `report:${updated.id}`,
        detalhes: `Denúncia no anúncio ${updated.listing_id} marcada como "${updated.status}"${listingAction ? ` (ação no anúncio: ${listingAction})` : ''}.`,
      });

      return res.json({ ok: true, report: updated });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Erro ao atualizar denúncia.' });
    }
  });
}
