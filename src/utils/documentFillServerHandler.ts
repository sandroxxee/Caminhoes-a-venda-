import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { TruckItem, UserRole } from '../types';
import { findTruckBySlugOrId } from './smartShare';
import { canActorCreateInspectionForTruck } from './commercialInspection';
import {
  buildVehicleSnapshotFromTruck,
  canActorManageDocumentFillRequest,
  DOCUMENT_FILL_TYPE_LABELS,
  isDocumentFillExpired,
  isValidDocumentFillType,
  isValidFillToken,
  sanitizeFillText,
  validateSubmittedDocumentFillData,
  type DocumentFillRequest,
  type PublicDocumentFillView,
} from './documentFillRequest';

const MAX_DOCUMENT_FILL_REQUESTS = 1500;

export interface DocumentFillVerifiedSession {
  uid: string;
  role: UserRole;
}

export interface RegisterDocumentFillRoutesDeps {
  dataDir: string;
  requireBroadcastUser: express.RequestHandler;
  verifySessionToken: (authHeader?: string) => DocumentFillVerifiedSession | null;
  getCatalog: () => Promise<TruckItem[]>;
}

interface DocumentFillStorePayload {
  version: 1;
  requests: DocumentFillRequest[];
}

function toPublicView(req: DocumentFillRequest): PublicDocumentFillView {
  const effectiveStatus = isDocumentFillExpired(req) ? 'expirado' : req.status;
  return {
    token: req.token,
    documentType: req.documentType,
    documentLabel: DOCUMENT_FILL_TYPE_LABELS[req.documentType],
    status: effectiveStatus,
    vehicleSnapshot: req.vehicleSnapshot,
    sellerDisplay: req.sellerDisplay,
    recipientName: req.recipientName,
    requestNote: req.requestNote,
    askVehicleDocs: req.askVehicleDocs,
    expiresAtIso: req.expiresAtIso,
    submittedAtIso: req.submittedAtIso,
  };
}

