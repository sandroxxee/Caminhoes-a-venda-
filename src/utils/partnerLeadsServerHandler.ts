import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { TruckItem, UserRole } from '../types';
import { SlidingWindowRateLimiter } from './authRateLimit';
import { findTruckBySlugOrId } from './smartShare';
import {
  buildPartnerLeadProtocol,
  canActorManagePartnerLead,
  filterPartnerLeadsForActor,
  PARTNER_LGPD_CONSENT_TEXT,
  summarizePartnerLeads,
  VALID_PARTNER_LEAD_STATUSES,
  VALID_PARTNER_SERVICE_TYPES,
  validatePartnerLeadCreateInput,
  validatePartnerLeadUpdateInput,
  type PartnerLeadRecord,
  type PartnerLeadServiceType,
  type PartnerLeadStatus,
} from './partnerLeads';

const MAX_PARTNER_LEADS = 2000;
const PARTNER_LEAD_WINDOW_MS = 15 * 60 * 1000;
const PARTNER_LEAD_MAX_PER_IP = 12;

export interface VerifiedSessionInfo {
  uid: string;
  role: UserRole;
}

export interface RegisterPartnerLeadRoutesDeps {
  dataDir: string;
  requireBroadcastUser: express.RequestHandler;
  verifySessionToken: (authHeader?: string) => VerifiedSessionInfo | null;
  getCatalog: () => Promise<TruckItem[]>;
}

interface PartnerLeadsStorePayload {
  version: 1;
  leads: PartnerLeadRecord[];
}

