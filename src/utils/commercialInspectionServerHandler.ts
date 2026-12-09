import type express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { TruckItem, UserRole } from '../types';
import { findTruckBySlugOrId } from './smartShare';
import {
  buildInspectionDocumentCode,
  buildInspectionPdfFilename,
  canActorAccessInspectionReport,
  canActorCreateInspectionForTruck,
  computeInspectionMetrics,
  detectMissingInspectionFields,
  filterInspectionReportsForActor,
  isAllowedInspectionPhotoUrl,
  sanitizeInspectionText,
  validateInspectionReportForEmission,
  type CommercialInspectionReport,
  type InspectionAiChecklistUpdate,
  type InspectionAiReviewPacket,
  type InspectionAiSuggestion,
  type InspectionAuditEntry,
  type InspectionPhotoAiObservation,
  type InspectionVersionSnapshot,
} from './commercialInspection';

const MAX_INSPECTION_REPORTS = 1500;
const INSPECTION_AI_MODEL = 'gemini-4-hydrogen';

export interface InspectionVerifiedSession {
  uid: string;
  role: UserRole;
}

export interface RegisterCommercialInspectionRoutesDeps {
  dataDir: string;
  requireBroadcastUser: express.RequestHandler;
  verifySessionToken: (authHeader?: string) => InspectionVerifiedSession | null;
  getCatalog: () => Promise<TruckItem[]>;
  getAiClient: () => GoogleGenAI | null;
}

interface InspectionStorePayload {
  version: 1;
  reports: CommercialInspectionReport[];
}

const VALID_PROVENANCE = new Set([
  'importado_anuncio',
  'manual',
  'sugerido_ia',
  'confirmado_responsavel',
]);
const VALID_CONDITION = new Set(['bom', 'regular', 'ruim', 'nao_verificado', 'nao_aplicavel']);
const VALID_DOC_STATUS = new Set([
  'apresentado',
  'conferido_visualmente',
  'consultado_fonte_externa',
  'nao_consultado',
  'nao_aplicavel',
]);
const VALID_AXLE_CONFIG = new Set(['4x2', '6x2', '6x4', '8x2', '8x4', 'outros']);
const VALID_TIRE_COND = new Set(['bom', 'regular', 'ruim', 'nao_verificado']);
const VALID_TIRE_ORIGIN = new Set(['novo', 'usado', 'recapado', 'nao_informado']);
const VALID_IMPLEMENT_CAT = new Set([
  'nenhum',
  'basculante',
  'graneleira',
  'sider',
  'bau',
  'tanque',
  'prancha',
  'plataforma',
  'outros',
]);
const VALID_PHOTO_CAT = new Set([
  'frente',
  'traseira',
  'lateral_esquerda',
  'lateral_direita',
  'cabine',
  'painel',
  'motor',
  'chassi',
  'pneus',
  'implemento',
  'mecanica',
]);
const VALID_AI_DECISION = new Set(['pendente', 'aceita', 'editada', 'rejeitada']);
const VALID_AI_SECTION = new Set<InspectionAiSuggestion['targetSection']>([
  'mecanica',
  'cabine',
  'implemento',
  'resumo',
  'conclusao',
  'pontos_positivos',
  'problemas',
  'reparos',
  'observacoes_gerais',
]);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeAiReviewPacket(
  raw: unknown
): InspectionAiReviewPacket | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<InspectionAiReviewPacket>;
  const suggestions: InspectionAiSuggestion[] = Array.isArray(obj.suggestions)
    ? obj.suggestions
        .filter((s): s is InspectionAiSuggestion => Boolean(s && typeof s === 'object'))
        .slice(0, 20)
        .map((s, idx) => ({
          id: sanitizeInspectionText(s.id, 60) || `aisug-${idx + 1}`,
          targetSection: VALID_AI_SECTION.has(s.targetSection)
            ? s.targetSection
            : 'observacoes_gerais',
          targetItemId: s.targetItemId ? sanitizeInspectionText(s.targetItemId, 60) : undefined,
          label: sanitizeInspectionText(s.label, 120) || 'Sugestão de redação',
          originalText: sanitizeInspectionText(s.originalText, 800),
          suggestedText: sanitizeInspectionText(s.suggestedText, 1200),
          rationale: s.rationale ? sanitizeInspectionText(s.rationale, 300) : undefined,
          decision: VALID_AI_DECISION.has(s.decision) ? s.decision : 'pendente',
          editedText: s.editedText !== undefined ? sanitizeInspectionText(s.editedText, 1200) : undefined,
          decidedAtIso: s.decidedAtIso ? sanitizeInspectionText(s.decidedAtIso, 40) : undefined,
        }))
    : [];

  return {
    generatedAtIso: sanitizeInspectionText(obj.generatedAtIso, 40) || new Date().toISOString(),
    model: sanitizeInspectionText(obj.model, 60) || INSPECTION_AI_MODEL,
    analyzedPhotoCount:
      typeof obj.analyzedPhotoCount === 'number' && Number.isFinite(obj.analyzedPhotoCount)
        ? Math.max(0, Math.min(20, Math.round(obj.analyzedPhotoCount)))
        : undefined,
    missingFields: Array.isArray(obj.missingFields)
      ? obj.missingFields.map((s) => sanitizeInspectionText(s, 180)).filter(Boolean).slice(0, 15)
      : [],
    contradictions: Array.isArray(obj.contradictions)
      ? obj.contradictions.map((s) => sanitizeInspectionText(s, 300)).filter(Boolean).slice(0, 10)
      : [],
    followUpQuestions: Array.isArray(obj.followUpQuestions)
      ? obj.followUpQuestions.map((s) => sanitizeInspectionText(s, 240)).filter(Boolean).slice(0, 8)
      : [],
    summaryText: sanitizeInspectionText(obj.summaryText, 1600),
    pontosPositivosSugeridos: obj.pontosPositivosSugeridos
      ? sanitizeInspectionText(obj.pontosPositivosSugeridos, 1200)
      : undefined,
    pontosAtencaoSugeridos: obj.pontosAtencaoSugeridos
      ? sanitizeInspectionText(obj.pontosAtencaoSugeridos, 1200)
      : undefined,
    conclusaoSugerida: obj.conclusaoSugerida
      ? sanitizeInspectionText(obj.conclusaoSugerida, 1500)
      : undefined,
    photoObservations: Array.isArray(obj.photoObservations)
      ? obj.photoObservations
          .filter((po): po is InspectionPhotoAiObservation => Boolean(po && typeof po === 'object'))
          .slice(0, 10)
          .map((po) => ({
            photoId: sanitizeInspectionText(po.photoId, 60),
            categoria: po.categoria && VALID_PHOTO_CAT.has(po.categoria) ? po.categoria : undefined,
            visualNote: sanitizeInspectionText(po.visualNote, 320),
          }))
          .filter((po) => po.photoId && po.visualNote)
      : undefined,
    checklistUpdates: Array.isArray(obj.checklistUpdates)
      ? obj.checklistUpdates
          .filter((cu): cu is InspectionAiChecklistUpdate => Boolean(cu && typeof cu === 'object'))
          .slice(0, 20)
          .map((cu) => ({
            section: cu.section === 'mecanica' ? ('mecanica' as const) : ('cabine' as const),
            itemId: sanitizeInspectionText(cu.itemId, 60),
            label: sanitizeInspectionText(cu.label, 80),
            suggestedStatus: VALID_CONDITION.has(cu.suggestedStatus)
              ? cu.suggestedStatus
              : ('nao_verificado' as const),
            observation: sanitizeInspectionText(cu.observation, 320),
          }))
          .filter((cu) => cu.itemId && cu.observation)
      : undefined,
    suggestions,
  };
}