export function registerDocumentFillRoutes(
  app: express.Express,
  deps: RegisterDocumentFillRoutesDeps
): void {
  const resolvedDataDir = path.resolve(deps.dataDir);
  const storeFilePath = path.resolve(resolvedDataDir, 'document-fill-requests.json');
  const isStorePathSafe =
    storeFilePath.startsWith(resolvedDataDir + path.sep) &&
    path.dirname(storeFilePath) === resolvedDataDir;

  let writeQueue: Promise<void> = Promise.resolve();

  async function readRequestsStore(): Promise<DocumentFillRequest[]> {
    if (!isStorePathSafe) return [];
    try {
      const raw = await fs.readFile(storeFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DocumentFillStorePayload>;
      if (Array.isArray(parsed.requests)) {
        return parsed.requests.filter(
          (item): item is DocumentFillRequest =>
            Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.token === 'string')
        );
      }
    } catch {
      // Store not created yet
    }
    return [];
  }

  async function writeRequestsStore(requests: DocumentFillRequest[]): Promise<void> {
    if (!isStorePathSafe) {
      throw new Error('Caminho de armazenamento de solicitações inválido.');
    }
    const bounded = requests.slice(0, MAX_DOCUMENT_FILL_REQUESTS);
    const payload: DocumentFillStorePayload = { version: 1, requests: bounded };

    const run = async () => {
      await fs.mkdir(resolvedDataDir, { recursive: true });
      const tmpFile = path.resolve(
        resolvedDataDir,
        `document-fill-requests.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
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

  // 1. Authenticated list of WhatsApp document fill requests scoped to actor/admin
  app.get('/api/document-requests', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const all = await readRequestsStore();
      const now = Date.now();
      let scoped = all
        .filter((item) => canActorManageDocumentFillRequest(item, { id: auth.uid, role: auth.role }))
        .map((item) =>
          isDocumentFillExpired(item, now) && item.status === 'aguardando'
            ? { ...item, status: 'expirado' as const }
            : item
        );

      const anuncioId = typeof req.query.anuncioId === 'string' ? req.query.anuncioId.trim() : '';
      if (anuncioId) {
        scoped = scoped.filter((r) => r.anuncioId === anuncioId);
      }

      const docType = typeof req.query.documentType === 'string' ? req.query.documentType.trim() : '';
      if (docType && isValidDocumentFillType(docType)) {
        scoped = scoped.filter((r) => r.documentType === docType);
      }

      scoped.sort((a, b) => {
        const aTime = Date.parse(a.submittedAtIso || a.createdAtIso);
        const bTime = Date.parse(b.submittedAtIso || b.createdAtIso);
        return bTime - aTime;
      });

      return res.json({ requests: scoped, storageMode: 'local_file' });
    } catch (err) {
      console.error('Erro ao listar solicitações de formulário via WhatsApp:', err);
      return res.status(500).json({ error: 'Não foi possível carregar as solicitações.' });
    }
  });

  // 2. Authenticated create new tokenized fill request linked to a catalog listing
  app.post('/api/document-requests', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      anuncioId?: unknown;
      documentType?: unknown;
      recipientName?: unknown;
      recipientWhatsapp?: unknown;
      requestNote?: unknown;
      askVehicleDocs?: unknown;
      expiresInDays?: unknown;
      sellerName?: unknown;
      sellerEmpresa?: unknown;
      sellerWhatsapp?: unknown;
    };

    const rawAnuncioId = typeof body.anuncioId === 'string' ? body.anuncioId.trim() : '';
    if (!rawAnuncioId) {
      return res.status(400).json({ error: 'Selecione um anúncio para gerar o link de preenchimento.' });
    }

    if (!isValidDocumentFillType(body.documentType)) {
      return res.status(400).json({ error: 'Tipo de documento inválido.' });
    }

    try {
      const catalog = await deps.getCatalog();
      const targetTruck = findTruckBySlugOrId(catalog, rawAnuncioId);
      if (!targetTruck) {
        return res.status(404).json({ error: 'Anúncio selecionado não foi encontrado no catálogo.' });
      }

      if (!canActorCreateInspectionForTruck(targetTruck, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Você só pode gerar formulários para anúncios da sua conta ou revenda.',
        });
      }

      const now = new Date();
      const rawDays = Number(body.expiresInDays);
      const days = Number.isFinite(rawDays) ? Math.min(30, Math.max(1, Math.round(rawDays))) : 7;
      const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

      const newRequest: DocumentFillRequest = {
        id: `docreq-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        token: crypto.randomBytes(24).toString('base64url'),
        documentType: body.documentType,
        anuncioId: targetTruck.id,
        ownerUserId: targetTruck.user_id || auth.uid,
        ownerRevendaId: targetTruck.revenda_id || (auth.role === 'revenda' ? auth.uid : null),
        status: 'aguardando',
        vehicleSnapshot: buildVehicleSnapshotFromTruck(targetTruck),
        sellerDisplay: {
          nome: sanitizeFillText(body.sellerName, 120) || 'Equipe Caminhões à Venda',
          empresa: sanitizeFillText(body.sellerEmpresa, 120) || undefined,
          whatsapp: sanitizeFillText(body.sellerWhatsapp, 32) || targetTruck.whatsapp || undefined,
          cidadeEstado: [targetTruck.cidade, targetTruck.estado].filter(Boolean).join(' - ') || undefined,
        },
        recipientName: sanitizeFillText(body.recipientName, 120),
        recipientWhatsapp: sanitizeFillText(body.recipientWhatsapp, 32),
        requestNote: sanitizeFillText(body.requestNote, 360),
        askVehicleDocs: body.askVehicleDocs !== false,
        submittedData: null,
        createdAtIso: now.toISOString(),
        expiresAtIso: expiresAt.toISOString(),
      };

      const existing = await readRequestsStore();
      await writeRequestsStore([newRequest, ...existing]);

      return res.status(201).json({
        ok: true,
        request: newRequest,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao criar solicitação de formulário via WhatsApp:', err);
      return res.status(500).json({ error: 'Não foi possível gerar o link de preenchimento agora.' });
    }
  });

  // 3. Authenticated mark request as finalized after final PDF generation
  app.post('/api/document-requests/:id/finalize', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const all = await readRequestsStore();
      const idx = all.findIndex((item) => item.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Solicitação não encontrada.' });
      }
      const target = all[idx];
      if (!canActorManageDocumentFillRequest(target, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({ error: 'Acesso negado para finalizar esta solicitação.' });
      }

      const updated: DocumentFillRequest = {
        ...target,
        status: 'finalizado',
        finalizedAtIso: new Date().toISOString(),
      };
      const next = [...all];
      next[idx] = updated;
      await writeRequestsStore(next);

      return res.json({ ok: true, request: updated });
    } catch (err) {
      console.error('Erro ao finalizar solicitação de documento:', err);
      return res.status(500).json({ error: 'Não foi possível atualizar o status da solicitação.' });
    }
  });

  // 4. Authenticated delete / revoke request (LGPD cleanup)
  app.delete('/api/document-requests/:id', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const all = await readRequestsStore();
      const target = all.find((item) => item.id === req.params.id);
      if (!target) {
        return res.status(404).json({ error: 'Solicitação não encontrada.' });
      }
      if (!canActorManageDocumentFillRequest(target, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({ error: 'Acesso negado para excluir esta solicitação.' });
      }

      await writeRequestsStore(all.filter((item) => item.id !== req.params.id));
      return res.json({ ok: true, deletedId: req.params.id });
    } catch (err) {
      console.error('Erro ao excluir solicitação de documento:', err);
      return res.status(500).json({ error: 'Erro ao excluir solicitação.' });
    }
  });

  // 5. Public GET by high-entropy token (never exposes internal user IDs or previously submitted PII)
  app.get('/api/document-requests/public/:token', async (req, res) => {
    const rawToken = req.params.token;
    if (!isValidFillToken(rawToken)) {
      return res.status(404).json({ error: 'Link de preenchimento inválido ou inexistente.' });
    }

    try {
      const all = await readRequestsStore();
      const target = all.find((item) => item.token === rawToken);
      if (!target) {
        return res.status(404).json({ error: 'Link de preenchimento não encontrado ou revogado.' });
      }

      return res.json({ ok: true, form: toPublicView(target) });
    } catch (err) {
      console.error('Erro ao carregar formulário público de documento:', err);
      return res.status(500).json({ error: 'Não foi possível abrir o formulário no momento.' });
    }
  });

  // 6. Public POST client fill-in submission by token
  app.post('/api/document-requests/public/:token', async (req, res) => {
    const rawToken = req.params.token;
    if (!isValidFillToken(rawToken)) {
      return res.status(404).json({ error: 'Link de preenchimento inválido.' });
    }

    try {
      const all = await readRequestsStore();
      const idx = all.findIndex((item) => item.token === rawToken);
      if (idx === -1) {
        return res.status(404).json({ error: 'Link de preenchimento não encontrado ou revogado.' });
      }

      const target = all[idx];
      if (isDocumentFillExpired(target)) {
        return res.status(410).json({
          error: 'Este link de preenchimento expirou. Solicite um novo link ao vendedor pelo WhatsApp.',
        });
      }

      if (target.status === 'preenchido' || target.status === 'finalizado') {
        return res.status(409).json({
          error: 'Os dados deste formulário já foram enviados. Caso precise corrigir algo, peça um novo link ao vendedor.',
        });
      }

      const validation = validateSubmittedDocumentFillData(req.body, target.documentType);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }

      const submittedAtIso = new Date().toISOString();
      const updated: DocumentFillRequest = {
        ...target,
        status: 'preenchido',
        submittedData: validation.data,
        submittedAtIso,
      };

      const next = [...all];
      next[idx] = updated;
      await writeRequestsStore(next);

      return res.json({
        ok: true,
        form: toPublicView(updated),
        submittedAtIso,
      });
    } catch (err) {
      console.error('Erro ao salvar dados enviados pelo cliente no formulário público:', err);
      return res.status(500).json({ error: 'Erro interno ao registrar seus dados. Tente novamente.' });
    }
  });
}