export function registerPartnerLeadRoutes(
  app: express.Express,
  deps: RegisterPartnerLeadRoutesDeps
): void {
  const resolvedDataDir = path.resolve(deps.dataDir);
  const storeFilePath = path.resolve(resolvedDataDir, 'partner-leads.json');
  const isStorePathSafe =
    storeFilePath.startsWith(resolvedDataDir + path.sep) &&
    path.dirname(storeFilePath) === resolvedDataDir;

  const submitRateLimiter = new SlidingWindowRateLimiter(
    PARTNER_LEAD_MAX_PER_IP,
    PARTNER_LEAD_WINDOW_MS
  );

  let writeQueue: Promise<void> = Promise.resolve();

  async function readLeadsStore(): Promise<PartnerLeadRecord[]> {
    if (!isStorePathSafe) return [];
    try {
      const raw = await fs.readFile(storeFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PartnerLeadsStorePayload>;
      if (Array.isArray(parsed.leads)) {
        return parsed.leads.filter(
          (item): item is PartnerLeadRecord =>
            Boolean(item && typeof item === 'object' && typeof item.id === 'string')
        );
      }
    } catch {
      // Store not created yet
    }
    return [];
  }

  async function writeLeadsStore(leads: PartnerLeadRecord[]): Promise<void> {
    if (!isStorePathSafe) {
      throw new Error('Caminho de armazenamento de leads inválido.');
    }
    const bounded = leads.slice(0, MAX_PARTNER_LEADS);
    const payload: PartnerLeadsStorePayload = { version: 1, leads: bounded };

    const run = async () => {
      await fs.mkdir(resolvedDataDir, { recursive: true });
      const tmpFile = path.resolve(
        resolvedDataDir,
        `partner-leads.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
      );
      if (!tmpFile.startsWith(resolvedDataDir + path.sep)) {
        throw new Error('Caminho temporário inválido.');
      }
      await fs.writeFile(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
      await fs.rename(tmpFile, storeFilePath);
    };

    const next = writeQueue.then(run, run);
    writeQueue = next.catch(() => {});
    await next;
  }

  // Public lead capture with mandatory LGPD consent, rate limit, and server-side catalog lookup
  app.post('/api/partner-leads', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rateKey = `partner-lead:${clientIp}`;
    const check = submitRateLimiter.check(rateKey);
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSeconds));
      return res.status(429).json({
        error:
          'Muitas solicitações de cotação em pouco tempo. Aguarde alguns minutos e tente novamente.',
      });
    }

    const validation = validatePartnerLeadCreateInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    // Reserve rate limit slot prior to async catalog/file I/O
    submitRateLimiter.record(rateKey);

    try {
      const catalog = await deps.getCatalog();
      const targetTruck = findTruckBySlugOrId(catalog, validation.data.truckId);

      if (!targetTruck) {
        return res.status(404).json({
          error: 'Anúncio não encontrado no catálogo para registrar a solicitação.',
        });
      }

      const now = new Date().toISOString();
      const id = `plead-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const protocolo = buildPartnerLeadProtocol(validation.data.serviceType, id);

      const record: PartnerLeadRecord = {
        id,
        protocolo,
        serviceType: validation.data.serviceType,
        status: 'novo',
        truckId: targetTruck.id,
        truckTitle: targetTruck.titulo,
        truckPrice: Number(targetTruck.preco) || 0,
        truckCityUf: [targetTruck.cidade, targetTruck.estado].filter(Boolean).join(' / '),
        truckOwnerId: targetTruck.user_id || null,
        revendaId: targetTruck.revenda_id || targetTruck.user_id || null,
        buyerName: validation.data.buyerName,
        buyerPhone: validation.data.buyerPhone,
        buyerCityUf: validation.data.buyerCityUf,
        buyerNotes: validation.data.buyerNotes,
        details: validation.data.details,
        lgpdConsent: true,
        lgpdConsentAt: now,
        lgpdConsentText: PARTNER_LGPD_CONSENT_TEXT,
        operatorNotes: '',
        createdAt: now,
        updatedAt: now,
        updatedByUserId: null,
      };

      const existing = await readLeadsStore();
      await writeLeadsStore([record, ...existing]);

      return res.status(201).json({
        ok: true,
        id: record.id,
        protocolo: record.protocolo,
        serviceType: record.serviceType,
        lgpdConsentAt: record.lgpdConsentAt,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao registrar lead de parceiro:', err);
      return res.status(500).json({
        error: 'Não foi possível registrar sua solicitação agora. Tente novamente em instantes.',
      });
    }
  });

  // Protected listing scoped to seller/dealer ownership (or full view for admin)
  app.get('/api/partner-leads', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const allLeads = await readLeadsStore();
      const scoped = filterPartnerLeadsForActor(allLeads, { id: auth.uid, role: auth.role });
      const summary = summarizePartnerLeads(scoped);

      const serviceParam =
        typeof req.query.serviceType === 'string' ? req.query.serviceType : undefined;
      const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;

      let filtered = scoped;
      if (
        serviceParam &&
        VALID_PARTNER_SERVICE_TYPES.includes(serviceParam as PartnerLeadServiceType)
      ) {
        filtered = filtered.filter((lead) => lead.serviceType === serviceParam);
      }
      if (statusParam && VALID_PARTNER_LEAD_STATUSES.includes(statusParam as PartnerLeadStatus)) {
        filtered = filtered.filter((lead) => lead.status === statusParam);
      }

      return res.json({
        leads: filtered,
        summary,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao listar leads de parceiros:', err);
      return res.status(500).json({ error: 'Erro ao carregar a fila de leads de parceiros.' });
    }
  });

  // Protected lead stage / notes update with ownership validation
  app.patch('/api/partner-leads/:id', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    const validation = validatePartnerLeadUpdateInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }

    try {
      const allLeads = await readLeadsStore();
      const idx = allLeads.findIndex((item) => item.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Lead não encontrado.' });
      }

      const target = allLeads[idx];
      if (!canActorManagePartnerLead(target, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Você não tem permissão para gerenciar leads de outro anunciante.',
        });
      }

      const updated: PartnerLeadRecord = {
        ...target,
        status: validation.data.status ?? target.status,
        operatorNotes:
          validation.data.operatorNotes !== undefined
            ? validation.data.operatorNotes
            : target.operatorNotes,
        updatedAt: new Date().toISOString(),
        updatedByUserId: auth.uid,
      };

      const nextLeads = [...allLeads];
      nextLeads[idx] = updated;
      await writeLeadsStore(nextLeads);

      return res.json({
        ok: true,
        lead: updated,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao atualizar lead de parceiro:', err);
      return res.status(500).json({ error: 'Erro ao salvar atualização do lead.' });
    }
  });
}