function sanitizeReportPayload(
  raw: Partial<CommercialInspectionReport>,
  existing: CommercialInspectionReport | null,
  actor: InspectionVerifiedSession,
  linkedTruck: TruckItem | null
): CommercialInspectionReport {
  const nowIso = new Date().toISOString();
  const baseId =
    existing?.id ||
    (typeof raw.id === 'string' && /^insp-[a-zA-Z0-9_-]{4,64}$/.test(raw.id)
      ? raw.id
      : `insp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`);

  const anuncioId = existing?.anuncioId || linkedTruck?.id || sanitizeInspectionText(raw.anuncioId, 120);
  const codigoDocumento =
    existing?.codigoDocumento ||
    (typeof raw.codigoDocumento === 'string' && /^LIC-[A-Z0-9-]{6,40}$/.test(raw.codigoDocumento)
      ? raw.codigoDocumento
      : buildInspectionDocumentCode(anuncioId));

  const ident = raw.identificacao || existing?.identificacao;
  const safeFieldOrigins: Record<string, CommercialInspectionReport['identificacao']['fieldOrigins'][string]> = {};
  if (ident?.fieldOrigins && typeof ident.fieldOrigins === 'object') {
    for (const [k, v] of Object.entries(ident.fieldOrigins).slice(0, 40)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      const cleanK = sanitizeInspectionText(k, 50);
      if (cleanK && typeof v === 'string' && VALID_PROVENANCE.has(v)) {
        safeFieldOrigins[cleanK] = v as CommercialInspectionReport['identificacao']['fieldOrigins'][string];
      }
    }
  }

  const safeIdent = {
    marca: sanitizeInspectionText(ident?.marca, 80),
    modelo: sanitizeInspectionText(ident?.modelo, 120),
    versao: sanitizeInspectionText(ident?.versao, 100),
    anoFabricacao: sanitizeInspectionText(ident?.anoFabricacao, 10),
    anoModelo: sanitizeInspectionText(ident?.anoModelo, 10),
    placa: sanitizeInspectionText(ident?.placa, 16).toUpperCase(),
    renavam: sanitizeInspectionText(ident?.renavam, 24),
    chassi: sanitizeInspectionText(ident?.chassi, 32).toUpperCase(),
    quilometragemIndicada: sanitizeInspectionText(ident?.quilometragemIndicada, 24),
    numeroMotor: sanitizeInspectionText(ident?.numeroMotor, 40).toUpperCase(),
    potencia: sanitizeInspectionText(ident?.potencia, 40),
    motor: sanitizeInspectionText(ident?.motor, 100),
    cambio: sanitizeInspectionText(ident?.cambio, 80),
    tracao: sanitizeInspectionText(ident?.tracao, 40),
    pbt: sanitizeInspectionText(ident?.pbt, 40),
    cmt: sanitizeInspectionText(ident?.cmt, 40),
    carroceria: sanitizeInspectionText(ident?.carroceria, 100),
    capacidade: sanitizeInspectionText(ident?.capacidade, 60),
    precoAnunciado:
      typeof ident?.precoAnunciado === 'number' && Number.isFinite(ident.precoAnunciado) && ident.precoAnunciado >= 0
        ? ident.precoAnunciado
        : null,
    proprietarioIdentificacao: sanitizeInspectionText(ident?.proprietarioIdentificacao, 140),
    revendaResponsavel: sanitizeInspectionText(ident?.revendaResponsavel, 140),
    revendaTelefone: sanitizeInspectionText(ident?.revendaTelefone, 40),
    dataInspecao: sanitizeInspectionText(ident?.dataInspecao, 20),
    localInspecao: sanitizeInspectionText(ident?.localInspecao, 120),
    responsavelPreenchimento: sanitizeInspectionText(ident?.responsavelPreenchimento, 120),
    fieldOrigins: safeFieldOrigins,
  };

  const safePhotos = Array.isArray(raw.fotografias)
    ? raw.fotografias
        .filter((p) => p && typeof p === 'object' && isAllowedInspectionPhotoUrl(p.url))
        .slice(0, 20)
        .map((p, idx) => ({
          id: sanitizeInspectionText(p.id, 60) || `photo-${idx + 1}`,
          url: String(p.url).trim(),
          categoria: VALID_PHOTO_CAT.has(p.categoria) ? p.categoria : ('frente' as const),
          legenda: sanitizeInspectionText(p.legenda, 140),
          origem: p.origem === 'anuncio' ? ('anuncio' as const) : ('complementar' as const),
          incluirNoLaudo: Boolean(p.incluirNoLaudo),
        }))
    : existing?.fotografias || [];

  const safeMechanical = Array.isArray(raw.inspecaoMecanica)
    ? raw.inspecaoMecanica.slice(0, 30).map((item, idx) => ({
        id: sanitizeInspectionText(item.id, 48) || `mech-${idx + 1}`,
        label: sanitizeInspectionText(item.label, 80),
        status: VALID_CONDITION.has(item.status) ? item.status : ('nao_verificado' as const),
        observacao: sanitizeInspectionText(item.observacao, 600),
        observacaoOriginal:
          item.observacaoOriginal !== undefined
            ? sanitizeInspectionText(item.observacaoOriginal, 600)
            : undefined,
        origin: VALID_PROVENANCE.has(item.origin) ? item.origin : ('manual' as const),
        photoIds: Array.isArray(item.photoIds)
          ? item.photoIds.map((pid) => sanitizeInspectionText(pid, 60)).filter(Boolean).slice(0, 6)
          : [],
      }))
    : existing?.inspecaoMecanica || [];

  const safeCabin = Array.isArray(raw.cabineEstrutura)
    ? raw.cabineEstrutura.slice(0, 30).map((item, idx) => ({
        id: sanitizeInspectionText(item.id, 48) || `cab-${idx + 1}`,
        label: sanitizeInspectionText(item.label, 80),
        status: VALID_CONDITION.has(item.status) ? item.status : ('nao_verificado' as const),
        observacao: sanitizeInspectionText(item.observacao, 600),
        observacaoOriginal:
          item.observacaoOriginal !== undefined
            ? sanitizeInspectionText(item.observacaoOriginal, 600)
            : undefined,
        origin: VALID_PROVENANCE.has(item.origin) ? item.origin : ('manual' as const),
        photoIds: Array.isArray(item.photoIds)
          ? item.photoIds.map((pid) => sanitizeInspectionText(pid, 60)).filter(Boolean).slice(0, 6)
          : [],
      }))
    : existing?.cabineEstrutura || [];

  const safeTires = raw.pneusEixos
    ? {
        configuracao: VALID_AXLE_CONFIG.has(raw.pneusEixos.configuracao)
          ? raw.pneusEixos.configuracao
          : ('6x2' as const),
        configuracaoCustom: sanitizeInspectionText(raw.pneusEixos.configuracaoCustom, 80),
        pneus: Array.isArray(raw.pneusEixos.pneus)
          ? raw.pneusEixos.pneus.slice(0, 24).map((tire, idx) => ({
              id: sanitizeInspectionText(tire.id, 48) || `tire-${idx + 1}`,
              posicao: sanitizeInspectionText(tire.posicao, 80),
              marca: sanitizeInspectionText(tire.marca, 60),
              medida: sanitizeInspectionText(tire.medida, 40),
              sulcoMm: sanitizeInspectionText(tire.sulcoMm, 16),
              condicao: VALID_TIRE_COND.has(tire.condicao)
                ? tire.condicao
                : ('nao_verificado' as const),
              tipoVida: VALID_TIRE_ORIGIN.has(tire.tipoVida)
                ? tire.tipoVida
                : ('nao_informado' as const),
              estadoRoda: sanitizeInspectionText(tire.estadoRoda, 60),
              necessitaSubstituicao:
                tire.necessitaSubstituicao === 'sim' || tire.necessitaSubstituicao === 'nao'
                  ? tire.necessitaSubstituicao
                  : ('nao_verificado' as const),
              observacoes: sanitizeInspectionText(tire.observacoes, 240),
            }))
          : [],
        observacoesGerais: sanitizeInspectionText(raw.pneusEixos.observacoesGerais, 800),
      }
    : existing?.pneusEixos || {
        configuracao: '6x2' as const,
        configuracaoCustom: '',
        pneus: [],
        observacoesGerais: '',
      };

  const safeImpl = raw.implemento
    ? {
        categoria: VALID_IMPLEMENT_CAT.has(raw.implemento.categoria)
          ? raw.implemento.categoria
          : ('nenhum' as const),
        fabricante: sanitizeInspectionText(raw.implemento.fabricante, 80),
        modelo: sanitizeInspectionText(raw.implemento.modelo, 80),
        ano: sanitizeInspectionText(raw.implemento.ano, 12),
        quantidadeEixos: sanitizeInspectionText(raw.implemento.quantidadeEixos, 20),
        tara: sanitizeInspectionText(raw.implemento.tara, 40),
        lotacao: sanitizeInspectionText(raw.implemento.lotacao, 40),
        capacidadeVolumetrica: sanitizeInspectionText(raw.implemento.capacidadeVolumetrica, 40),
        estadoEstrutural: VALID_CONDITION.has(raw.implemento.estadoEstrutural)
          ? raw.implemento.estadoEstrutural
          : ('nao_verificado' as const),
        sistemaHidraulico: VALID_CONDITION.has(raw.implemento.sistemaHidraulico)
          ? raw.implemento.sistemaHidraulico
          : ('nao_verificado' as const),
        sistemaFreios: VALID_CONDITION.has(raw.implemento.sistemaFreios)
          ? raw.implemento.sistemaFreios
          : ('nao_verificado' as const),
        suspensao: VALID_CONDITION.has(raw.implemento.suspensao)
          ? raw.implemento.suspensao
          : ('nao_verificado' as const),
        assoalho: VALID_CONDITION.has(raw.implemento.assoalho)
          ? raw.implemento.assoalho
          : ('nao_verificado' as const),
        laterais: VALID_CONDITION.has(raw.implemento.laterais)
          ? raw.implemento.laterais
          : ('nao_verificado' as const),
        portas: VALID_CONDITION.has(raw.implemento.portas)
          ? raw.implemento.portas
          : ('nao_verificado' as const),
        acoplamento: VALID_CONDITION.has(raw.implemento.acoplamento)
          ? raw.implemento.acoplamento
          : ('nao_verificado' as const),
        observacoes: sanitizeInspectionText(raw.implemento.observacoes, 800),
      }
    : existing?.implemento || {
        categoria: 'nenhum' as const,
        fabricante: '',
        modelo: '',
        ano: '',
        quantidadeEixos: '',
        tara: '',
        lotacao: '',
        capacidadeVolumetrica: '',
        estadoEstrutural: 'nao_aplicavel' as const,
        sistemaHidraulico: 'nao_aplicavel' as const,
        sistemaFreios: 'nao_aplicavel' as const,
        suspensao: 'nao_aplicavel' as const,
        assoalho: 'nao_aplicavel' as const,
        laterais: 'nao_aplicavel' as const,
        portas: 'nao_aplicavel' as const,
        acoplamento: 'nao_aplicavel' as const,
        observacoes: '',
      };

  const safeDocs = Array.isArray(raw.documentacao)
    ? raw.documentacao.slice(0, 20).map((docItem, idx) => ({
        id: sanitizeInspectionText(docItem.id, 48) || `doc-${idx + 1}`,
        label: sanitizeInspectionText(docItem.label, 100),
        status: VALID_DOC_STATUS.has(docItem.status) ? docItem.status : ('nao_consultado' as const),
        fonteConsulta: sanitizeInspectionText(docItem.fonteConsulta, 120),
        dataConsulta: sanitizeInspectionText(docItem.dataConsulta, 20),
        protocolo: sanitizeInspectionText(docItem.protocolo, 80),
        observacao: sanitizeInspectionText(docItem.observacao, 400),
      }))
    : existing?.documentacao || [];

  const safeConclusion = {
    pontosPositivos: sanitizeInspectionText(raw.conclusao?.pontosPositivos, 1500),
    problemasIdentificados: sanitizeInspectionText(raw.conclusao?.problemasIdentificados, 1500),
    itensReparo: sanitizeInspectionText(raw.conclusao?.itensReparo, 1500),
    itensNaoVerificadosResumo: sanitizeInspectionText(raw.conclusao?.itensNaoVerificadosResumo, 1500),
    observacoesGerais: sanitizeInspectionText(raw.conclusao?.observacoesGerais, 1800),
    conclusaoComercial: sanitizeInspectionText(raw.conclusao?.conclusaoComercial, 2000),
    conclusaoOrigin:
      raw.conclusao?.conclusaoOrigin && VALID_PROVENANCE.has(raw.conclusao.conclusaoOrigin)
        ? raw.conclusao.conclusaoOrigin
        : ('manual' as const),
  };

  const safeObservacoesOriginais: Record<string, string> = {};
  if (raw.observacoesOriginais && typeof raw.observacoesOriginais === 'object') {
    for (const [k, v] of Object.entries(raw.observacoesOriginais).slice(0, 80)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      const cleanK = sanitizeInspectionText(k, 80);
      const cleanV = sanitizeInspectionText(v, 1500);
      if (cleanK && cleanV) safeObservacoesOriginais[cleanK] = cleanV;
    }
  } else if (existing?.observacoesOriginais) {
    Object.assign(safeObservacoesOriginais, existing.observacoesOriginais);
  }

  const retention = new Date();
  retention.setFullYear(retention.getFullYear() + 2);

  // Never trust userId / revendaId / historicoVersoes / auditLog / pdfMetadata from browser payload
  const ownerUserId = existing?.userId || linkedTruck?.user_id || actor.uid;
  const ownerRevendaId =
    existing?.revendaId ?? linkedTruck?.revenda_id ?? (actor.role === 'revenda' ? actor.uid : null);

  const safeImportedSnapshot = existing?.dadosImportados || {
    anuncioId,
    titulo: sanitizeInspectionText(linkedTruck?.titulo || raw.dadosImportados?.titulo, 160),
    marca: sanitizeInspectionText(linkedTruck?.marca || raw.dadosImportados?.marca, 80),
    modelo: sanitizeInspectionText(linkedTruck?.modelo || raw.dadosImportados?.modelo, 120),
    versao: sanitizeInspectionText(raw.dadosImportados?.versao, 100),
    anoFabricacao: linkedTruck?.ano_fabricacao
      ? String(linkedTruck.ano_fabricacao)
      : sanitizeInspectionText(raw.dadosImportados?.anoFabricacao, 10),
    anoModelo: linkedTruck?.ano_modelo
      ? String(linkedTruck.ano_modelo)
      : sanitizeInspectionText(raw.dadosImportados?.anoModelo, 10),
    placa: sanitizeInspectionText(raw.dadosImportados?.placa, 16).toUpperCase(),
    quilometragem: linkedTruck?.quilometragem ?? null,
    potencia: sanitizeInspectionText(raw.dadosImportados?.potencia, 40),
    motor: sanitizeInspectionText(linkedTruck?.motor || raw.dadosImportados?.motor, 100),
    cambio: sanitizeInspectionText(linkedTruck?.cambio || raw.dadosImportados?.cambio, 80),
    tracao: sanitizeInspectionText(linkedTruck?.tracao || raw.dadosImportados?.tracao, 40),
    configuracaoEixos: sanitizeInspectionText(linkedTruck?.tracao || raw.dadosImportados?.configuracaoEixos, 40),
    pbt: sanitizeInspectionText(raw.dadosImportados?.pbt, 40),
    cmt: sanitizeInspectionText(raw.dadosImportados?.cmt, 40),
    carroceria: sanitizeInspectionText(linkedTruck?.carroceria || raw.dadosImportados?.carroceria, 100),
    tipoImplemento: sanitizeInspectionText(raw.dadosImportados?.tipoImplemento, 80),
    capacidade: sanitizeInspectionText(raw.dadosImportados?.capacidade, 60),
    descricaoComercial: sanitizeInspectionText(
      linkedTruck?.descricao || raw.dadosImportados?.descricaoComercial,
      2000
    ),
    precoAnunciado: linkedTruck?.preco ?? null,
    cidadeEstado: linkedTruck
      ? `${linkedTruck.cidade} - ${linkedTruck.estado}`
      : sanitizeInspectionText(raw.dadosImportados?.cidadeEstado, 120),
    proprietarioNome: sanitizeInspectionText(raw.dadosImportados?.proprietarioNome, 140),
    revendaNome: sanitizeInspectionText(raw.dadosImportados?.revendaNome, 140),
    revendaTelefone: sanitizeInspectionText(linkedTruck?.whatsapp || raw.dadosImportados?.revendaTelefone, 40),
    revendaCidadeEstado: linkedTruck
      ? `${linkedTruck.cidade} - ${linkedTruck.estado}`
      : sanitizeInspectionText(raw.dadosImportados?.revendaCidadeEstado, 120),
    importedAtIso: nowIso,
  };

  return {
    id: baseId,
    codigoDocumento,
    anuncioId,
    userId: ownerUserId,
    revendaId: ownerRevendaId,
    status:
      existing?.status === 'emitido' && raw.status === 'emitido'
        ? 'emitido'
        : raw.status === 'arquivado'
          ? 'arquivado'
          : existing?.status || 'rascunho',
    versaoAtual: existing?.versaoAtual ?? 1,
    dadosImportados: safeImportedSnapshot,
    identificacao: safeIdent,
    inspecaoMecanica: safeMechanical,
    cabineEstrutura: safeCabin,
    pneusEixos: safeTires,
    implemento: safeImpl,
    documentacao: safeDocs,
    fotografias: safePhotos,
    observacoesOriginais: safeObservacoesOriginais,
    aiReview:
      raw.aiReview !== undefined ? sanitizeAiReviewPacket(raw.aiReview) : existing?.aiReview || null,
    conclusao: safeConclusion,
    historicoVersoes: existing?.historicoVersoes || [],
    auditLog: existing?.auditLog || [],
    pdfMetadata: existing?.pdfMetadata,
    planoOrigem: actor.role === 'admin' ? 'admin' : actor.role === 'revenda' ? 'pro' : 'gratuito',
    lgpdRetencaoAteIso: existing?.lgpdRetencaoAteIso || retention.toISOString(),
    createdAtIso: existing?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };
}

function buildInspectionAiPrompt(report: CommercialInspectionReport): string {
  const mechSummary = report.inspecaoMecanica.map((i) => ({
    id: i.id,
    label: i.label,
    status: i.status,
    observacao: i.observacao,
  }));
  const cabinSummary = report.cabineEstrutura.map((i) => ({
    id: i.id,
    label: i.label,
    status: i.status,
    observacao: i.observacao,
  }));
  const tireSummary = report.pneusEixos.pneus.map((t) => ({
    posicao: t.posicao,
    marca: t.marca,
    medida: t.medida,
    sulcoMm: t.sulcoMm,
    condicao: t.condicao,
    tipoVida: t.tipoVida,
    necessitaSubstituicao: t.necessitaSubstituicao,
    observacoes: t.observacoes,
  }));
  const docsSummary = report.documentacao.map((d) => ({
    id: d.id,
    label: d.label,
    status: d.status,
    fonteConsulta: d.fonteConsulta,
    dataConsulta: d.dataConsulta,
    protocolo: d.protocolo,
    observacao: d.observacao,
  }));

  const payload = {
    dadosImportadosDoAnuncio: report.dadosImportados,
    identificacao: {
      marca: report.identificacao.marca,
      modelo: report.identificacao.modelo,
      versao: report.identificacao.versao,
      anoFabricacao: report.identificacao.anoFabricacao,
      anoModelo: report.identificacao.anoModelo,
      placa: report.identificacao.placa,
      renavamInformado: Boolean(report.identificacao.renavam.trim()),
      chassiInformado: Boolean(report.identificacao.chassi.trim()),
      quilometragemIndicada: report.identificacao.quilometragemIndicada,
      motor: report.identificacao.motor,
      cambio: report.identificacao.cambio,
      tracao: report.identificacao.tracao,
      carroceria: report.identificacao.carroceria,
      dataInspecao: report.identificacao.dataInspecao,
      localInspecao: report.identificacao.localInspecao,
      responsavel: report.identificacao.responsavelPreenchimento,
    },
    inspecaoMecanica: mechSummary,
    cabineEstrutura: cabinSummary,
    pneusEixos: {
      configuracao: report.pneusEixos.configuracao,
      pneus: tireSummary,
      observacoesGerais: report.pneusEixos.observacoesGerais,
    },
    implemento: report.implemento,
    documentacao: docsSummary,
    quantidadeFotosSelecionadas: report.fotografias.filter((f) => f.incluirNoLaudo).length,
    conclusaoAtual: report.conclusao,
  };

  return `Analise os dados reais abaixo de uma inspeção comercial de veículo pesado e gere sugestões de redação técnica/comercial em português do Brasil.\n\nDados registrados:\n${JSON.stringify(payload)}`;
}

const INSPECTION_AI_SYSTEM_INSTRUCTION = `Você é um especialista em apresentação comercial e leitura visual de fotos de caminhões, carretas e implementos rodoviários (plataforma Caminhões à Venda).

REGRAS OBRIGATÓRIAS E INVIOLÁVEIS:
1. BASEIE SUA ANÁLISE PRIMARIAMENTE NAS FOTOGRAFIAS ENVIADAS e nos dados básicos do anúncio. Descreva apenas o que é efetivamente visível nas fotos (conservação aparente da pintura, alinhamento da cabine, vidros, retrovisores, faróis, bancos/interior se fotografados, pneus visíveis, implemento/carroceria, sinais aparentes de uso ou desgaste).
2. NUNCA invente defeitos, qualidades, histórico de manutenção ou estado mecânico interno que não seja visível nas fotos ou informado no checklist.
3. NUNCA avalie componentes internos (motor interno, câmbio, embreagem, freios, diferencial) como "bom" apenas por foto externa — mantenha itens não visíveis como "nao_verificado".
4. NUNCA peça RENAVAM, chassi, CRLV ou documentos do proprietário — este é um Dossiê Visual do Veículo, não uma vistoria oficial nem consulta documental.
5. NUNCA declare quilometragem como "original" — use "quilometragem indicada".
6. Use sempre linguagem descritiva comercial ("aparentemente bem conservado nas fotos", "conforme observado visualmente", "recomenda-se conferência presencial").
7. Para cada foto enviada, produza uma legenda/nota visual objetiva em photoObservations usando o photoId exato informado.
8. Em checklistUpdates, sugira status ("bom", "regular", "ruim") e observação curta SOMENTE para os itens que puderem ser observados visualmente nas fotos (ex.: pintura, vidros, retrovisores, portas, iluminacao, cabine_conservacao, bancos, painel, estrutura_aparente).
9. Preencha também pontosPositivosSugeridos, pontosAtencaoSugeridos e conclusaoSugerida com base nas fotos.
10. Responda estritamente no JSON estruturado solicitado.`;

export function registerCommercialInspectionRoutes(
  app: express.Express,
  deps: RegisterCommercialInspectionRoutesDeps
): void {
  const resolvedDataDir = path.resolve(deps.dataDir);
  const storeFilePath = path.resolve(resolvedDataDir, 'inspection-reports.json');
  const isStorePathSafe =
    storeFilePath.startsWith(resolvedDataDir + path.sep) &&
    path.dirname(storeFilePath) === resolvedDataDir;

  let writeQueue: Promise<void> = Promise.resolve();

  async function readReportsStore(): Promise<CommercialInspectionReport[]> {
    if (!isStorePathSafe) return [];
    try {
      const raw = await fs.readFile(storeFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<InspectionStorePayload>;
      if (Array.isArray(parsed.reports)) {
        return parsed.reports.filter(
          (item): item is CommercialInspectionReport =>
            Boolean(item && typeof item === 'object' && typeof item.id === 'string')
        );
      }
    } catch {
      // Store not created yet
    }
    return [];
  }

  async function writeReportsStore(reports: CommercialInspectionReport[]): Promise<void> {
    if (!isStorePathSafe) {
      throw new Error('Caminho de armazenamento de laudos inválido.');
    }
    const bounded = reports.slice(0, MAX_INSPECTION_REPORTS);
    const payload: InspectionStorePayload = { version: 1, reports: bounded };

    const run = async () => {
      await fs.mkdir(resolvedDataDir, { recursive: true });
      const tmpFile = path.resolve(
        resolvedDataDir,
        `inspection-reports.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`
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

  // List reports scoped strictly to the authenticated actor (or all for admin)
  app.get('/api/inspection-reports', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const allReports = await readReportsStore();
      let scoped = filterInspectionReportsForActor(allReports, { id: auth.uid, role: auth.role });

      const anuncioIdQuery =
        typeof req.query.anuncioId === 'string' ? req.query.anuncioId.trim() : '';
      if (anuncioIdQuery) {
        scoped = scoped.filter((r) => r.anuncioId === anuncioIdQuery);
      }

      scoped.sort((a, b) => Date.parse(b.updatedAtIso) - Date.parse(a.updatedAtIso));

      return res.json({
        reports: scoped,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao listar laudos de inspeção:', err);
      return res.status(500).json({ error: 'Não foi possível carregar o histórico de laudos.' });
    }
  });

  // Get single report by ID with strict ownership check
  app.get('/api/inspection-reports/:id', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const allReports = await readReportsStore();
      const target = allReports.find((r) => r.id === req.params.id);
      if (!target) {
        return res.status(404).json({ error: 'Laudo de inspeção não encontrado.' });
      }
      if (!canActorAccessInspectionReport(target, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Acesso negado: este laudo pertence a outro usuário ou revenda.',
        });
      }
      return res.json({ report: target, storageMode: 'local_file' });
    } catch (err) {
      console.error('Erro ao buscar laudo de inspeção:', err);
      return res.status(500).json({ error: 'Erro ao consultar laudo de inspeção.' });
    }
  });

  // Create or save draft inspection report linked to an existing catalog listing
  app.post('/api/inspection-reports', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Partial<CommercialInspectionReport>;
    const rawAnuncioId = typeof body.anuncioId === 'string' ? body.anuncioId.trim() : '';
    if (!rawAnuncioId) {
      return res.status(400).json({ error: 'Informe o ID do anúncio vinculado ao laudo.' });
    }

    try {
      const catalog = await deps.getCatalog();
      const targetTruck = findTruckBySlugOrId(catalog, rawAnuncioId);
      if (!targetTruck) {
        return res.status(404).json({
          error: 'Anúncio não encontrado no catálogo. Vincule o laudo a um anúncio válido.',
        });
      }

      if (!canActorCreateInspectionForTruck(targetTruck, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Você só pode criar laudos de inspeção para anúncios da sua conta ou revenda.',
        });
      }

      const allReports = await readReportsStore();
      const existingIdx = body.id ? allReports.findIndex((r) => r.id === body.id) : -1;
      const existing = existingIdx >= 0 ? allReports[existingIdx] : null;

      if (existing && !canActorAccessInspectionReport(existing, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Acesso negado: você não pode sobrescrever laudos de outro usuário ou revenda.',
        });
      }

      const sanitized = sanitizeReportPayload(body, existing, auth, targetTruck);
      const auditEntry: InspectionAuditEntry = {
        atIso: new Date().toISOString(),
        actorUserId: auth.uid,
        actorRole: auth.role,
        action: existing ? 'atualizado' : 'criado',
        detail: existing
          ? `Rascunho atualizado (v${sanitized.versaoAtual}).`
          : `Laudo criado a partir do anúncio ${targetTruck.id}.`,
      };
      sanitized.auditLog = [auditEntry, ...sanitized.auditLog].slice(0, 50);

      const nextReports = existingIdx >= 0
        ? allReports.map((item, idx) => (idx === existingIdx ? sanitized : item))
        : [sanitized, ...allReports];

      await writeReportsStore(nextReports);

      return res.status(existing ? 200 : 201).json({
        ok: true,
        report: sanitized,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao salvar laudo de inspeção:', err);
      return res.status(500).json({ error: 'Erro interno ao persistir o laudo de inspeção.' });
    }
  });

  // Update existing report by ID
  app.put('/api/inspection-reports/:id', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const allReports = await readReportsStore();
      const idx = allReports.findIndex((r) => r.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Laudo não encontrado.' });
      }

      const existing = allReports[idx];
      if (!canActorAccessInspectionReport(existing, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Acesso negado: este laudo pertence a outro usuário ou revenda.',
        });
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Partial<CommercialInspectionReport>;
      const sanitized = sanitizeReportPayload(body, existing, auth, null);
      const auditEntry: InspectionAuditEntry = {
        atIso: new Date().toISOString(),
        actorUserId: auth.uid,
        actorRole: auth.role,
        action: 'atualizado',
        detail: `Alterações salvas na versão ${sanitized.versaoAtual}.`,
      };
      sanitized.auditLog = [auditEntry, ...sanitized.auditLog].slice(0, 50);

      const nextReports = [...allReports];
      nextReports[idx] = sanitized;
      await writeReportsStore(nextReports);

      return res.json({
        ok: true,
        report: sanitized,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao atualizar laudo de inspeção:', err);
      return res.status(500).json({ error: 'Erro ao atualizar o laudo de inspeção.' });
    }
  });

  // Emit a finalized version snapshot (increments version when re-emitting an already emitted report)
  app.post('/api/inspection-reports/:id/emit', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const allReports = await readReportsStore();
      const idx = allReports.findIndex((r) => r.id === req.params.id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Laudo não encontrado para emissão.' });
      }

      const existing = allReports[idx];
      if (!canActorAccessInspectionReport(existing, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Acesso negado: você não tem permissão para emitir este laudo.',
        });
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        report?: Partial<CommercialInspectionReport>;
        emitidoPorNome?: string;
      };

      const merged = body.report
        ? sanitizeReportPayload(body.report, existing, auth, null)
        : { ...existing };

      const validation = validateInspectionReportForEmission(merged);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }

      const nextVersion =
        existing.historicoVersoes.length > 0 ? existing.versaoAtual + 1 : existing.versaoAtual;
      merged.versaoAtual = nextVersion;
      merged.status = 'emitido';

      const metrics = computeInspectionMetrics(merged);
      const nowIso = new Date().toISOString();
      const pdfFilename = buildInspectionPdfFilename(merged, 'completo');
      const summaryPdfFilename = buildInspectionPdfFilename(merged, 'resumo');

      const versionEntry: InspectionVersionSnapshot = {
        versao: nextVersion,
        codigoDocumento: merged.codigoDocumento,
        emitidoEmIso: nowIso,
        emitidoPorUserId: auth.uid,
        emitidoPorNome:
          sanitizeInspectionText(body.emitidoPorNome, 120) ||
          merged.identificacao.responsavelPreenchimento ||
          'Responsável autenticado',
        resumoContagem: {
          bom: metrics.bom,
          regular: metrics.regular,
          ruim: metrics.ruim,
          naoVerificado: metrics.naoVerificado,
          naoAplicavel: metrics.naoAplicavel,
        },
        pdfFilename,
        summaryPdfFilename,
      };

      merged.historicoVersoes = [versionEntry, ...existing.historicoVersoes].slice(0, 30);
      merged.pdfMetadata = {
        lastFilename: pdfFilename,
        lastGeneratedAtIso: nowIso,
        lastSummaryFilename: summaryPdfFilename,
      };
      merged.updatedAtIso = nowIso;
      merged.auditLog = [
        {
          atIso: nowIso,
          actorUserId: auth.uid,
          actorRole: auth.role,
          action: 'versao_emitida' as const,
          detail: `Versão v${nextVersion} emitida (${pdfFilename}).`,
        },
        ...merged.auditLog,
      ].slice(0, 50);

      const nextReports = [...allReports];
      nextReports[idx] = merged;
      await writeReportsStore(nextReports);

      return res.json({
        ok: true,
        report: merged,
        version: versionEntry,
        storageMode: 'local_file',
      });
    } catch (err) {
      console.error('Erro ao emitir versão do laudo:', err);
      return res.status(500).json({ error: 'Não foi possível registrar a emissão do laudo.' });
    }
  });

  // Delete report (LGPD erasure / retention cleanup) with strict ownership check
  app.delete('/api/inspection-reports/:id', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    try {
      const allReports = await readReportsStore();
      const target = allReports.find((r) => r.id === req.params.id);
      if (!target) {
        return res.status(404).json({ error: 'Laudo não encontrado.' });
      }
      if (!canActorAccessInspectionReport(target, { id: auth.uid, role: auth.role })) {
        return res.status(403).json({
          error: 'Acesso negado: você não pode excluir laudos de outro usuário ou revenda.',
        });
      }

      const remaining = allReports.filter((r) => r.id !== req.params.id);
      await writeReportsStore(remaining);

      return res.json({ ok: true, deletedId: req.params.id });
    } catch (err) {
      console.error('Erro ao excluir laudo de inspeção:', err);
      return res.status(500).json({ error: 'Erro ao excluir laudo de inspeção.' });
    }
  });

  // Server-side Gemini Commercial Documentation Assistant (no fabricated facts, pending approval)
  app.post('/api/inspection-reports/ai-assist', deps.requireBroadcastUser, async (req, res) => {
    const auth = deps.verifySessionToken(req.headers.authorization || undefined);
    if (!auth) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      report?: CommercialInspectionReport;
      photoParts?: Array<{
        photoId?: string;
        categoria?: string;
        legenda?: string;
        mimeType?: string;
        base64Data?: string;
      }>;
    };
    if (!body.report || typeof body.report !== 'object') {
      return res.status(400).json({ error: 'Envie os dados do dossiê para análise da IA.' });
    }

    const rawAnuncioId =
      typeof body.report.anuncioId === 'string' ? body.report.anuncioId.trim() : '';
    if (rawAnuncioId) {
      const catalog = await deps.getCatalog();
      const targetTruck = findTruckBySlugOrId(catalog, rawAnuncioId);
      if (
        targetTruck &&
        !canActorCreateInspectionForTruck(targetTruck, { id: auth.uid, role: auth.role })
      ) {
        return res.status(403).json({
          error: 'Acesso negado: você não tem permissão para analisar dossiês deste anúncio.',
        });
      }
    }

    const ai = deps.getAiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Assistente Gemini indisponível: configure GEMINI_API_KEY em Settings > Secrets para ativar a leitura visual das fotos.',
        requiresApiKey: true,
      });
    }

    try {
      const sanitizedDraft = sanitizeReportPayload(body.report, null, auth, null);
      const localMissing = detectMissingInspectionFields(sanitizedDraft);

      // Collect safe inline image parts from client photoParts or data: URLs in report.fotografias
      const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
      const collectedPhotos: Array<{
        photoId: string;
        categoria: string;
        legenda: string;
        mimeType: string;
        base64Data: string;
      }> = [];
      const seenPhotoIds = new Set<string>();

      if (Array.isArray(body.photoParts)) {
        for (const p of body.photoParts.slice(0, 6)) {
          const photoId = sanitizeInspectionText(p?.photoId, 60);
          const mimeType = typeof p?.mimeType === 'string' ? p.mimeType.toLowerCase().trim() : '';
          const rawB64 = typeof p?.base64Data === 'string' ? p.base64Data.replace(/\s+/g, '') : '';
          if (
            photoId &&
            !seenPhotoIds.has(photoId) &&
            allowedMimes.has(mimeType) &&
            rawB64.length > 32 &&
            rawB64.length <= 650_000 &&
            /^[A-Za-z0-9+/=]+$/.test(rawB64)
          ) {
            seenPhotoIds.add(photoId);
            collectedPhotos.push({
              photoId,
              categoria: sanitizeInspectionText(p?.categoria, 40) || 'frente',
              legenda: sanitizeInspectionText(p?.legenda, 140),
              mimeType,
              base64Data: rawB64,
            });
          }
        }
      }

      // Fallback: extract inline data URLs directly from report.fotografias
      for (const f of sanitizedDraft.fotografias.filter((item) => item.incluirNoLaudo)) {
        if (collectedPhotos.length >= 6) break;
        if (seenPhotoIds.has(f.id)) continue;
        const m = f.url.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
        if (m) {
          const b64 = m[2].replace(/\s+/g, '');
          if (b64.length > 32 && b64.length <= 650_000) {
            seenPhotoIds.add(f.id);
            collectedPhotos.push({
              photoId: f.id,
              categoria: f.categoria,
              legenda: f.legenda,
              mimeType: m[1].toLowerCase(),
              base64Data: b64,
            });
          }
        }
      }

      const contentParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      for (const photo of collectedPhotos) {
        contentParts.push({
          text: `FOTO [photoId="${photo.photoId}", categoria="${photo.categoria}"${photo.legenda ? `, legendaAtual="${photo.legenda}"` : ''}]:`,
        });
        contentParts.push({
          inlineData: {
            mimeType: photo.mimeType,
            data: photo.base64Data,
          },
        });
      }

      contentParts.push({
        text: buildInspectionAiPrompt(sanitizedDraft),
      });

      const response = await ai.models.generateContent({
        model: INSPECTION_AI_MODEL,
        contents: collectedPhotos.length > 0 ? { parts: contentParts } : buildInspectionAiPrompt(sanitizedDraft),
        config: {
          systemInstruction: INSPECTION_AI_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              missingFields: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Ângulos fotográficos ou dados básicos ainda ausentes.',
              },
              contradictions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Contradições reais detectadas entre fotos, status e observações.',
              },
              followUpQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Perguntas objetivas complementares para o vendedor confirmar.',
              },
              summaryText: {
                type: Type.STRING,
                description:
                  'Resumo visual profissional baseado nas fotografias enviadas e nos itens verificados.',
              },
              pontosPositivosSugeridos: {
                type: Type.STRING,
                description: 'Destaques positivos observados visualmente nas fotos do veículo.',
              },
              pontosAtencaoSugeridos: {
                type: Type.STRING,
                description: 'Pontos de atenção ou desgaste visíveis nas fotos (ou aviso se nada aparente).',
              },
              conclusaoSugerida: {
                type: Type.STRING,
                description: 'Conclusão comercial breve baseada nas fotos, recomendando conferência presencial.',
              },
              photoObservations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    photoId: { type: Type.STRING },
                    categoria: { type: Type.STRING },
                    visualNote: {
                      type: Type.STRING,
                      description: 'Nota descritiva curta (1 frase) do que se observa nesta foto.',
                    },
                  },
                  required: ['photoId', 'visualNote'],
                },
              },
              checklistUpdates: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    section: { type: Type.STRING, description: 'cabine ou mecanica' },
                    itemId: { type: Type.STRING },
                    label: { type: Type.STRING },
                    suggestedStatus: {
                      type: Type.STRING,
                      description: 'bom, regular, ruim ou nao_verificado',
                    },
                    observation: { type: Type.STRING },
                  },
                  required: ['section', 'itemId', 'label', 'suggestedStatus', 'observation'],
                },
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    targetSection: {
                      type: Type.STRING,
                      description:
                        'Uma das chaves: mecanica, cabine, implemento, resumo, conclusao, pontos_positivos, problemas, reparos, observacoes_gerais',
                    },
                    targetItemId: {
                      type: Type.STRING,
                      description: 'ID do componente quando targetSection for mecanica ou cabine.',
                    },
                    label: { type: Type.STRING },
                    originalText: { type: Type.STRING },
                    suggestedText: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                  },
                  required: ['targetSection', 'label', 'originalText', 'suggestedText'],
                },
              },
            },
            required: ['missingFields', 'contradictions', 'followUpQuestions', 'summaryText', 'suggestions'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'O modelo Gemini retornou uma resposta vazia. Tente novamente em instantes.',
        });
      }

      const parsed = JSON.parse(rawText) as {
        missingFields?: string[];
        contradictions?: string[];
        followUpQuestions?: string[];
        summaryText?: string;
        pontosPositivosSugeridos?: string;
        pontosAtencaoSugeridos?: string;
        conclusaoSugerida?: string;
        photoObservations?: Array<{
          photoId?: string;
          categoria?: string;
          visualNote?: string;
        }>;
        checklistUpdates?: Array<{
          section?: string;
          itemId?: string;
          label?: string;
          suggestedStatus?: string;
          observation?: string;
        }>;
        suggestions?: Array<{
          targetSection?: string;
          targetItemId?: string;
          label?: string;
          originalText?: string;
          suggestedText?: string;
          rationale?: string;
        }>;
      };

      const validSections = new Set<InspectionAiSuggestion['targetSection']>([
        'mecanica',
        'cabine',
        'implemento',
        'resumo',
        'conclusao',
        'pontos_positivos',
        'problemas',
        'reparos',
        'observacoes_gerais',
      ]);

      const mergedMissing = Array.from(
        new Set([
          ...localMissing,
          ...(Array.isArray(parsed.missingFields)
            ? parsed.missingFields.map((s) => sanitizeInspectionText(s, 180)).filter(Boolean)
            : []),
        ])
      ).slice(0, 15);

      const suggestions: InspectionAiSuggestion[] = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
            .filter((s) => s && typeof s.suggestedText === 'string' && s.suggestedText.trim())
            .slice(0, 20)
            .map((s, idx) => {
              const section = validSections.has(s.targetSection as InspectionAiSuggestion['targetSection'])
                ? (s.targetSection as InspectionAiSuggestion['targetSection'])
                : 'observacoes_gerais';
              return {
                id: `aisug-${Date.now()}-${idx + 1}`,
                targetSection: section,
                targetItemId: s.targetItemId ? sanitizeInspectionText(s.targetItemId, 60) : undefined,
                label: sanitizeInspectionText(s.label, 120) || 'Sugestão de redação',
                originalText: sanitizeInspectionText(s.originalText, 800),
                suggestedText: sanitizeInspectionText(s.suggestedText, 1200),
                rationale: s.rationale ? sanitizeInspectionText(s.rationale, 300) : undefined,
                decision: 'pendente' as const,
              };
            })
        : [];

      const photoObservations: InspectionPhotoAiObservation[] = Array.isArray(parsed.photoObservations)
        ? parsed.photoObservations
            .map((po) => ({
              photoId: sanitizeInspectionText(po?.photoId, 60),
              categoria:
                po?.categoria && VALID_PHOTO_CAT.has(po.categoria)
                  ? (po.categoria as InspectionPhotoAiObservation['categoria'])
                  : undefined,
              visualNote: sanitizeInspectionText(po?.visualNote, 320),
            }))
            .filter((po) => po.photoId && po.visualNote)
            .slice(0, 10)
        : [];

      const checklistUpdates: InspectionAiChecklistUpdate[] = Array.isArray(parsed.checklistUpdates)
        ? parsed.checklistUpdates
            .map((cu) => ({
              section: cu?.section === 'mecanica' ? ('mecanica' as const) : ('cabine' as const),
              itemId: sanitizeInspectionText(cu?.itemId, 60),
              label: sanitizeInspectionText(cu?.label, 80),
              suggestedStatus:
                cu?.suggestedStatus && VALID_CONDITION.has(cu.suggestedStatus)
                  ? (cu.suggestedStatus as InspectionAiChecklistUpdate['suggestedStatus'])
                  : ('nao_verificado' as const),
              observation: sanitizeInspectionText(cu?.observation, 320),
            }))
            .filter((cu) => cu.itemId && cu.observation)
            .slice(0, 16)
        : [];

      const reviewPacket: InspectionAiReviewPacket = {
        generatedAtIso: new Date().toISOString(),
        model: INSPECTION_AI_MODEL,
        analyzedPhotoCount: collectedPhotos.length,
        missingFields: mergedMissing,
        contradictions: Array.isArray(parsed.contradictions)
          ? parsed.contradictions.map((c) => sanitizeInspectionText(c, 300)).filter(Boolean).slice(0, 10)
          : [],
        followUpQuestions: Array.isArray(parsed.followUpQuestions)
          ? parsed.followUpQuestions.map((q) => sanitizeInspectionText(q, 240)).filter(Boolean).slice(0, 8)
          : [],
        summaryText: sanitizeInspectionText(parsed.summaryText, 1600),
        pontosPositivosSugeridos: parsed.pontosPositivosSugeridos
          ? sanitizeInspectionText(parsed.pontosPositivosSugeridos, 1200)
          : undefined,
        pontosAtencaoSugeridos: parsed.pontosAtencaoSugeridos
          ? sanitizeInspectionText(parsed.pontosAtencaoSugeridos, 1200)
          : undefined,
        conclusaoSugerida: parsed.conclusaoSugerida
          ? sanitizeInspectionText(parsed.conclusaoSugerida, 1500)
          : undefined,
        photoObservations,
        checklistUpdates,
        suggestions,
      };

      return res.json({
        ok: true,
        review: reviewPacket,
      });
    } catch (err: any) {
      const msg = String(err?.message || '');
      const status =
        msg.includes('403') || msg.includes('PERMISSION_DENIED')
          ? 403
          : msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 502;
      console.error('Erro ao consultar Gemini no Dossiê Visual:', err);
      return res.status(status).json({
        error:
          status === 403
            ? 'Chave da API Gemini sem permissão ou inválida. Verifique em Settings > Secrets.'
            : status === 429
              ? 'Limite de requisições da API Gemini atingido no momento. Aguarde instantes e tente novamente.'
              : 'Não foi possível concluir a análise da IA agora. Seus dados preenchidos continuam preservados.',
      });
    }
  });
}
